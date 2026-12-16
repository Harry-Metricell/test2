import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { acceptanceCriteria, flattenAdf } from './jira-adf.mjs';
import { normalizeBrowserToolBlock } from './test-result-policy.mjs';
import { guideMarkerCounts } from './guide-document-index.mjs';
import { readCycle, scopeHandoff, firstCycle } from './testing-cycle.mjs';
import { readTestingContext, contextHandoff } from './testing-context.mjs';
import { coverageHandoff } from './evidence-coverage.mjs';
import { reviewInputHandoff } from './review-input-identity.mjs';
import { validateVerificationBatch, verificationAllows } from './qa-verification-batch.mjs';

const root = process.cwd();
const checkOnly = process.argv.includes('--check');
const ticketsDir = path.join(root, 'tickets');
const outDir = path.join(root, 'status');
const generatedDir = path.join(outDir, 'generated');
const guideImpactPolicyPath = path.join(root, 'config', 'user-guide-impact-policy.json');
const guideUpdatePolicyPath = path.join(root, 'config', 'user-guide-update-policy.json');
// Two total test attempts: the first run and, only for transient problems, one retry.
const MAX_TEST_ATTEMPTS = 2;
const MAX_RETRIES = MAX_TEST_ATTEMPTS - 1;

function attemptDisposition(attempt) {
  if (!attempt) return null;
  const results = Array.isArray(attempt.results) ? attempt.results.map(normalizeBrowserToolBlock) : attempt.results;
  if (!Array.isArray(results) || results.length === 0) return 'manual';
  const nonPassed = results.filter(item => String(item?.outcome || item?.status || '').trim().toLowerCase() !== 'passed');
  if (nonPassed.length === 0) return 'passed';
  // Legacy results without an explicit retry class fail closed to review.
  // A product failure, missing account/data, or flawed criterion cannot be
  // cured by blindly repeating the same browser journey.
  return nonPassed.every(item => ['blocked', 'unverified'].includes(String(item?.outcome || item?.status || '').trim().toLowerCase())
    && item.retryClass === 'transient') ? 'transient' : 'manual';
}

const STATUS_LABELS = new Map([
  ['published', 'Published'],
  ['approved', 'Approved'],
  ['in review', 'In Review'],
  ['assessed', 'Assessed'],
  ['executed', 'Executed'],
  ['leased', 'Leased'],
  ['retry queued', 'Retry Queued'],
  ['blocked', 'Blocked'],
  ['ready for testing', 'Ready'],
  ['ready', 'Ready'],
  ['intake', 'Intake'],
  ['imported', 'Imported']
]);

const STATUS_PRIORITY = [
  'Published',
  'Approved',
  'In Review',
  'Assessed',
  'Executed',
  'Leased',
  'Retry Queued',
  'Blocked',
  'Ready',
  'Intake',
  'Imported'
];

const REQUIRED_JSON = Symbol('required-json');

function readJson(file, fallback = REQUIRED_JSON) {
  if (!fs.existsSync(file)) {
    if (fallback !== REQUIRED_JSON) return fallback;
    throw new Error(`${file}: file not found`);
  }
  const raw = fs.readFileSync(file, 'utf8');
  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new Error(`${file}: ${error.message}`);
  }
}

function writeJson(file, value) {
  const body = `${JSON.stringify(value, null, 2)}\n`;
  if (checkOnly) {
    if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8').replace(/\r\n?/g, '\n') !== body) {
      throw new Error(`${path.relative(root, file)} is not up to date; run npm run generate`);
    }
    return;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, body);
}

function writeText(file, value) {
  const body = value.endsWith('\n') ? value : `${value}\n`;
  if (checkOnly) {
    if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8').replace(/\r\n?/g, '\n') !== body) {
      throw new Error(`${path.relative(root, file)} is not up to date; run npm run generate`);
    }
    return;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, body);
}

function canonicalState(value, fallback = 'Imported') {
  const key = String(value || '').trim().toLowerCase();
  return STATUS_LABELS.get(key) || value || fallback;
}

function statusRank(state) {
  const i = STATUS_PRIORITY.indexOf(canonicalState(state));
  return i === -1 ? STATUS_PRIORITY.length : i;
}

function aggregateResultOutcome(results) {
  const values = Array.isArray(results)
    ? results.map((item) => item?.outcome).filter(Boolean)
    : [results?.overallOutcome].filter(Boolean);
  const normalized = values.map((value) => String(value).trim().toLowerCase());
  if (normalized.includes('blocked')) return 'Blocked';
  if (normalized.includes('failed')) return 'Failed';
  if (normalized.includes('unverified')) return 'Unverified';
  if (normalized.length > 0 && normalized.every((value) => value === 'passed')) return 'Passed';
  return null;
}

