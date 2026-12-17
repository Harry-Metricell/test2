import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { formatReviewReport } from './format-review-report.mjs';
import { reportPushArgs, fetchedPublicationSha } from './git-report-push-policy.mjs';
import { reportVerificationTimeout } from './report-process-policy.mjs';
import { validateEvidenceCoverage } from './evidence-coverage.mjs';
import { verifyCaptures } from './tester-capture.mjs';
import { copySupportingEvidence } from './supporting-evidence.mjs';
import { hasCompleteScreenshotCaptions } from './guide-screenshot-captions.mjs';
import { guideInstructionIssues, guideNoteIssues, guideEditorialIssues } from './guide-instruction-policy.mjs';
import { guideMarkerCounts } from './guide-document-index.mjs';
import { criteriaQualityErrors } from './criteria-quality.mjs';
import { serviceImportRefresh } from './jira-import-refresh.mjs';
import { serviceUsage } from './qa-token-usage.mjs';
import { siteTokenUsage, retainPublishedUsage } from './site-token-usage.mjs';
import { normalizeBrowserToolBlock, isNoEvidenceBlock } from './test-result-policy.mjs';
import { readCycle, evidenceBase, firstCycle, latestGuideRecord, publicationStillCurrent } from './testing-cycle.mjs';
import { readTestingContext, contextualCriteria, requireTestedModule } from './testing-context.mjs';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const sourceRepo = path.resolve(process.env.TEST2_REPO || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
let repo = sourceRepo;
const evidenceRoot = process.env.TEST2_EVIDENCE || path.join(os.homedir(), 'Documents', 'V4-QA-evidence');
const stagingRoot = process.env.TEST2_STAGING_ROOT || path.join(repo, '.agent-staging');
const publisherIndex = path.join(process.env.TEMP || '.', `test2-publisher-index-${process.pid}`);
const publisherLock = process.env.TEST2_PUBLISHER_LOCK
  || path.join(process.env.LOCALAPPDATA || repo, 'TEST2', 'publisher.lock');
const logFile = process.env.TEST2_PUBLISHER_LOG || path.join(path.dirname(publisherLock), 'publisher.log');
const transientRetentionMs = 14 * 24 * 60 * 60 * 1000;
function log(event, detail = {}) {
  fs.mkdirSync(path.dirname(logFile), { recursive: true });
  if (fs.existsSync(logFile) && fs.statSync(logFile).size > 1024 * 1024) {
    fs.copyFileSync(logFile, `${logFile}.previous`);
    fs.truncateSync(logFile);
  }
  fs.appendFileSync(logFile, `${JSON.stringify({ at: new Date().toISOString(), event, ...detail })}\n`);
}
let activeRun;
process.on('uncaughtExceptionMonitor', error => {
  log('failed', { message: error.message, run: activeRun });
  // Retain failed outputs and give other handoffs a chance on the next tick.
  if (activeRun) {
    try { fs.writeFileSync(path.join(activeRun, 'publisher-error.json'), JSON.stringify({ at: Date.now(), message: error.message })); } catch {}
  }
});
process.on('exit', code => log('exit', { code }));
log('started', { repo: sourceRepo, stagingRoot });

function acquirePublisherLock() {
  fs.mkdirSync(path.dirname(publisherLock), { recursive: true });
  try {
    fs.mkdirSync(publisherLock);
    fs.writeFileSync(path.join(publisherLock, 'pid'), String(process.pid), 'utf8');
    return true;
  } catch {
    try {
      const age = Date.now() - fs.statSync(publisherLock).mtimeMs;
      if (age > 15 * 60 * 1000) {
        fs.rmSync(publisherLock, { recursive: true, force: true });
        fs.mkdirSync(publisherLock);
        fs.writeFileSync(path.join(publisherLock, 'pid'), String(process.pid), 'utf8');
        return true;
      }
    } catch {}
    return false;
  }
}

if (!acquirePublisherLock()) process.exit(0);
process.on('exit', () => { try { fs.rmSync(publisherLock, { recursive: true, force: true }); } catch {} });

// Best-effort local counters only. Measurement must never block QA publication.
try { serviceUsage(sourceRepo); } catch { log('usage_collection_unavailable'); }

function readJson(file) {
  const raw = fs.readFileSync(file, 'utf8');
  try {
    return JSON.parse(raw.replace(/^\uFEFF/, ''));
  } catch (error) {
    // Some Windows workers emit paths with single backslashes. Repair only
    // invalid JSON escape sequences; valid JSON escapes remain unchanged.
    const repaired = raw.replace(/\\(?!["\\/bfnrtu])/g, '\\\\');
    try { return JSON.parse(repaired); } catch { throw error; }
  }
}
function writeJson(file, value) {
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}
function fail(message) { throw new Error(message); }
function ticketKey(value) {
  if (!/^TEST2-[0-9]+$/.test(value || '')) fail(`Invalid ticket key: ${value}`);
  return value;
}
function gitPath() {
  const candidates = [];
  if (process.env.TEST2_GIT) candidates.push(process.env.TEST2_GIT);
  const desktop = path.join(process.env.LOCALAPPDATA || '', 'GitHubDesktop');
  if (fs.existsSync(desktop)) {
    for (const entry of fs.readdirSync(desktop, { withFileTypes: true }).sort((a, b) => b.name.localeCompare(a.name))) {
      if (entry.isDirectory() && entry.name.startsWith('app-')) {
        candidates.push(path.join(desktop, entry.name, 'resources', 'app', 'git', 'cmd', 'git.exe'));
      }
    }
  }
  // Prefer GitHub Desktop's Git: its bundled credential manager is the one
  // authenticated by the user's Desktop sign-in and is available to the
  // unattended publisher task.
  candidates.push(path.join(os.homedir(), '.cache', 'codex-runtimes', 'codex-primary-runtime', 'dependencies', 'native', 'git', 'cmd', 'git.exe'));
  candidates.push('C:\\Program Files\\Git\\cmd\\git.exe', 'git');
  return candidates.find(candidate => candidate === 'git' || fs.existsSync(candidate)) || 'git';
}
const git = gitPath();
function runGit(args) {
  const gitRoot = path.dirname(path.dirname(git));
  const binPath = path.join(gitRoot, 'mingw64', 'bin');
  const execPath = fs.existsSync(path.join(binPath, 'git-remote-https.exe'))
    ? binPath
    : path.join(gitRoot, 'mingw64', 'libexec', 'git-core');
  return execFileSync(git, ['-C', repo, ...args], {
    timeout: 60000,
    encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'Never',
      GIT_EXEC_PATH: execPath,
      GIT_INDEX_FILE: publisherIndex,
      PATH: `${binPath};${process.env.PATH || ''}`
    }
  }).trim();
}
function runGitAt(cwd, args, indexFile) {
  const gitRoot = path.dirname(path.dirname(git));
  const binPath = path.join(gitRoot, 'mingw64', 'bin');
  const execPath = fs.existsSync(path.join(binPath, 'git-remote-https.exe'))
    ? binPath
    : path.join(gitRoot, 'mingw64', 'libexec', 'git-core');
  return execFileSync(git, ['-C', cwd, ...args], {
    timeout: 60000,
    encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'Never',
      GIT_EXEC_PATH: execPath,
      ...(indexFile ? { GIT_INDEX_FILE: indexFile } : {}),
      PATH: `${binPath};${process.env.PATH || ''}`
    }
  }).trim();
}
function fetchLatest() {
  // Desktop sync and the publisher share origin/main. If both fetch at once,
  // Git can reject one ref update even though the remote fetch succeeded.
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      runGit(['fetch', 'origin', 'main']);
      return;
    } catch (error) {
      const detail = String(error.stderr || error.message);
      const refRace = /incorrect old value|cannot lock ref|is at .+ but expected/i.test(detail);
      if (!refRace || attempt === 3) throw error;
      log('fetch_ref_race_retry', { attempt });
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, attempt * 250);
    }
  }
}
function syncBeforePublish() {
  fetchLatest();
}
function ensurePath(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
}
function copyFolder(source, target) {
  if (fs.existsSync(source)) fs.cpSync(source, target, { recursive: true, force: true });
}
function nextEvidenceAttempt(key, status, handoffId) {
  // Handoffs carry their durable attempt number. Reuse it if a prior push
  // failed after copying evidence, so retrying publication cannot renumber the
  // same tester output.
  const handoffAttempt = String(handoffId || '').match(/-attempt-(\d+)$/i)?.[1];
  if (handoffAttempt) return Number(handoffAttempt);
  let attempt = Math.max(1, Number(status.retries || 0) + 1);
  const root = path.join(evidenceRoot, key, 'screenshots');
  while (fs.existsSync(path.join(root, `attempt-${String(attempt).padStart(3, '0')}`))) attempt += 1;
  return attempt;
}
function cleanupRun(run, directFile) {
  try {
    fs.rmSync(run, { force: true, recursive: !directFile });
    return true;
  } catch (error) {
    console.warn(`Published but temporary cleanup is pending: ${error.code || error.message}`);
    return false;
  }
}
function archiveStaleRun(run, handoffId) {
  const archiveRoot = path.join(stagingRoot, 'archive-stale-output');
  fs.mkdirSync(archiveRoot, { recursive: true });
  const target = path.join(archiveRoot, `${path.basename(run)}-${Date.now()}-${process.pid}`);
  fs.renameSync(run, target);
  log('stale_worker_archived', { handoffId, archivePath: target });
  return target;
}
function pruneTransientStaging(root) {
  // Keep worker output, screenshots, publisher errors and all permanent
  // evidence.  Only remove old renderer/debug by-products that can always be
  // regenerated from retained worker output.
  const transientName = /^(?:console-.*\.log|page-.*\.yml|TEST2-\d+-report-(?:render|check|page-\d+)\.(?:docx|pdf|png)|report-generated-\d+\.(?:docx|pdf)|report-images-\d+\.json)$/i;
  let removed = 0;
  if (!fs.existsSync(root)) return removed;
  const visit = directory => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const target = path.join(directory, entry.name);
      if (entry.isDirectory()) visit(target);
      else if (transientName.test(entry.name) && Date.now() - fs.statSync(target).mtimeMs > transientRetentionMs) {
        fs.rmSync(target, { force: true });
        removed += 1;
      }
    }
  };
  visit(root);
  if (removed) log('staging_retention_pruned', { removed, retentionDays: transientRetentionMs / 86400000 });
  return removed;
}
function nonEmpty(file) {
  return fs.existsSync(file) && fs.statSync(file).size > 0;
}
function pngEvidence(dir) {
  if (!fs.existsSync(dir)) return false;
  return fs.readdirSync(dir).some(name => name.toLowerCase().endsWith('.png') && nonEmpty(path.join(dir, name)));
}

