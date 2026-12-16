import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const jiraTestingStatuses = new Set(['ready for testing', 'testing in progress']);
const outcomes = new Set(['Passed', 'Failed', 'Blocked']);
const ticketPattern = /^TEST2-[1-9]\d*$/;
const cyclePattern = /^cycle-\d{3,}$/;

function reportLink(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error('Use a clean HTTPS link to the approved report or evidence page, without a query, fragment or credentials.');
  }
  return url.href;
}

export function previewJiraReport(key, url, commit, read) {
  if (!ticketPattern.test(key)) throw new Error('The report preview only accepts a TEST2 issue key.');
  const link = reportLink(url);
  const skip = (reason) => ({ mode: 'preview-only', ticket: key, commit, eligible: false, reason });
  const root = `tickets/${key}`;
  const summary = read.json('status/tickets.json');
  if (summary?.schema !== 'v4-qa-status.v1') throw new Error('The published QA status summary is missing or unsupported.');
  const ticket = summary.tickets?.find((entry) => entry.key === key);
  if (!ticket) return skip('Issue is absent from the active QA status summary.');
  if (!jiraTestingStatuses.has(String(ticket.jiraStatus).trim().toLowerCase())) {
    return skip('The imported Jira status is outside the testing workflow.');
  }

  const source = read.json(`${root}/ticket.json`);
  if (source?.key !== key || !/^\d+$/.test(String(source.id)) || !source.id) return skip('Missing or mismatched TEST2 Jira identity.');
  if (source.fields?.status?.name !== ticket.jiraStatus) return skip('Status Bundler has not caught up with the imported Jira status.');
  const cycle = read.json(`${root}/qa-cycle.json`);
  if (cycle?.schema !== 'v4-qa-cycle.v1' || !cyclePattern.test(cycle.cycleId) || Number(cycle.cycleId.slice(6)) < 1
      || cycle.cycleId !== ticket.cycleId || cycle.reworkPending !== false) {
    return skip('The cycle identity is missing, out of date or awaiting rework.');
  }

  const queue = read.json('status/handoffs.json');
  if (queue?.schema !== 'v4-qa-handoffs.v1' || !Array.isArray(queue.handoffs)) throw new Error('The published QA handoff queue is missing or unsupported.');
  if (queue.handoffs.some((item) => item.ticket === key && ['criteria_conversion', 'test_ticket', 'evidence_review'].includes(item.action))) {
    return skip('A QA handoff is still pending for this issue.');
  }

  const reviewFile = `${root}/review.json`;
  const review = read.json(reviewFile);
  const attempt = Number(ticket.testAttempts);
  const versionPrefix = `${key}:${cycle.cycleId}:evidence_review:${attempt}`;
  const version = review?.handoffVersion;
  if (!Number.isInteger(attempt) || attempt < 1 || review?.ticket !== key || review.cycleId !== cycle.cycleId
      || typeof version !== 'string' || !(version === versionPrefix || version.startsWith(`${versionPrefix}:`))
      || (review.historyAttempt != null && Number(review.historyAttempt) !== attempt)) {
    return skip('There is no published evidence review for the current attempt and cycle.');
  }
  if (!outcomes.has(review.overallOutcome) || review.overallOutcome !== ticket.qaOutcome
      || review.qaStatus !== ticket.qaStatus
      || review.qaStatus !== (review.overallOutcome === 'Blocked' ? 'Blocked' : 'Evidence Reviewed')) {
    return skip('The reviewed outcome does not match the published QA status.');
  }
  const pdf = `${root}/report.pdf`;
  if (ticket.reportAvailable !== true || !read.nonEmptyBlob(pdf)) return skip('The reviewed PDF is not available in the published snapshot.');

  const issueId = String(source.id);
  const publicationKey = createHash('sha256').update(JSON.stringify([issueId, cycle.cycleId, version, read.objectId(reviewFile), read.objectId(pdf), link])).digest('hex');
  return {
    mode: 'preview-only', eligible: true, ticket: key, jiraIssueId: issueId, commit,
    cycleId: cycle.cycleId, attempt, publicationKey,
    requestPreview: {
      method: 'POST', path: `/rest/api/3/issue/${issueId}/remotelink`,
      body: {
        globalId: `system=metricell-test2&id=${issueId}:qa-report`,
        relationship: 'QA report',
        object: { url: link, title: `QA report: ${review.overallOutcome}`, summary: `${key} · ${cycle.cycleId} · attempt ${attempt}` },
      },
    },
  };
}

function run(args) {
  if (args.length !== 2 || !ticketPattern.test(args[0])) {
    throw new Error('Usage: node scripts/jira-report-preview.mjs TEST2-87 https://approved-internal-report-url');
  }
  const repo = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
  const git = (...args) => execFileSync(process.env.TEST2_GIT || 'git', args, {
    cwd: repo, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, GIT_NO_LAZY_FETCH: '1' },
  }).trim();
  const commit = git('rev-parse', '--verify', 'refs/remotes/origin/main^{commit}');
  const objectId = (file) => git('rev-parse', '--verify', `${commit}:${file}`);
  const optionalObject = (file) => {
    try { return objectId(file); } catch (error) {
      if (/does not exist in|Needed a single revision/i.test(String(error.stderr))) return null;
      throw error;
    }
  };
  const read = {
    objectId,
    json(file) { return optionalObject(file) ? JSON.parse(git('show', `${commit}:${file}`)) : null; },
    nonEmptyBlob(file) {
      const object = optionalObject(file);
      return Boolean(object && git('cat-file', '-t', object) === 'blob' && Number(git('cat-file', '-s', object)) > 0);
    },
  };
  return previewJiraReport(...args, commit, read);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { console.log(JSON.stringify(run(process.argv.slice(2)), null, 2)); }
  catch (error) {
    console.error(`Jira report preview: ${error.message}`);
    process.exitCode = 1;
  }
}