function artifactOutcome(dir, localStatus) {
  const review = readJson(path.join(dir, 'review.json'), null);
  const results = readJson(path.join(dir, 'results.json'), null);
  const attempts = fs.existsSync(path.join(dir, 'history'))
    ? fs.readdirSync(path.join(dir, 'history')).filter((name) => /^attempt-\d+-test\.json$/i.test(name)).sort()
    : [];
  const latestAttempt = attempts.length ? readJson(path.join(dir, 'history', attempts.at(-1)), null) : null;
  const latestNumber = Number(latestAttempt?.historyAttempt || attempts.at(-1)?.match(/attempt-(\d+)-test/i)?.[1] || 0);
  const reviewNumber = Number(review?.historyAttempt || review?.evidenceFolder?.match(/attempt-(\d+)/i)?.[1] || 0);
  // Any newer tester history supersedes an older review, including a review
  // blocked only because its report/PDF could not be generated.
  const reviewIsStale = latestNumber > reviewNumber;
  const reviewOutcome = review?.overallOutcome || null;
  const resultsOutcome = aggregateResultOutcome(results);
  // The current review overrides tester claims even after a retry is queued.
  if (!reviewIsStale && reviewOutcome) return reviewOutcome;
  if (resultsOutcome) return resultsOutcome;
  if (latestAttempt?.results) return aggregateResultOutcome(latestAttempt.results);
  return localStatus.qaOutcome || null;
}

function passedEvidenceReview(dir, review, latestAttempt, reviewNumber, latestNumber) {
  return Boolean(
    review?.noOp !== true
    && latestAttempt
    && reviewNumber >= latestNumber
    && fs.existsSync(path.join(dir, 'report.pdf'))
    && fs.statSync(path.join(dir, 'report.pdf')).size > 0
    && String(review.overallOutcome || review.qaStatus || '').trim().toLowerCase() === 'passed'
  );
}

function mergeStatus(ticket, localStatus) {
  const jiraState = canonicalState(ticket.jira.status, 'Imported');
  const localState = canonicalState(localStatus.workflowState || localStatus.status, 'Imported');
  const workflowState = statusRank(localState) <= statusRank(jiraState) ? localState : jiraState;
  const retries = Number(localStatus.retries || 0);
  const retryLimit = MAX_RETRIES;
  const criteriaBlocked = localStatus.criteriaVerified !== true
    && localStatus.blockedStage === 'criteria'
    && (localStatus.criteriaBlockedForJiraUpdated || null) === (ticket.jira.updated || null);
  const qaStatus = localStatus.criteriaVerified !== true
    ? (criteriaBlocked ? 'Blocked' : 'Criteria Check Required')
    : localStatus.qaStatus && localStatus.qaStatus !== 'Not Tested'
      ? localStatus.qaStatus
      : (criteriaReady(ticket) ? 'Ready for Testing' : (ticket.acceptanceCriteria.length ? 'Ready for Testing' : 'Criteria Review Required'));
  const jiraReady = jiraReadyForTesting(ticket);
  const jiraGateBlocked = !jiraReady && ['Ready for Testing', 'Awaiting Evidence Review', 'Blocked'].includes(qaStatus);
  const projectedWorkflowState = criteriaBlocked || jiraGateBlocked ? 'Blocked' : workflowState;
  const attemptsExhausted = Number(localStatus.testAttempts || 0) >= MAX_TEST_ATTEMPTS;
  const retryExhausted = attemptsExhausted && ['blocked', 'failed', 'unverified'].includes(String(localStatus.qaOutcome || localStatus.outcome || '').trim().toLowerCase());
  const finalReviewPending = qaStatus === 'Awaiting Evidence Review' && localStatus.blockedStage === 'evidence_review';
  const nextAction = criteriaBlocked
    ? `Manual criteria review required: ${localStatus.criteriaBlockReason || 'clarify the Jira ticket'}`
    : (qaStatus === 'Criteria Check Required' || qaStatus === 'Criteria Review Required')
      ? 'Create criteria conversion handoff'
    : finalReviewPending
    ? 'Create final evidence review handoff'
    : retryExhausted
    ? 'Manual review required after retry limit'
    : qaStatus === 'Evidence Reviewed'
    ? 'QA review complete'
    : projectedWorkflowState === 'Retry Queued'
      ? (jiraReady ? `Retry ${retries}/${retryLimit} queued; coordinator will start tester` : 'Waiting for Jira status: READY FOR TESTING')
      : jiraGateBlocked
        ? 'Waiting for Jira status: READY FOR TESTING'
      : projectedWorkflowState === 'Blocked' && attemptsExhausted
        ? 'Manual review required after retry limit'
        : !jiraReady && (qaStatus === 'Ready for Testing' || qaStatus === 'Awaiting Evidence Review')
          ? 'Waiting for Jira status: READY FOR TESTING'
          : localStatus.nextAction || defaultNextAction(workflowState, criteriaReady(ticket));
  return {
    jiraStatus: ticket.jira.status || 'Unknown',
    workflowState: projectedWorkflowState,
    qaStatus,
    qaOutcome: localStatus.qaOutcome || localStatus.outcome || 'Not Tested',
    automationSuitability: localStatus.automationSuitability || 'Unclassified',
    actionOwner: localStatus.actionOwner || 'Coordinator',
    nextAction,
    reviewState: localStatus.reviewState || 'Not Reviewed',
    guideImpact: localStatus.guideImpact || null,
    guideUpdate: localStatus.guideUpdate || null,
    retries,
    testAttempts: Number(localStatus.testAttempts || 0),
    blockedStage: criteriaBlocked ? 'criteria' : (localStatus.blockedStage === 'criteria' ? null : localStatus.blockedStage || null),
    updatedAt: localStatus.updatedAt || ticket.jira.updated || ticket.source.importedAt || null,
    criteriaVerified: localStatus.criteriaVerified === true
  };
}