const VALID_OUTCOMES = new Set(['passed', 'failed', 'blocked', 'unverified']);

function requiredCriteria(ticketDir) {
  const criteriaFile = path.join(ticketDir, 'criteria.md');
  if (!fs.existsSync(criteriaFile)) fail(`Missing criteria.md for ${path.basename(ticketDir)}`);
  const criteria = fs.readFileSync(criteriaFile, 'utf8')
    .split(/\r?\n/)
    .map(line => line.match(/^\s*-\s+\[\s?\]\s+(.+?)\s*$/)?.[1])
    .filter(Boolean);
  if (!criteria.length) fail(`criteria.md has no testable checklist criteria for ${path.basename(ticketDir)}`);
  return criteria;
}

function criterionKey(value) {
  return typeof value === 'string'
    ? value.replace(/\s+/g, ' ').trim().toLocaleLowerCase()
    : '';
}

function criterionIndex(value, criteria) {
  const numeric = typeof value === 'number'
    ? value
    : typeof value === 'string' && /^\d+$/.test(value.trim())
      ? Number(value.trim())
      : null;
  if (!Number.isInteger(numeric) || numeric < 1 || numeric > criteria.length) return null;
  return numeric - 1;
}

function criterionSimilarity(left, right) {
  const ignored = new Set(['a', 'an', 'and', 'are', 'as', 'at', 'by', 'for', 'from', 'in', 'is', 'it', 'of', 'on', 'or', 'the', 'to', 'using', 'where', 'with']);
  const tokens = value => new Set(String(value || '').toLocaleLowerCase().match(/[a-z0-9]+/g)?.filter(token => token.length > 1 && !ignored.has(token)) || []);
  const leftTokens = tokens(left);
  const rightTokens = tokens(right);
  if (!leftTokens.size || !rightTokens.size) return 0;
  const overlap = [...leftTokens].filter(token => rightTokens.has(token)).length;
  return overlap / new Set([...leftTokens, ...rightTokens]).size;
}

function validateCriterionCoverage(items, criteria, label) {
  if (!Array.isArray(items) || items.length !== criteria.length) {
    fail(`${label} must contain exactly one result for each of the ${criteria.length} checklist criteria`);
  }
  const expected = new Set(criteria.map(criterionKey));
  if (expected.size !== criteria.length) fail('criteria.md contains duplicate checklist criteria');
  const actual = new Set();
  const normalized = new Array(items.length);
  const unmatched = [];
  for (const [index, item] of items.entries()) {
    const ordinal = criterionIndex(item?.criterion, criteria);
    const exactKey = criterionKey(item?.criterion);
    const exactIndex = ordinal ?? criteria.findIndex(criterion => criterionKey(criterion) === exactKey);
    if (exactIndex >= 0) {
      const key = criterionKey(criteria[exactIndex]);
      if (actual.has(key)) fail(`${label} item ${index + 1} does not map uniquely to a checklist criterion`);
      actual.add(key);
      normalized[index] = { ...item, criterion: criteria[exactIndex] };
    } else {
      unmatched.push({ index, item });
    }
  }
  // Older workers sometimes paraphrase criteria despite preserving checklist
  // order. Accept only a meaningful, unique match to that same checklist slot;
  // evidence validation below independently enforces criterion-N filenames.
  for (const { index, item } of unmatched) {
    const ranked = criteria
      .map((criterion, candidateIndex) => ({ criterion, candidateIndex, score: criterionSimilarity(item?.criterion, criterion) }))
      .filter(candidate => !actual.has(criterionKey(candidate.criterion)))
      .sort((a, b) => b.score - a.score);
    const best = ranked[0];
    const runnerUp = ranked[1];
    if (!best || best.candidateIndex !== index || best.score < 0.35
        || (runnerUp && best.score - runnerUp.score < 0.1)) {
      fail(`${label} item ${index + 1} does not map uniquely to a checklist criterion`);
    }
    actual.add(criterionKey(best.criterion));
    normalized[index] = { ...item, criterion: best.criterion };
  }
  if (actual.size !== criteria.length) fail(`${label} does not cover every checklist criterion`);

  for (const [index, item] of normalized.entries()) {
    const outcome = String(item?.outcome || item?.status || '').trim().toLowerCase();
    if (!VALID_OUTCOMES.has(outcome)) {
      fail(`${label} item ${index + 1} has an invalid outcome: ${item?.outcome || item?.status || '(missing)'}`);
    }
    normalized[index] = { ...item, outcome: outcome[0].toUpperCase() + outcome.slice(1) };
  }
  return normalized;
}