function defaultNextAction(workflowState, hasCriteria = false) {
  if (workflowState === 'Blocked') return 'Hold until dependency changes';
  if (workflowState === 'Retry Queued') return 'Create retry handoff';
  if (workflowState === 'Ready') return hasCriteria ? 'Create testing handoff' : 'Create criteria conversion handoff';
  if (workflowState === 'Imported') return 'Classify ticket for workflow routing';
  return 'No deterministic action available';
}

function normalizeTicket(dirName) {
  const dir = path.join(ticketsDir, dirName);
  const raw = readJson(path.join(dir, 'ticket.json'));
  const fields = raw.fields || {};
  const descriptionText = flattenAdf(fields.description).replace(/\n{3,}/g, '\n\n').trim();
  const subtasks = (fields.subtasks || []).map((s) => ({
    key: s.key,
    summary: s.fields?.summary || '',
    status: s.fields?.status?.name || ''
  }));
  const ticket = {
    key: raw.key || dirName,
    cycleId: readCycle(dir).cycleId,
    testingContext: readTestingContext(root, raw.key || dirName),
    id: raw.id || null,
    summary: fields.summary || dirName,
    jira: {
      url: `https://metricell.atlassian.net/browse/${raw.key || dirName}`,
      status: fields.status?.name || null,
      priority: fields.priority?.name || null,
      assignee: fields.assignee?.displayName || null,
      project: fields.project?.key || null,
      parent: fields.parent?.key || null,
      created: fields.created || null,
      updated: fields.updated || null
    },
    description: descriptionText,
    acceptanceCriteria: acceptanceCriteria(descriptionText),
    files: {
      ticket: `tickets/${raw.key || dirName}/ticket.json`,
      criteria: `tickets/${raw.key || dirName}/criteria.md`,
      status: `tickets/${raw.key || dirName}/status.json`,
      screenshots: `tickets/${raw.key || dirName}/screenshots/`,
      reports: `tickets/${raw.key || dirName}/reports/`
    },
    subtasks,
    source: {
      importedFrom: raw.self || null,
      importedAt: fields.updated || fields.created || null
    }
  };
  const statusPath = path.join(dir, 'status.json');
  let localStatus = readJson(statusPath, {
    ticket: ticket.key,
    jiraStatus: ticket.jira.status || 'Unknown',
    qaStatus: 'Not Tested',
    status: ticket.jira.status || 'Unknown',
    retries: 0,
    retryLimit: MAX_RETRIES
  });
  if (Number(localStatus.retryLimit) !== MAX_RETRIES) {
    localStatus = { ...localStatus, retryLimit: MAX_RETRIES };
    if (!checkOnly) writeJson(statusPath, localStatus);
  }
  if (!fs.existsSync(statusPath) && !checkOnly) writeJson(statusPath, localStatus);
  // ticket.json is the authoritative imported Jira snapshot. Keep the small
  // Jira mirror in status.json synchronised while preserving QA-owned fields.
  const importedJiraStatus = ticket.jira.status || 'Unknown';
  if (localStatus.jiraStatus !== importedJiraStatus || localStatus.status !== importedJiraStatus) {
    localStatus = { ...localStatus, jiraStatus: importedJiraStatus, status: importedJiraStatus };
    if (!checkOnly) fs.writeFileSync(statusPath, JSON.stringify(localStatus, null, 2) + '\n', 'utf8');
  }
  const criteriaHold = localStatus.criteriaVerified !== true
    && localStatus.blockedStage === 'criteria'
    && (localStatus.criteriaBlockedForJiraUpdated || null) === (ticket.jira.updated || null);
  const derivedOutcome = artifactOutcome(dir, localStatus);
  if (derivedOutcome) localStatus = { ...localStatus, qaOutcome: derivedOutcome };
  const review = readJson(path.join(dir, 'review.json'), null);
  const guideImpact = readJson(path.join(dir, 'guide-impact.json'), null);
  if (guideImpact?.decision) localStatus = { ...localStatus, guideImpact };
  const guideUpdate = readJson(path.join(dir, 'guide-update.json'), null);
  if (guideUpdate?.title) localStatus = { ...localStatus, guideUpdate };
  const attempts = fs.existsSync(path.join(dir, 'history'))
    ? fs.readdirSync(path.join(dir, 'history')).filter((name) => /^attempt-\d+-test\.json$/i.test(name)).sort()
    : [];
  const latestAttempt = attempts.length ? readJson(path.join(dir, 'history', attempts.at(-1)), null) : null;
  const latestNumber = Number(latestAttempt?.historyAttempt || attempts.at(-1)?.match(/attempt-(\d+)-test/i)?.[1] || 0);
  const reviewNumber = Number(review?.historyAttempt || review?.evidenceFolder?.match(/attempt-(\d+)/i)?.[1] || 0);
  const disposition = attemptDisposition(latestAttempt);
  const wasQueuedRetry = localStatus.workflowState === 'Retry Queued' && localStatus.qaStatus === 'Ready for Testing';
  const reviewHasReport = Boolean(review) && review.noOp !== true
    && reviewNumber >= latestNumber
    && fs.existsSync(path.join(dir, 'report.pdf'))
    && fs.statSync(path.join(dir, 'report.pdf')).size > 0;
  const reviewOutcome = String(review?.overallOutcome || '').trim().toLowerCase();
  const successfulReview = reviewHasReport && reviewOutcome === 'passed';
  // Explicit human requests can recheck reviewed blockers/product findings,
  // but never reset history, bypass Jira/criteria, or grant a third attempt.
  const retryRequest = readJson(path.join(dir, 'retry-request.json'), null);
  const manualRetry = retryRequest?.schema === 'v4-qa-retry-request.v1'
    && retryRequest.ticket === ticket.key
    && retryRequest.authorizedBy === 'human'
    && (retryRequest.cycleId || firstCycle) === ticket.cycleId
    && typeof retryRequest.reason === 'string' && retryRequest.reason.trim().length > 0
    && typeof retryRequest.requestId === 'string' && retryRequest.requestId.trim().length > 0
    && Number.isFinite(Date.parse(retryRequest.requestedAt))
    && retryRequest.afterAttempt === latestNumber
    && retryRequest.targetAttempt === latestNumber + 1
    && latestNumber > 0 && latestNumber < MAX_TEST_ATTEMPTS
    && localStatus.criteriaVerified === true && !criteriaHold
    && jiraReadyForTesting(ticket) && reviewHasReport && !successfulReview;
  const retryEligible = manualRetry || (reviewHasReport
    ? reviewOutcome === 'unverified' && ['passed', 'transient'].includes(disposition)
    : disposition === 'transient');
  // A newer test supersedes an older review. A permanent prerequisite or
  // product failure goes to evidence review now, without wasting a retry.
  if (!criteriaHold && latestAttempt && latestNumber > reviewNumber && !(wasQueuedRetry && retryEligible)) {
    const needsReview = !retryEligible || latestNumber >= MAX_TEST_ATTEMPTS;
    localStatus = {
      ...localStatus,
      qaStatus: needsReview ? 'Awaiting Evidence Review' : 'Blocked',
      workflowState: ticket.jira.status || localStatus.workflowState,
      blockedStage: needsReview ? 'evidence_review' : null,
      nextAction: needsReview ? 'Create final evidence review handoff' : 'Create retry handoff'
    };
    if (!checkOnly) fs.writeFileSync(statusPath, JSON.stringify(localStatus, null, 2) + '\n', 'utf8');
  }
  // A published review is the authoritative completion signal for the review
  // stage. Reconcile stale publisher/bundler status before generating handoffs.
  if (!criteriaHold && reviewHasReport && !(wasQueuedRetry && retryEligible)) {
    const reviewBlocked = ['blocked', 'failed'].includes(String(review.overallOutcome || review.qaStatus || '').trim().toLowerCase());
    localStatus = {
      ...localStatus,
      qaStatus: reviewBlocked ? 'Blocked' : 'Evidence Reviewed',
      workflowState: reviewBlocked ? 'Blocked' : (ticket.jira.status || localStatus.workflowState),
      blockedStage: reviewBlocked ? 'reviewed' : null,
      nextAction: reviewBlocked ? 'Manual review required; final evidence report published' : 'QA review complete'
    };
    if (!checkOnly) fs.writeFileSync(statusPath, JSON.stringify(localStatus, null, 2) + '\n', 'utf8');
  }
  // Derive the count from published attempts, plus one already queued retry.
  // A stale queue for a permanent block is deliberately cleared.
  const recordedAttempts = fs.existsSync(path.join(dir, 'history'))
    ? fs.readdirSync(path.join(dir, 'history')).filter((name) => /^attempt-\d+-test\.json$/i.test(name)).length
    : 0;
  // The durable retry count is the number of retries actually represented by
  // test history. This repairs old state where blocked transitions were counted
  // but later failed/unverified attempts were not.
  const recordedRetries = Math.max(0, recordedAttempts - 1);
  const retryLimit = MAX_RETRIES;
  const queuedRetry = wasQueuedRetry && retryEligible && latestNumber < MAX_TEST_ATTEMPTS;
  // A queued retry counts once; completed retry attempts come from history.
  // Repeated bundler runs cannot spend the limit again for the same attempt.
  // Attempt two is retry one. Eligibility is bounded by attempt history,
  // never by this display counter.
  const retries = latestAttempt
    ? recordedRetries + Number(queuedRetry)
    : (Number.isFinite(Number(localStatus.retries)) ? Number(localStatus.retries) : 0);
  localStatus = { ...localStatus, retries, testAttempts: recordedAttempts };
  if (!checkOnly) {
    fs.writeFileSync(path.join(dir, 'status.json'), JSON.stringify(localStatus, null, 2) + "\n", 'utf8');
  }
  // Retry only a specifically classified transient failure, once. An
  // inconclusive review of an otherwise passed attempt may also retry once.
  if (localStatus.criteriaVerified === true && !successfulReview && retryEligible
      && !queuedRetry && latestAttempt && latestNumber < MAX_TEST_ATTEMPTS && jiraReadyForTesting(ticket)) {
    localStatus = {
      ...localStatus,
      qaStatus: 'Ready for Testing',
      workflowState: 'Retry Queued',
      retries: retries + 1,
      retryLimit,
      blockedStage: null,
      nextAction: 'Create retry handoff',
      updatedAt: new Date().toISOString()
    };
    if (!checkOnly) fs.writeFileSync(path.join(dir, 'status.json'), JSON.stringify(localStatus, null, 2) + "\n", 'utf8');
  }
  // Permanent blocks and exhausted transient attempts always get a final
  // evidence review and report, including when stopped after attempt one.
  const finalReviewRequired = latestAttempt && !successfulReview && !manualRetry && (
    disposition === 'manual'
    || (reviewHasReport && ['failed', 'blocked'].includes(reviewOutcome))
    || latestNumber >= MAX_TEST_ATTEMPTS
  );
  if (!criteriaHold && finalReviewRequired) {
    localStatus = reviewHasReport
      ? {
          ...localStatus,
          qaStatus: 'Blocked',
          workflowState: 'Blocked',
          blockedStage: 'reviewed',
          nextAction: 'Manual review required; final evidence report published'
        }
      : {
          ...localStatus,
          qaStatus: 'Awaiting Evidence Review',
          workflowState: ticket.jira.status || localStatus.workflowState,
          blockedStage: 'evidence_review',
          nextAction: 'Create final evidence review handoff'
        };
    if (!checkOnly) fs.writeFileSync(statusPath, JSON.stringify(localStatus, null, 2) + '\n', 'utf8');
  }
  return { ...ticket, status: mergeStatus(ticket, localStatus) };
}

function criteriaMarkdown(ticket) {
  const lines = ticket.acceptanceCriteria.length
    ? ticket.acceptanceCriteria.map((line) => `- [ ] ${line}`).join('\n')
    : '- No acceptance criteria extracted from the Jira description.';
  return `<!-- Generated from Jira acceptance criteria. -->

${lines}
`;
}
function markdown(ticket) {
  const criteria = ticket.acceptanceCriteria.length
    ? ticket.acceptanceCriteria.map((line, i) => `${i + 1}. ${line}`).join('\n')
    : 'No acceptance criteria extracted.';
  const subtasks = ticket.subtasks.length
    ? ticket.subtasks.map((s) => `- ${s.key}: ${s.summary} (${s.status})`).join('\n')
    : 'No subtasks imported.';
  return `# ${ticket.key}: ${ticket.summary}\n\n## Current State\n\n- Jira status: ${ticket.jira.status || 'Unknown'}\n- QA outcome: ${ticket.status.qaOutcome}\n- Workflow state: ${ticket.status.workflowState}\n- Action owner: ${ticket.status.actionOwner}\n- Next action: ${ticket.status.nextAction}\n- Jira: ${ticket.jira.url}\n\n## Acceptance Criteria\n\n${criteria}\n\n## Subtasks\n\n${subtasks}\n\n## Description\n\n${ticket.description || 'No description imported.'}\n`;
}