function derivedReviewOutcome(criterionOutcomes) {
  const outcomes = criterionOutcomes.map(item => String(item.outcome).trim().toLowerCase());
  if (outcomes.includes('blocked')) return 'Blocked';
  if (outcomes.includes('failed')) return 'Failed';
  if (outcomes.includes('unverified')) return 'Unverified';
  return 'Passed';
}

function validateReviewSummary(criterionOutcomes, overallOutcome, qaStatus) {
  const derived = derivedReviewOutcome(criterionOutcomes);
  if (String(overallOutcome || '').trim().toLowerCase() !== derived.toLowerCase()) {
    fail(`Evidence review overallOutcome must be ${derived}, derived from criterionOutcomes`);
  }
  const expectedQaStatus = derived === 'Blocked' ? 'Blocked' : 'Evidence Reviewed';
  if (String(qaStatus || '').trim().toLowerCase() !== expectedQaStatus.toLowerCase()) {
    fail(`Evidence review qaStatus must be ${expectedQaStatus} when overallOutcome is ${derived}`);
  }
}

function validateTesterStatus(results, qaStatus) {
  const expectedQaStatus = results.some(item => String(item.outcome).trim().toLowerCase() === 'blocked')
    ? 'Blocked'
    : 'Awaiting Evidence Review';
  if (String(qaStatus || '').trim().toLowerCase() !== expectedQaStatus.toLowerCase()) {
    fail(`Tester qaStatus must be ${expectedQaStatus}, derived from result outcomes`);
  }
}
function buildVerifiedReport(key, run, screenshots) {
  const python = process.env.TEST2_PYTHON || path.join(os.homedir(), '.cache', 'codex-runtimes', 'codex-primary-runtime', 'dependencies', 'python', 'python.exe');
  const template = process.env.TEST2_TEMPLATE || path.join(repo, 'assets', 'templates', 'Automated Test Case Template.docx');
  const builder = path.join(repo, 'scripts', 'build-evidence-report.py');
  const renderer = path.join(repo, 'scripts', 'render-docx-to-pdf.ps1');
  const pdfVerifier = path.join(repo, 'scripts', 'verify-report-pdf.py');
  const reviewFile = path.join(run, 'review-output.json');
  const docx = path.join(run, `report-generated-${process.pid}.docx`);
  const pdf = path.join(run, `report-generated-${process.pid}.pdf`);
  const imageManifest = path.join(run, `report-images-${process.pid}.json`);
  try {
    execFileSync(python, ['-c', 'import docx, PIL, pypdf'], { windowsHide: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000 });
  } catch {
    fail(`Python reporting dependencies are unavailable. Install the pinned packages in requirements-reporting.txt for ${python}.`);
  }
  execFileSync(python, [builder, '--template', template, '--review-output', reviewFile, '--criteria', path.join(repo, 'tickets', key, 'criteria.md'), '--results', path.join(repo, 'tickets', key, 'results.json'), '--screenshots', screenshots, '--output', docx, '--image-manifest', imageManifest], { windowsHide: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000 });
  if (!nonEmpty(docx)) fail('Template report generation completed without a non-empty DOCX');
  const imageSummary = readJson(imageManifest);
  const noEvidenceBlock = isNoEvidenceBlock(readJson(reviewFile), readJson(path.join(repo, 'tickets', key, 'results.json')));
  if (!Number.isInteger(imageSummary.embeddedEvidenceImages) || imageSummary.embeddedEvidenceImages < 0 || (!noEvidenceBlock && imageSummary.embeddedEvidenceImages < 1) || !Array.isArray(imageSummary.expectedEvidence) || imageSummary.expectedEvidence.length !== imageSummary.embeddedEvidenceImages) {
    fail('Template report generation did not produce a complete evidence-identity manifest');
  }
  execFileSync('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass', '-File', renderer, '-InputDocx', docx, '-OutputPdf', pdf], { windowsHide: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000 });
  if (!nonEmpty(pdf)) fail('Template PDF conversion completed without a non-empty PDF');
  const verificationTimeoutMs = reportVerificationTimeout(imageSummary.embeddedEvidenceImages);
  try {
    const audit = execFileSync(python, [pdfVerifier, '--pdf', pdf, '--image-manifest', imageManifest, '--screenshots', screenshots], { windowsHide: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: verificationTimeoutMs });
    log('pdf_evidence_verified', { ticket: key, verificationTimeoutMs, ...JSON.parse(audit) });
  } catch (error) {
    const detail = String(error.stdout || error.stderr || error.message).trim();
    fail(`PDF evidence verification failed: ${detail}`);
  }
  return { docx, pdf };
}

function buildVerifiedUserGuide(key, run) {
  const python = process.env.TEST2_PYTHON || path.join(os.homedir(), '.cache', 'codex-runtimes', 'codex-primary-runtime', 'dependencies', 'python', 'python.exe');
  const soffice = process.env.TEST2_SOFFICE || path.join(process.env.LOCALAPPDATA || '', 'TEST2', 'libreoffice', 'program', 'soffice.exe');
  if (!nonEmpty(soffice)) fail(`User-guide renderer is missing: ${soffice}`);
  const docx = path.join(repo, 'assets', 'user-guide', 'V4 User Guide.docx');
  const update = path.join(repo, 'tickets', key, 'guide-update.json');
  const builder = path.join(repo, 'scripts', 'build-user-guide.py');
  const verifier = path.join(repo, 'scripts', 'verify-user-guide.py');
  const renderDir = path.join(run, `guide-render-${process.pid}`);
  const profile = path.join(renderDir, 'lo-profile');
  fs.mkdirSync(profile, { recursive: true });
  const result = JSON.parse(execFileSync(python, [builder, '--repo', repo, '--output', docx, '--evidence-root', evidenceRoot, '--ticket', key], {
    windowsHide: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000
  }));
  if (!result.applied.includes(key)) return false;
  log('user_guide_consistency_scanned', result.consistency);
  try {
    execFileSync(soffice, [`-env:UserInstallation=${pathToFileURL(profile).href}`, '--headless', '--norestore', '--convert-to', 'pdf', '--outdir', renderDir, docx], {
      windowsHide: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000
    });
  } catch (error) {
    fail(`User-guide PDF conversion failed: ${String(error.stderr || error.message).trim()}`);
  }
  const pdf = path.join(renderDir, 'V4 User Guide.pdf');
  if (!nonEmpty(pdf)) fail('User-guide renderer did not create a non-empty PDF');
  const audit = execFileSync(python, [verifier, '--docx', docx, '--pdf', pdf, '--update', update, '--evidence-root', evidenceRoot], {
    windowsHide: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000
  });
  log('user_guide_verified', JSON.parse(audit));
  return true;
}