function criteriaReady(ticket) {
  const file = path.join(root, 'tickets', ticket.key, 'criteria.md');
  if (!fs.existsSync(file)) return false;
  const text = fs.readFileSync(file, 'utf8');
  if (/No acceptance criteria extracted/i.test(text)) return false;
  return /^-\s+\[ \]\s+\S/m.test(text);
}

function jiraReadyForTesting(ticket) {
  return String(ticket.jira.status || '').trim().toLowerCase() === 'ready for testing';
}

function handoffFor(ticket) {
  const qaStatus = String(ticket.status.qaStatus || '').trim().toLowerCase();
  const workflowState = String(ticket.status.workflowState || '').trim().toLowerCase();
  const nextAction = String(ticket.status.nextAction || '').trim().toLowerCase();
  const historyDir = path.join(ticketsDir, ticket.key, 'history');
  const attempts = fs.existsSync(historyDir)
    ? fs.readdirSync(historyDir).filter((name) => /^attempt-\d+-test\.json$/i.test(name)).sort()
    : [];
  const latestAttempt = Number(attempts.at(-1)?.match(/attempt-(\d+)-test/i)?.[1] || 0);
  const review = readJson(path.join(ticketsDir, ticket.key, 'review.json'), null);
  const reviewedAttempt = Number(review?.historyAttempt || review?.evidenceFolder?.match(/attempt-(\d+)/i)?.[1] || 0);
  const reviewHasReport = review?.noOp !== true
    && reviewedAttempt >= latestAttempt
    && fs.existsSync(path.join(ticketsDir, ticket.key, 'report.pdf'))
    && fs.statSync(path.join(ticketsDir, ticket.key, 'report.pdf')).size > 0;
  const guideImpactPolicy = readJson(guideImpactPolicyPath, { enabled: false, onlyForPassedEvidenceReviews: true });
  const guideUpdatePolicy = readJson(guideUpdatePolicyPath, { enabled: false, onlyForPassedEvidenceReviews: true });
  const guideImpact = readJson(path.join(ticketsDir, ticket.key, 'guide-impact.json'), null);
  const guideUpdate = readJson(path.join(ticketsDir, ticket.key, 'guide-update.json'), null);
  if (ticket.status.criteriaVerified !== true && ticket.status.blockedStage === 'criteria') return null;
  if (ticket.status.criteriaVerified !== true) {
    return {
      handoffId: `handoff-${ticket.key}-criteria`,
      handoffVersion: `${ticket.key}:criteria_conversion:${ticket.jira.updated || ticket.source.importedAt || 'current'}`,
      action: 'criteria_conversion',
      brief: 'docs/briefs/criteria-conversion.md',
      owner: 'criteria-converter',
      ticket: ticket.key,
      inputs: { ticketJson: `tickets/${ticket.key}/ticket.json`, generated: `status/generated/${ticket.key}.json` },
      expectedOutput: { path: `tickets/${ticket.key}/criteria.md`, schema: 'v4-qa-criteria.v1' }
    };
  }
  const needsReview = jiraReadyForTesting(ticket)
    && fs.existsSync(path.join(ticketsDir, ticket.key, 'results.json'))
    && latestAttempt > reviewedAttempt
    && !reviewHasReport
    && (ticket.status.qaStatus === 'Awaiting Evidence Review' || latestAttempt >= MAX_TEST_ATTEMPTS);
  if (needsReview) {
    return {
      handoffId: `handoff-${ticket.key}-review-attempt-${String(latestAttempt).padStart(3, '0')}`,
      handoffVersion: `${ticket.key}:evidence_review:${latestAttempt}`,
      attempt: latestAttempt,
      action: 'evidence_review',
      brief: 'docs/briefs/evidence-review.md',
      owner: 'evidence-reviewer',
      ticket: ticket.key,
      inputs: { results: `tickets/${ticket.key}/results.json`, generated: `status/generated/${ticket.key}.json` },
      expectedOutput: { path: `tickets/${ticket.key}/review.json`, schema: 'v4-qa-review.v1' }
    };
  }
  const passedReview = passedEvidenceReview(path.join(ticketsDir, ticket.key), review, latestAttempt, reviewedAttempt, latestAttempt);
  if (guideImpactPolicy.enabled === true
    && guideImpactPolicy.onlyForPassedEvidenceReviews === true
    && passedReview
    && !guideImpact?.decision) {
    return {
      handoffId: `handoff-${ticket.key}-guide-impact`,
      handoffVersion: `${ticket.key}:guide_impact_assessment:${latestAttempt}`,
      action: 'guide_impact_assessment',
      brief: 'docs/briefs/user-guide-impact.md',
      owner: 'guide-impact-assessor',
      ticket: ticket.key,
      inputs: {
        ticketJson: `tickets/${ticket.key}/ticket.json`,
        generated: `status/generated/${ticket.key}.json`,
        review: `tickets/${ticket.key}/review.json`,
        report: `tickets/${ticket.key}/report.md`,
        policy: 'config/user-guide-impact-policy.json'
      },
      expectedOutput: { path: `tickets/${ticket.key}/guide-impact.json`, schema: 'v4-user-guide-impact.v1' }
    };
  }
  if (guideUpdatePolicy.enabled === true
    && guideUpdatePolicy.onlyForPassedEvidenceReviews === true
    && guideImpact?.decision === 'update_required'
    && passedReview
    && !guideUpdate?.title) {
    const editorialPath = `tickets/${ticket.key}/guide-amendment-request.json`;
    const editorialRequest = readJson(path.join(root, editorialPath), null);
    return {
      handoffId: `handoff-${ticket.key}-guide-update`,
      handoffVersion: `${ticket.key}:guide_update_authoring:${latestAttempt}`,
      action: 'guide_update_authoring',
      brief: 'docs/briefs/user-guide-authoring.md',
      owner: 'guide-update-author',
      ticket: ticket.key,
      inputs: {
        ticketJson: `tickets/${ticket.key}/ticket.json`,
        generated: `status/generated/${ticket.key}.json`,
        review: `tickets/${ticket.key}/review.json`,
        report: `tickets/${ticket.key}/report.md`,
        results: `tickets/${ticket.key}/results.json`,
        impact: `tickets/${ticket.key}/guide-impact.json`,
        ...(editorialRequest?.cycleId === ticket.cycleId && {
          editorialRequest: editorialPath,
        }),
        policy: 'config/user-guide-update-policy.json'
      },
      expectedOutput: { path: `tickets/${ticket.key}/guide-update.json`, schema: 'v4-user-guide-update.v1' }
    };
  }
  const testingEligible = jiraReadyForTesting(ticket)
    && latestAttempt < MAX_TEST_ATTEMPTS
    && (qaStatus === 'ready for testing' || qaStatus === 'retry queued' || workflowState === 'retry queued' || nextAction === 'create testing handoff')
    && criteriaReady(ticket);
  if (testingEligible) {
    const nextAttempt = Math.max(1, latestAttempt + 1);
    return {
      handoffId: workflowState === 'retry queued'
        ? `handoff-${ticket.key}-retry-attempt-${String(nextAttempt).padStart(3, '0')}`
        : `handoff-${ticket.key}-test-attempt-${String(nextAttempt).padStart(3, '0')}`,
      handoffVersion: `${ticket.key}:test_ticket:${nextAttempt}`,
      attempt: nextAttempt,
      action: 'test_ticket',
      brief: 'docs/briefs/qa-testing.md',
      owner: 'ticket-tester',
      ticket: ticket.key,
      inputs: {
        criteria: `tickets/${ticket.key}/criteria.md`,
        ticketJson: `tickets/${ticket.key}/ticket.json`,
        status: `tickets/${ticket.key}/status.json`
      },
      expectedOutput: { path: `tickets/${ticket.key}/results.json`, schema: 'v4-qa-test-result.v1' }
    };
  }
  return null;
}

const ticketDirs = fs.existsSync(ticketsDir)
  ? fs.readdirSync(ticketsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(ticketsDir, entry.name, 'ticket.json')))
    .map((entry) => entry.name)
    .sort()
  : [];

const tickets = ticketDirs.map(normalizeTicket);
const verificationPolicy = validateVerificationBatch(readJson(path.join(root, 'config/qa-verification-batch.json'), null));
const handoffs = tickets.map(ticket => {
  let handoff = scopeHandoff(handoffFor(ticket), ticket.cycleId);
  if (handoff?.action === 'evidence_review') {
    const dir = path.join(ticketsDir, ticket.key);
    handoff = reviewInputHandoff(handoff, { results: readJson(path.join(dir, 'results.json')),
      criteria: fs.readFileSync(path.join(dir, 'criteria.md'), 'utf8'), context: ticket.testingContext });
  }
  return coverageHandoff(contextHandoff(handoff, ticket.testingContext));
})
  .filter(handoff => handoff && verificationAllows(handoff, verificationPolicy));
// The QA stage may be complete while guide work is still queued. Project the
// actual guide handoff rather than displaying a misleading terminal action.
const guideActions = { guide_impact_assessment: 'Create user-guide impact assessment handoff',
  guide_update_authoring: 'Create user-guide update authoring handoff' };