function preparePrivateGuide(update) {
  if (!process.env.LOCALAPPDATA) fail('Private guide requires LOCALAPPDATA on the publisher PC');
  const folder = fs.realpathSync(path.join(process.env.LOCALAPPDATA, 'TEST2', 'private-guide'));
  for (const checkout of [sourceRepo, repo]) {
    const relative = path.relative(fs.realpathSync(checkout), folder);
    if (!relative || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative))) {
      fail('Private guide storage must be outside both publication checkouts');
    }
  }
  const live = path.join(folder, 'Metricell Platform User Guide.docx');
  if (!nonEmpty(live) || fs.lstatSync(live).isSymbolicLink()) fail('Install the private V1 guide on the publisher PC');
  const sourceHash = fileSha256(live);
  const python = process.env.TEST2_PYTHON || path.join(os.homedir(), '.cache', 'codex-runtimes', 'codex-primary-runtime', 'dependencies', 'python', 'python.exe');
  const soffice = process.env.TEST2_SOFFICE || path.join(process.env.LOCALAPPDATA, 'TEST2', 'libreoffice', 'program', 'soffice.exe');
  if (!nonEmpty(soffice)) fail('Private guide PDF renderer is missing');
  const directory = fs.mkdtempSync(path.join(folder, 'verify-'));
  process.on('exit', () => { try { fs.rmSync(directory, { recursive: true, force: true }); } catch {} });
  const candidate = path.join(directory, 'candidate.docx');
  const record = path.join(directory, 'update.json');
  writeJson(record, update);
  const opts = { windowsHide: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 240000 };
  const runPrivate = (program, args) => {
    try { return execFileSync(program, args, opts); }
    catch (error) { fail(`Private guide validation failed: ${String(error.stderr || error.message).trim()}`); }
  };
  const result = JSON.parse(runPrivate(python, [path.join(repo, 'scripts', 'private-user-guide.py'),
    '--guide', live, 'apply', '--update', record, '--output', candidate, '--evidence-root', evidenceRoot]));
  const profile = pathToFileURL(path.join(directory, 'lo-profile')).href;
  const consoleRenderer = soffice.replace(/\.exe$/i, '.com');
  runPrivate(nonEmpty(consoleRenderer) ? consoleRenderer : soffice, [`-env:UserInstallation=${profile}`, '--headless', '--norestore', '--convert-to', 'pdf', '--outdir', directory, candidate]);
  const verification = JSON.parse(runPrivate(python, [path.join(repo, 'scripts', 'verify-user-guide.py'),
    '--docx', candidate, '--pdf', path.join(directory, 'candidate.pdf'), '--update', record,
    '--evidence-root', evidenceRoot, '--private-marker', result.marker]));
  log('private_guide_verified', { ticket: update.ticket, pages: verification.pages, figures: result.figures });
  return { candidate, live, sourceHash, applied: result.applied, installed: false };
}

function fileSha256(file) {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function publishUsageSnapshot() {
  if (process.env.TEST2_USAGE_SITE_DISABLED === '1') return;
  const usageDir = path.join(sourceRepo, '.agent-staging', 'usage');
  const stamp = path.join(usageDir, 'site-published.json');
  try { if (Date.now() - JSON.parse(fs.readFileSync(stamp, 'utf8')).checkedAt < 15 * 60 * 1000) return; } catch {}
  const summary = JSON.parse(fs.readFileSync(path.join(usageDir, 'summary.json'), 'utf8'));
  const collected = siteTokenUsage(summary);
  const relative = 'status/token-usage.json';
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'test2-usage-publish-'));
  const worktree = path.join(base, 'checkout');
  const cleanIndex = path.join(base, 'index');
  try {
    runGit(['worktree', 'add', '--detach', worktree, 'origin/main']);
    const target = path.join(worktree, relative);
    let previous;
    try { previous = JSON.parse(fs.readFileSync(target, 'utf8')); } catch {}
    const data = retainPublishedUsage(collected, previous);
    const body = JSON.stringify(data, null, 2) + '\n';
    if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== body) {
      fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, body);
      // worktree add inherits runGit's private index. Never assume the new
      // worktree's default index contains HEAD: initialise our own explicitly.
      runGitAt(worktree, ['read-tree', 'HEAD'], cleanIndex);
      runGitAt(worktree, ['add', '--', relative], cleanIndex);
      const staged = runGitAt(worktree, ['diff', '--cached', '--name-only'], cleanIndex);
      if (staged !== relative) fail('Usage publication must change only its allowlisted snapshot');
      runGitAt(worktree, ['commit', '-m', 'Update measured QA ticket token usage'], cleanIndex);
      const committed = runGitAt(worktree, ['diff-tree', '--no-commit-id', '--name-only', '-r', 'HEAD'], cleanIndex);
      if (committed !== relative) fail('Usage publication changed unrelated paths; refusing push');
      runGitAt(worktree, reportPushArgs(), cleanIndex); // No force push; a race retries next tick.
      const published = runGitAt(worktree, ['rev-parse', 'HEAD'], cleanIndex);
      fetchLatest(); runGit(['merge-base', '--is-ancestor', published, 'origin/main']);
      log('usage_site_published', { tickets: Object.keys(data.tickets).length });
    }
    fs.writeFileSync(stamp, JSON.stringify({ checkedAt: Date.now() }));
  } finally {
    try { runGitAt(sourceRepo, ['worktree', 'remove', '--force', worktree]); } catch {}
    try { fs.rmSync(base, { recursive: true, force: true }); } catch {}
  }
}

if (!fs.existsSync(stagingRoot)) process.exit(0);
// Refresh requests are serviced by the trusted hidden task, not a sandboxed chat.
// Refresh failures must not prevent unrelated staged ticket output publication.
try {
  const refresh = await serviceImportRefresh({ repo: sourceRepo, stagingRoot, git });
  if (refresh.status !== 'idle') log('import_refresh', { status: refresh.status, runId: refresh.runId, reason: refresh.reason });
} catch { log('import_refresh', { status: 'blocked', reason: 'Invalid import refresh request or configuration' }); }
pruneTransientStaging(stagingRoot);
// Use a private temporary index so unrelated checkout changes and index locks do not block publishing.
fs.rmSync(publisherIndex, { force: true });
syncBeforePublish();

const runs = fs.readdirSync(stagingRoot, { withFileTypes: true })
  .filter(entry => entry.isDirectory())
  .map(entry => path.join(stagingRoot, entry.name))
  .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
const run = runs.find(candidate => {
  const errorFile = path.join(candidate, 'publisher-error.json');
  if (fs.existsSync(errorFile) && Date.now() - fs.statSync(errorFile).mtimeMs < 300000) return false;
  return ['criteria-output.json', 'test-output.json', 'review-output.json', 'guide-impact-output.json', 'guide-update-output.json']
    .some(name => fs.existsSync(path.join(candidate, name)));
});
if (!run) {
  // Usage is optional display data: publish only while idle, at most every 15
  // minutes, through its own clean worktree. Never stage the user's checkout.
  try { publishUsageSnapshot(); } catch { log('usage_site_publication_unavailable'); }
  log('idle'); process.exit(0);
}
activeRun = run;

// Fetch does not update Desktop files. Read and generate everything in a fresh
// remote checkout; never restore or delete the user's working files on cleanup.
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'test2-publisher-source-'));
const processingRepo = path.join(scratch, 'checkout');
runGit(['worktree', 'add', '--detach', processingRepo, 'origin/main']);
repo = processingRepo;
process.on('exit', () => {
  try { runGitAt(sourceRepo, ['worktree', 'remove', '--force', processingRepo]); } catch {}
  try { fs.rmSync(scratch, { recursive: true, force: true }); } catch {}
});