for (const handoff of handoffs) {
  if (!guideActions[handoff.action]) continue;
  const ticket = tickets.find(item => item.key === handoff.ticket);
  ticket.status.nextAction = guideActions[handoff.action];
}
for (const ticket of tickets) {
  if (verificationPolicy?.enabled === true && verificationPolicy.held.includes(ticket.key)
      && !handoffs.some(handoff => handoff.ticket === ticket.key)) {
    ticket.status.nextAction = `Awaiting controlled tester verification release; Jira: ${ticket.jira.status}`;
    ticket.status.actionOwner = 'Human';
  }
}
// Compact, deterministic guide index for the authoring worker. Include
// archived source tickets because their approved sections remain in the guide.
const guideRecords = [];
for (const base of [ticketsDir, path.join(root, 'archive', 'tickets')]) {
  if (!fs.existsSync(base)) continue;
  for (const entry of fs.readdirSync(base, { withFileTypes: true })) {
    if (!entry.isDirectory() || !/^TEST2-\d+$/.test(entry.name)) continue;
    const ticketDir = path.join(base, entry.name);
    const cycleDir = path.join(ticketDir, 'cycles');
    const candidates = fs.existsSync(cycleDir) ? fs.readdirSync(cycleDir).filter(name => /^cycle-\d+$/.test(name)).sort().map(name => path.join(cycleDir, name, 'guide-update.json')) : [];
    candidates.push(path.join(ticketDir, 'guide-update.json'));
    const file = candidates.filter(file => fs.existsSync(file)).at(-1);
    if (!file) continue;
    const update = readJson(file);
    guideRecords.push({ ticket: entry.name, title: update.title, affectedSection: update.affectedSection,
      changeType: update.changeType, supersedesTicket: update.supersedesTicket || null, recordPath: path.relative(root, file).replaceAll('\\', '/') });
  }
}
const guidePlanFile = path.join(root, 'config', 'user-guide-plan.json');
const guidePlan = fs.existsSync(guidePlanFile) ? readJson(guidePlanFile) : {};
const guideMarkers = guidePlan.publicationMode === 'private'
  ? new Map()
  : guideMarkerCounts(path.join(root, guidePlan.publishedGuide || 'assets/user-guide/V4 User Guide.docx'));