const directFile = fs.statSync(run).isFile();
const files = directFile
  ? [path.basename(run)]
  : ['criteria-output.json', 'test-output.json', 'review-output.json', 'guide-impact-output.json', 'guide-update-output.json']
      .filter(name => fs.existsSync(path.join(run, name)));
if (files.length !== 1) fail(`Expected exactly one output file in ${run}; found ${files.join(', ') || 'none'}`);
const output = readJson(directFile ? run : path.join(run, files[0]));
const outputType = files[0].endsWith('criteria-output.json') || output.criteriaMarkdown ? 'criteria-output.json'
  : files[0].endsWith('test-output.json') || output.results ? 'test-output.json'
  : files[0].endsWith('guide-impact-output.json') || output.decision ? 'guide-impact-output.json'
  : files[0].endsWith('guide-update-output.json') || output.changeType ? 'guide-update-output.json'
  : 'review-output.json';
const key = ticketKey(output.ticket);
log('processing', { ticket: key, handoffId: output.handoffId, outputType });
if (output.noOp === true) {
  // A no-op is never publishable work.  Removing it prevents a stale worker
  // from repeatedly masking a later real output in the same handoff folder.
  log('worker_no_op', { ticket: key, handoffId: output.handoffId });
  cleanupRun(run, directFile);
  process.exit(0);
}
const expectedAction = outputType === 'criteria-output.json'
  ? 'criteria_conversion'
  : outputType === 'test-output.json'
    ? 'test_ticket'
    : outputType === 'guide-impact-output.json'
      ? 'guide_impact_assessment'
      : outputType === 'guide-update-output.json'
        ? 'guide_update_authoring'
    : 'evidence_review';
if (typeof output.handoffVersion !== 'string' || !output.handoffVersion) fail('handoffVersion is missing');
const liveQueue = readJson(path.join(repo, 'status', 'handoffs.json'));
const liveHandoff = (liveQueue.handoffs || []).find((handoff) => handoff.handoffId === output.handoffId);
if (!liveHandoff
  || liveHandoff.ticket !== key
  || liveHandoff.action !== expectedAction
  || liveHandoff.handoffVersion !== output.handoffVersion) {
  const archivePath = archiveStaleRun(run, output.handoffId);
  console.log(JSON.stringify({ ticket: key, handoffId: output.handoffId, staleArchived: true, archivePath }));
  process.exit(0);
}
const ticketDir = path.join(repo, 'tickets', key);
const selectedCycle = readCycle(ticketDir).cycleId;
if ((liveHandoff.cycleId || firstCycle) !== selectedCycle) fail('Live handoff differs from the current testing cycle');
if (!publicationStillCurrent(repo, output, selectedCycle, expectedAction)) fail('Testing scope changed; wait for the refreshed handoff before publishing');
output.cycleId = selectedCycle;
const cycleEvidenceDir = path.join(evidenceRoot, evidenceBase(key, selectedCycle));
const cycleEvidencePrefix = selectedCycle === firstCycle ? '' : `cycles/${selectedCycle}/`;
const statusFile = path.join(ticketDir, 'status.json');
if (!fs.existsSync(statusFile)) fail(`Missing status file for ${key}`);
const status = readJson(statusFile);
if (output.handoffId && !String(output.handoffId).startsWith(`handoff-${key}-`)) fail('Handoff does not match ticket');