const superseded = new Set(guideRecords.filter(record => guideMarkers.get(record.ticket) === 1 && record.supersedesTicket !== record.ticket).map(record => record.supersedesTicket).filter(Boolean));
writeJson(path.join(outDir, 'guide-updates.json'), { schema: 'v4-guide-updates-index.v1',
  ...(guidePlan.publicationMode === 'private' ? { publicationMode: 'private' } : {}),
  sections: guideRecords.filter(record => guideMarkers.get(record.ticket) === 1 && !superseded.has(record.ticket))
    .map(({ ticket, title, affectedSection, recordPath }) => ({ ticket, title, affectedSection, recordPath }))
    .sort((a, b) => a.ticket.localeCompare(b.ticket, undefined, { numeric: true })) });
// status/generated is a derived projection. Remove records for ticket folders
// that the importer has deleted so stale tickets cannot remain in GitHub.
if (!checkOnly && fs.existsSync(generatedDir)) {
  const activeKeys = new Set(tickets.map((ticket) => ticket.key));
  for (const entry of fs.readdirSync(generatedDir, { withFileTypes: true })) {
    if (!entry.isFile() || !/^TEST2-\d+\.json$/.test(entry.name)) continue;
    const key = entry.name.slice(0, -'.json'.length);
    if (!activeKeys.has(key)) fs.rmSync(path.join(generatedDir, entry.name), { force: true });
  }
}
const generatedAt = tickets.map((t) => t.status.updatedAt || t.jira.updated || t.jira.created).filter(Boolean).sort().at(-1) || null;
const displayTickets = [...tickets].sort((a, b) => String(a.jira.status || 'Unknown').localeCompare(String(b.jira.status || 'Unknown')) || a.key.localeCompare(b.key, undefined, { numeric: true }));
// Dashboard links need file availability, not a fetch of every ticket's report.
const hasReportFile = (key, name) => {
  const file = path.join(ticketsDir, key, name);
  return fs.existsSync(file) && fs.statSync(file).isFile() && fs.statSync(file).size > 0;
};
const summary = {
  schema: 'v4-qa-status.v1',
  generatedAt,
  counts: {
    tickets: tickets.length,
    handoffs: handoffs.length,
    byWorkflowState: Object.fromEntries([...new Set(tickets.map((t) => t.status.workflowState))].sort().map((state) => [state, tickets.filter((t) => t.status.workflowState === state).length])),
    byQaOutcome: Object.fromEntries([...new Set(tickets.map((t) => t.status.qaOutcome))].sort().map((outcome) => [outcome, tickets.filter((t) => t.status.qaOutcome === outcome).length]))
  },
  policy: {
    jira: 'read_only_import',
    codex: 'trigger_only_from_handoffs',
    tracker: 'publish_only_approved_status',
    missingEvidence: 'warning_not_pass'
  },
  tickets: displayTickets.map((t) => ({
    key: t.key,
    cycleId: t.cycleId,
    summary: t.summary,
    jiraStatus: t.jira.status,
    workflowState: t.status.workflowState,
    qaStatus: t.status.qaStatus,
    qaOutcome: t.status.qaOutcome,
    guideImpact: t.status.guideImpact?.decision || null,
    guideUpdate: t.status.guideUpdate?.title || null,
    actionOwner: t.status.actionOwner,
    nextAction: t.status.nextAction,
    updatedAt: t.status.updatedAt,
    retries: t.status.retries,
    retryLimit: MAX_RETRIES,
    testAttempts: t.status.testAttempts,
    reportAvailable: hasReportFile(t.key, 'report.pdf'),
    editableReportAvailable: hasReportFile(t.key, 'report.pdf') && hasReportFile(t.key, 'report.docx'),
    retryLabel: t.status.retries > 0 ? `Retry ${t.status.retries}/${MAX_RETRIES}` : ''
  }))
};

const report = ['# Ticket Status', '', `Updated: ${summary.generatedAt || 'unknown'}`, '', '| Ticket | Jira Status | QA Status | Retry | Summary |', '| --- | --- | --- | --- |', ...displayTickets.map((t) => `| ${t.key} | ${t.jira.status || 'Unknown'} | ${t.status.qaStatus} | ${t.status.retries > 0 ? `Retry ${t.status.retries}/${MAX_RETRIES}` : ''} | ${t.summary.replace(/\|/g, '\\|')} |`) , ''].join('\n');
writeText(path.join(outDir, 'ticket-status.md'), report);

writeJson(path.join(outDir, 'tickets.json'), summary);
writeJson(path.join(outDir, 'handoffs.json'), { schema: 'v4-qa-handoffs.v1', generatedAt: summary.generatedAt, handoffs });
for (const ticket of tickets) {
  writeJson(path.join(generatedDir, `${ticket.key}.json`), ticket);
  const criteriaFile = path.join('tickets', ticket.key, 'criteria.md');
  // Seed new tickets only. Once present, criteria belong to the criteria worker;
  // polling Jira or bundling status must never replace the tester's checklist.
  if (!fs.existsSync(criteriaFile)) {
    writeText(criteriaFile, criteriaMarkdown(ticket));
  }
  writeText(path.join('tickets', ticket.key, 'ticket.md'), markdown(ticket));
}

console.log(JSON.stringify({ ok: true, tickets: tickets.length, handoffs: handoffs.length }, null, 2));