const changed = [];
let privateGuide;
const testingContext = readTestingContext(repo, key);
if (testingContext && (outputType === 'test-output.json' || outputType === 'review-output.json')) {
  requireTestedModule(testingContext, output, outputType === 'review-output.json'
    ? readJson(path.join(ticketDir, 'results.json')) : null);
}
if (outputType === 'criteria-output.json') {
  if (!['Ready for Testing', 'Blocked'].includes(output.qaStatus)) fail('Criteria qaStatus must be Ready for Testing or Blocked');
  if (output.qaStatus === 'Blocked') {
    if (typeof output.reason !== 'string' || !output.reason.trim()) fail('Blocked criteria require a reason for manual review');
    status.qaStatus = 'Blocked';
    status.criteriaVerified = false;
    status.blockedStage = 'criteria';
    status.criteriaBlockReason = output.reason.trim();
    status.criteriaBlockedForJiraUpdated = JSON.parse(fs.readFileSync(path.join(ticketDir, 'ticket.json'), 'utf8')).fields?.updated || null;
    status.nextAction = 'Manual criteria review required: clarify Jira ticket, then update it';
    writeJson(statusFile, status);
    changed.push(`tickets/${key}/status.json`);
  } else {
    if (typeof output.criteriaMarkdown !== 'string' || !output.criteriaMarkdown.trim()) fail('criteriaMarkdown is missing');
    let criteriaMarkdown = output.criteriaMarkdown.trim();
    criteriaMarkdown = criteriaMarkdown.replace(/\\n/g, '\n');
    // Convert an unambiguous numbered list into the required unchecked
    // checklist format. Prose that is not a list remains rejected below.
    criteriaMarkdown = criteriaMarkdown.replace(/^\s*\d+[.)]\s+/gm, '- [ ] ');
    if (!/Generated from Jira acceptance criteria|Generated from Jira description|Source: Jira description|Converted from the complete Jira ticket source|Generated from the Jira ticket source/i.test(criteriaMarkdown)) {
      criteriaMarkdown = '<!-- Converted from the complete Jira ticket source; each item has a testable starting state, action, and observable result. -->\n\n' + criteriaMarkdown;
    }
    criteriaMarkdown = criteriaMarkdown.replace(/^-\s+(?!\[)/gm, '- [ ] ');
    if (!criteriaMarkdown.split(/\r?\n/).some((line) => line.startsWith('- [ ] '))) fail('criteriaMarkdown has no valid unchecked checklist bullets');
    const qualityErrors = criteriaQualityErrors(criteriaMarkdown);
    if (qualityErrors.length) fail(`criteriaMarkdown is not browser-testable: ${qualityErrors.join('; ')}`);
    ensurePath(path.join(ticketDir, 'criteria.md'));
    fs.writeFileSync(path.join(ticketDir, 'criteria.md'), contextualCriteria(criteriaMarkdown + '\n', testingContext), 'utf8');
    status.qaStatus = 'Ready for Testing';
    status.criteriaVerified = true;
    status.blockedStage = null;
    delete status.criteriaBlockReason;
    delete status.criteriaBlockedForJiraUpdated;
    writeJson(statusFile, status);
    changed.push(`tickets/${key}/criteria.md`, `tickets/${key}/status.json`);
  }
} else if (outputType === 'test-output.json') {
  if (!output.results || typeof output.results !== 'object') fail('results is missing');
  if (typeof output.conciseReport !== 'string') fail('conciseReport is missing');
  const criteria = requiredCriteria(ticketDir);
  output.results = validateCriterionCoverage(output.results, criteria, 'Tester results');
  validateEvidenceCoverage(output.results, { required: liveHandoff.evidenceCoverageVersion === 1 });
  if (testingContext) output.results = output.results.map(item => ({ ...item, testedModule: output.testedModule }));
  validateTesterStatus(output.results, output.qaStatus);
  verifyCaptures(stagingRoot, output.handoffId, output.results);
  output.results = output.results.map((item, index) => {
    if (item.outcome === 'Passed') return item;
    item = normalizeBrowserToolBlock(item);
    const retryClass = item.retryClass || (item.outcome === 'Failed' ? 'product' : 'manual');
    if (!['transient', 'prerequisite', 'criteria', 'product', 'manual'].includes(retryClass)
        || (item.outcome === 'Failed' && retryClass !== 'product')
        || (item.outcome !== 'Failed' && retryClass === 'product')) {
      fail(`Tester result ${index + 1} has an invalid retryClass for ${item.outcome}`);
    }
    // Older in-flight workers have no retryClass. Treat those blocks as
    // non-retryable, but do not reject otherwise valid evidence publication.
    return { ...item, retryClass };
  });
  const attempt = nextEvidenceAttempt(key, status, output.handoffId);
  const attemptName = `attempt-${String(attempt).padStart(3, '0')}`;
  const attemptEvidenceDir = path.join(cycleEvidenceDir, 'screenshots', attemptName);
  // Validate each referenced file before publishing status or assigning paths.
  if (!Array.isArray(output.results)) fail('results must be an array');
  const evidenceOwners = new Map();
  for (const [index, item] of output.results.entries()) {
    const outcome = String(item?.outcome || item?.status || '');
    const evidence = Array.isArray(item?.evidence) ? item.evidence : [];
    if (outcome !== 'Blocked' && evidence.length < 2) {
      fail(`${outcome || 'Unspecified'} criterion ${index + 1} needs its own initial and final PNG evidence`);
    }
    const criterionPrefix = `criterion-${index + 1}-`;
    for (const file of evidence) {
      const name = path.win32.basename(String(file));
      if (!name.toLowerCase().startsWith(criterionPrefix)) {
        fail(`Criterion ${index + 1} evidence must use its own ${criterionPrefix} filename: ${name}`);
      }
      if (evidenceOwners.has(name)) {
        fail(`PNG evidence is reused by criteria ${evidenceOwners.get(name) + 1} and ${index + 1}: ${name}`);
      }
      evidenceOwners.set(name, index);
      const source = path.join(run, 'screenshots', name);
      if (!/\.png$/i.test(name) || !nonEmpty(source)) fail(`Missing staged PNG: ${source}`);
      const header = fs.readFileSync(source).subarray(0, 8);
      if (!header.equals(Buffer.from([137,80,78,71,13,10,26,10]))) fail(`Invalid PNG: ${source}`);
    }
  }
  copyFolder(path.join(run, 'screenshots'), attemptEvidenceDir);
  const results = Array.isArray(output.results) ? output.results.map(item => ({
      ...item,
      evidence: Array.isArray(item.evidence)
        ? item.evidence.map(file => `${cycleEvidencePrefix}screenshots/${attemptName}/${path.win32.basename(String(file))}`)
        : item.evidence,
      ...(item.coverageChecks ? { coverageChecks: item.coverageChecks.map(check => ({ ...check,
        evidence: check.evidence.map(file => `${cycleEvidencePrefix}screenshots/${attemptName}/${path.win32.basename(String(file))}`)
      })) } : {})
    })) : output.results;
  const supportedResults = copySupportingEvidence(results, run,
    path.join(cycleEvidenceDir, 'supporting', attemptName), `${cycleEvidencePrefix}supporting/${attemptName}/`);
  results.splice(0, results.length, ...supportedResults);
  writeJson(path.join(ticketDir, 'results.json'), results);
  fs.writeFileSync(path.join(ticketDir, 'report.md'), `${output.conciseReport.trim()}\n`, 'utf8');
  ensurePath(path.join(ticketDir, 'history', 'placeholder'));
  const historyFile = path.join(ticketDir, 'history', `attempt-${String(attempt).padStart(3, '0')}-test.json`);
  writeJson(historyFile, { ...output, results, historyAttempt: attempt, recordedAt: new Date().toISOString() });
  status.qaStatus = output.qaStatus || 'Awaiting Evidence Review';
  if (output.qaStatus === 'Blocked') {
    status.blockedStage = 'testing';
  } else {
    status.blockedStage = null;
  }
  writeJson(statusFile, status);
  for (const item of results) for (const file of item.evidence || []) {
    if (!nonEmpty(path.join(evidenceRoot, key, file))) fail(`Evidence copy failed: ${file}`);
  }
  changed.push(`tickets/${key}/results.json`, `tickets/${key}/report.md`, `tickets/${key}/history/${path.basename(historyFile)}`, `tickets/${key}/status.json`);
} else if (outputType === 'guide-impact-output.json') {
  const policy = readJson(path.join(repo, 'config', 'user-guide-impact-policy.json'));
  if (policy.enabled !== true || policy.onlyForPassedEvidenceReviews !== true) fail('User-guide impact assessment is disabled by policy');
  if (!['not_needed', 'update_required'].includes(output.decision)) fail('guide impact decision is invalid');
  if (typeof output.reason !== 'string' || !output.reason.trim()) fail('guide impact reason is missing');
  if (output.decision === 'update_required' && (typeof output.affectedSection !== 'string' || !output.affectedSection.trim())) fail('update_required needs affectedSection');
  if (output.decision === 'not_needed' && String(output.affectedSection || '').trim()) fail('not_needed must not name an affectedSection');
  const review = readJson(path.join(ticketDir, 'review.json'));
  if (String(review.overallOutcome || review.qaStatus || '').trim().toLowerCase() !== 'passed') fail('Guide impact can only be published after a passed evidence review');
  if (!nonEmpty(path.join(ticketDir, 'report.pdf'))) fail('Guide impact requires the passed evidence report');
  const privateImpact = readJson(path.join(repo, 'config', 'user-guide-plan.json'))?.publicationMode === 'private';
  const guideImpact = privateImpact
    ? { schema: 'v4-user-guide-impact.v1', ticket: key, cycleId: selectedCycle, handoffId: output.handoffId,
        handoffVersion: output.handoffVersion, decision: output.decision,
        affectedSection: output.decision === 'update_required' ? 'Private guide' : '',
        reason: 'Private guide impact assessed', assessedAt: new Date().toISOString() }
    : { schema: 'v4-user-guide-impact.v1', ...output, assessedAt: new Date().toISOString() };
  writeJson(path.join(ticketDir, 'guide-impact.json'), guideImpact);
  status.guideImpact = guideImpact;
  writeJson(statusFile, status);
  changed.push(`tickets/${key}/guide-impact.json`, `tickets/${key}/status.json`);
} else if (outputType === 'guide-update-output.json') {
  const policy = readJson(path.join(repo, 'config', 'user-guide-update-policy.json'));
  const guidePlan = readJson(path.join(repo, 'config', 'user-guide-plan.json'));
  const privateMode = guidePlan.publicationMode === 'private';
  if (policy.enabled !== true || policy.onlyForPassedEvidenceReviews !== true || policy.requireVerifiedTicketEvidence !== true) fail('User-guide update authoring is disabled by policy');
  if (typeof output.title !== 'string' || !output.title.trim()) fail('guide update title is missing');
  if (typeof output.affectedSection !== 'string' || !output.affectedSection.trim()) fail('guide update affectedSection is missing');
  if (!Array.isArray(policy.allowChangeTypes) || !policy.allowChangeTypes.includes(output.changeType)) fail('guide update changeType is invalid');
  if (privateMode) {
    if (typeof output.sectionId !== 'string' || !/^[a-z0-9][a-z0-9.-]+$/.test(output.sectionId)
        || typeof output.sectionSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(output.sectionSha256)
        || output.supersedesTicket != null) fail('Private guide update requires an exact sectionId and sectionSha256');
  } else if (output.changeType === 'amend') {
    if (typeof output.supersedesTicket !== 'string' || !/^TEST2-\d+$/.test(output.supersedesTicket) || (output.supersedesTicket === key && selectedCycle === firstCycle)) fail('guide amendment needs a distinct supersedesTicket or a later testing cycle');
    const oldKey = output.supersedesTicket;
    const oldRecord = latestGuideRecord(repo, oldKey);
    if (!oldRecord) fail(`guide amendment target ${oldKey} has no published update`);
    const markerCount = guideMarkerCounts(path.join(repo, guidePlan.publishedGuide)).get(oldKey) || 0;
    if (markerCount !== 1) fail(`guide amendment target ${oldKey} is not present exactly once in the living guide (found ${markerCount}); select a current indexed section`);
  } else if (output.supersedesTicket != null) fail('new guide section must not supersede another ticket');
  if (!Array.isArray(output.steps) || output.steps.length === 0 || output.steps.some(step => typeof step !== 'string' || !step.trim())) fail('guide update steps are missing');
  const instructionIssues = [...guideInstructionIssues(output.steps), ...guideNoteIssues(output.notes)];
  if (instructionIssues.length) fail(instructionIssues.join('; '));
  if (!Array.isArray(output.screenshots) || output.screenshots.length === 0 || output.screenshots.some(file => typeof file !== 'string' || !/^(?:cycles[\\/]cycle-\d{3,}[\\/])?screenshots[\\/].+\.png$/i.test(file) || file.includes('..'))) fail('guide update screenshots must be safe PNG evidence paths');
  if (new Set(output.screenshots).size !== output.screenshots.length) fail('guide update screenshots must be distinct');
  if (!hasCompleteScreenshotCaptions(output)) fail('guide update screenshotCaptions must describe every screenshot in order');
  const editorialIssues = guideEditorialIssues([output.title, ...output.steps, ...(output.notes || []), ...output.screenshotCaptions]);
  if (editorialIssues.length) fail(editorialIssues.join('; '));
  if (typeof output.reason !== 'string' || !output.reason.trim()) fail('guide update reason is missing');
  const impact = readJson(path.join(ticketDir, 'guide-impact.json'));
  const review = readJson(path.join(ticketDir, 'review.json'));
  const results = readJson(path.join(ticketDir, 'results.json'));
  const verifiedEvidence = new Set((Array.isArray(results) ? results : []).flatMap(item => Array.isArray(item?.evidence) ? item.evidence : []));
  if (impact?.decision !== 'update_required' || String(review?.overallOutcome || '').toLowerCase() !== 'passed' || !nonEmpty(path.join(ticketDir, 'report.pdf'))) fail('Guide update requires a passed reviewed update_required ticket');
  if (output.screenshots.some(file => !verifiedEvidence.has(file))) fail('guide update screenshots must come from the ticket’s verified results');
  if (privateMode) privateGuide = preparePrivateGuide({ ...output, schema: 'v4-user-guide-update.v1' });
  const guideUpdate = privateMode
    ? { schema: 'v4-user-guide-update.v1', ticket: key, cycleId: selectedCycle, handoffId: output.handoffId,
        handoffVersion: output.handoffVersion, title: 'Private guide updated', private: true }
    : { schema: 'v4-user-guide-update.v1', ...output, authoredAt: new Date().toISOString() };
  writeJson(path.join(ticketDir, 'guide-update.json'), guideUpdate);
  status.guideUpdate = guideUpdate;
  writeJson(statusFile, status);
  changed.push(`tickets/${key}/guide-update.json`, `tickets/${key}/status.json`);
  if (!privateMode && buildVerifiedUserGuide(key, run)) changed.push('assets/user-guide/V4 User Guide.docx');
} else {
  if (!Array.isArray(output.criterionOutcomes) || output.criterionOutcomes.length === 0) fail('criterionOutcomes is missing');
  if (output.criterionOutcomes.some((item) => !item || !['string', 'number'].includes(typeof item.criterion) || typeof item.outcome !== 'string' || typeof item.reason !== 'string')) {
    fail('criterionOutcomes has an invalid item');
  }
  const criteria = requiredCriteria(ticketDir);
  output.criterionOutcomes = validateCriterionCoverage(output.criterionOutcomes, criteria, 'Evidence review');
  validateReviewSummary(output.criterionOutcomes, output.overallOutcome, output.qaStatus);
  if (!fs.existsSync(path.join(ticketDir, 'results.json'))) fail('Cannot publish evidence review before tester results.json is present');
  const review = { ...output };
  let generatedDocx = path.join(run, 'report.docx');
  let generatedPdf = path.join(run, 'report.pdf');
  const results = readJson(path.join(ticketDir, 'results.json'));
  // Reviews compare criterion-owned proof; guide payloads contain instructions,
  // not criterionOutcomes. Normalise legacy numeric source IDs here only.
  const coverageResults = validateCriterionCoverage(results, criteria, 'Review source results');
  validateEvidenceCoverage(output.criterionOutcomes, { required: liveHandoff.evidenceCoverageVersion === 1, results: coverageResults });
  const reviewedAttempt = Number(liveHandoff.attempt || output.handoffVersion.match(/:(\d+)$/)?.[1]);
  if (!Number.isInteger(reviewedAttempt) || reviewedAttempt < 1) fail('Evidence review has no valid selected attempt');
  const expectedAttemptName = `attempt-${String(reviewedAttempt).padStart(3, '0')}`;
  const expectedEvidenceFolder = path.resolve(cycleEvidenceDir, 'screenshots', expectedAttemptName);
  if (path.resolve(String(output.evidenceFolder || '')) !== expectedEvidenceFolder) {
    fail(`Evidence review must identify the selected ${expectedAttemptName} folder`);
  }
  const evidenceAttempts = new Set((Array.isArray(results) ? results : [])
    .flatMap(item => Array.isArray(item?.evidence) ? item.evidence : [])
    .map(file => String(file).match(/screenshots[\\/](attempt-\d+)[\\/]/i)?.[1])
    .filter(Boolean));
  if (evidenceAttempts.size && (evidenceAttempts.size !== 1 || !evidenceAttempts.has(expectedAttemptName))) {
    fail('Evidence review results mix attempts or differ from the selected attempt');
  }
  const evidencePath = (Array.isArray(results) ? results : [])
    .flatMap(item => Array.isArray(item?.evidence) ? item.evidence : [])
    .map(file => String(file))
    .find(file => /screenshots[\\/]attempt-[0-9]+[\\/]/i.test(file));
  const attemptMatch = evidencePath?.match(/screenshots[\\/]((?:attempt)-[0-9]+)/i);
  const screenshots = attemptMatch
    ? path.join(cycleEvidenceDir, 'screenshots', attemptMatch[1])
    : String(output.evidenceFolder || '').match(/[\\/]attempt-[0-9]+(?:[\\/]|$)/i)
      ? String(output.evidenceFolder)
      : '';
  if (!screenshots || (!pngEvidence(screenshots) && !isNoEvidenceBlock(review, results))) fail('The selected evidence folder contains no non-empty PNG files');
  writeJson(path.join(run, 'review-output.json'), review);
  const built = buildVerifiedReport(key, run, screenshots);
  generatedDocx = built.docx;
  generatedPdf = built.pdf;
  if (!nonEmpty(generatedPdf)) fail('Evidence review report PDF is missing after generation');
  writeJson(path.join(ticketDir, 'review.json'), review);
  const ticketSummary = readJson(path.join(ticketDir, 'ticket.json'))?.fields?.summary || '';
  const reportMarkdown = formatReviewReport(key, ticketSummary, review, attemptMatch?.[1] || path.basename(screenshots));
  fs.writeFileSync(path.join(ticketDir, 'report.md'), reportMarkdown, 'utf8');
  status.qaStatus = review.qaStatus || 'Evidence Reviewed';
  writeJson(statusFile, status);
  if (!directFile) {
    copyFolder(generatedDocx, path.join(cycleEvidenceDir, 'reports', `${key}.docx`));
    copyFolder(generatedPdf, path.join(cycleEvidenceDir, 'reports', `${key}.pdf`));
    if (!nonEmpty(generatedDocx)) fail('Editable evidence report DOCX is missing after generation');
    const editableDocx = path.join(run, `report-editable-${process.pid}.docx`);
    const reportingPython = process.env.TEST2_PYTHON || path.join(os.homedir(), '.cache', 'codex-runtimes', 'codex-primary-runtime', 'dependencies', 'python', 'python.exe');
    const editableAudit = execFileSync(reportingPython, [path.join(repo, 'scripts', 'prepare-editable-report.py'),
      '--input', generatedDocx, '--output', editableDocx],
    { windowsHide: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 300000 });
    const editable = JSON.parse(editableAudit);
    log('editable_report_prepared', { ticket: key, ...editable });
    const editablePath = path.join(repo, 'tickets', key, 'report.docx');
    if (editable.available !== false) {
      copyFolder(editableDocx, editablePath);
      changed.push(`tickets/${key}/report.docx`);
    } else {
      // An optional Word download must not block a complete verified PDF, or
      // leave the previous review's Word file beside the new report.
      if (fs.existsSync(editablePath)) {
        fs.rmSync(editablePath);
        changed.push(`tickets/${key}/report.docx`);
      }
      fs.writeFileSync(path.join(ticketDir, 'report.md'), formatReviewReport(key, ticketSummary, review,
        attemptMatch?.[1] || path.basename(screenshots), false), 'utf8');
    }
    if (nonEmpty(generatedPdf)) {
      copyFolder(generatedPdf, path.join(repo, 'tickets', key, 'report.pdf'));
      changed.push(`tickets/${key}/report.pdf`);
    }
  }
  changed.push(`tickets/${key}/review.json`, `tickets/${key}/report.md`, `tickets/${key}/status.json`);
}

function publishFromCleanWorktree() {
  // os.tmpdir() keeps temporary publisher worktrees valid on Windows and in
  // the Linux GitHub Actions regression runner.
  const base = path.join(os.tmpdir(), `test2-publish-${process.pid}`);
  fs.mkdirSync(base, { recursive: true });
  let worktree = '';
  try {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      fetchLatest();
      const remoteSha = fetchedPublicationSha(runGit);
      worktree = path.join(base, `worktree-${attempt}`);
      runGit(['worktree', 'add', '--detach', worktree, remoteSha]);
      // Revalidate after rendering and before every push retry: an importer
      // may have started a new cycle while a slow report was being built.
      if (!publicationStillCurrent(worktree, output, selectedCycle, expectedAction)) {
        return { staleArchived: true, archivePath: archiveStaleRun(run, output.handoffId) };
      }
      if (privateGuide) {
        const allowed = new Set([`tickets/${key}/guide-update.json`, `tickets/${key}/status.json`]);
        if (changed.length !== allowed.size || changed.some(relative => !allowed.has(relative))) {
          fail('Private guide publication can only stage ticket receipt files');
        }
      }
      if (changed.includes('assets/user-guide/V4 User Guide.docx')) {
        const guideRef = 'HEAD:assets/user-guide/V4 User Guide.docx';
        if (runGitAt(worktree, ['rev-parse', guideRef]) !== runGitAt(repo, ['rev-parse', guideRef])) {
          fail('Living user guide changed during publication; retry the staged guide update against the latest guide');
        }
      }
      const cleanIndex = path.join(base, `index-${attempt}`);
      runGitAt(worktree, ['read-tree', 'HEAD'], cleanIndex);
      for (const relative of changed) {
        const source = path.join(repo, relative);
        const target = path.join(worktree, relative);
        ensurePath(target);
        if (relative === `tickets/${key}/report.docx` && !fs.existsSync(source)) {
          fs.rmSync(target, { force: true });
        } else fs.copyFileSync(source, target);
      }
      runGitAt(worktree, ['add', '--', ...changed], cleanIndex);
      if (!runGitAt(worktree, ['diff', '--cached', '--name-only'], cleanIndex)) {
        if (!remoteSha) fail('GitHub remote read-back returned no main ref');
        try { runGit(['worktree', 'remove', '--force', worktree]); } catch {}
        worktree = '';
        return { noOp: true };
      }
      runGitAt(worktree, ['commit', '-m', `Publish TEST2 ${key} agent output`], cleanIndex);
      if (privateGuide?.applied && !privateGuide.installed) {
        if (fileSha256(privateGuide.live) !== privateGuide.sourceHash) fail('Private guide changed during verification; retry against its latest version');
        const backup = path.join(path.dirname(privateGuide.live), 'Previous private guide.docx');
        fs.copyFileSync(privateGuide.live, backup);
        fs.renameSync(privateGuide.candidate, privateGuide.live);
        privateGuide.installed = true;
      }
      try {
        runGitAt(worktree, reportPushArgs(), cleanIndex);
        const publishedCommit = runGitAt(worktree, ['rev-parse', 'HEAD'], cleanIndex);
        fetchLatest();
        // Confirm our exact commit is remote, even if a bundler commit followed it.
        runGit(['merge-base', '--is-ancestor', publishedCommit, 'origin/main']);
        return { noOp: false };
      } catch (error) {
        if (attempt === 3) throw error;
      } finally {
        try { runGit(['worktree', 'remove', '--force', worktree]); } catch {}
        worktree = '';
      }
    }
    fail('Publisher exhausted clean-worktree push retries');
  } finally {
    if (worktree) { try { runGit(['worktree', 'remove', '--force', worktree]); } catch {} }
    try { fs.rmSync(base, { recursive: true, force: true }); } catch {}
  }
}

const publication = publishFromCleanWorktree();
if (publication.staleArchived) {
  console.log(JSON.stringify({ ticket: key, handoffId: output.handoffId, ...publication }));
  process.exit(0);
}
log('published', { ticket: key, handoffId: output.handoffId, ...publication });
if (privateGuide) {
  const pending = path.join(path.dirname(privateGuide.live), 'sharepoint-pending.json');
  const temporary = `${pending}.${process.pid}.tmp`;
  try {
    writeJson(temporary, { ticket: key, cycleId: selectedCycle, handoffId: output.handoffId,
      handoffVersion: output.handoffVersion, sourceSha256: fileSha256(privateGuide.live) });
    fs.renameSync(temporary, pending);
    log('sharepoint_guide_pending', { ticket: key, handoffId: output.handoffId });
  } catch (error) {
    log('sharepoint_guide_pending_failed', { ticket: key, error: error.message });
  }
}
const cleaned = cleanupRun(run, directFile);
fs.rmSync(publisherIndex, { force: true });
console.log(JSON.stringify({ ticket: key, changedFiles: publication.noOp ? [] : changed, published: true, noOp: publication.noOp, cleaned, cleanupPath: run }));







