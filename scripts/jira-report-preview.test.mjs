import assert from 'node:assert/strict';
import test from 'node:test';
import { previewJiraReport } from './jira-report-preview.mjs';

const key = 'TEST2-42';
const cycleId = 'cycle-002';
const root = `tickets/${key}`;
const url = 'https://reports.example.test/qa/42';

function fixture() {
  const status = { key, cycleId, jiraStatus: 'Ready for Testing', qaOutcome: 'Passed', qaStatus: 'Evidence Reviewed', testAttempts: 2, reportAvailable: true };
  const review = { ticket: key, cycleId, handoffVersion: `${key}:${cycleId}:evidence_review:2:evidence-abc`, qaStatus: 'Evidence Reviewed', overallOutcome: 'Passed', evidenceFolder: 'C:/private/customer-data' };
  const cycle = { schema: 'v4-qa-cycle.v1', cycleId, reworkPending: false };
  const handoffs = [];
  const files = {
    'status/tickets.json': { schema: 'v4-qa-status.v1', tickets: [status] },
    'status/handoffs.json': { schema: 'v4-qa-handoffs.v1', handoffs },
    [`${root}/ticket.json`]: { id: '9042', key, fields: { status: { name: status.jiraStatus } } },
    [`${root}/qa-cycle.json`]: cycle,
    [`${root}/review.json`]: review,
  };
  const objects = { [`${root}/review.json`]: 'review-blob', [`${root}/report.pdf`]: 'pdf-blob' };
  const read = { json: (file) => files[file], nonEmptyBlob: (file) => Boolean(objects[file]), objectId: (file) => objects[file] };
  return { status, review, cycle, handoffs, files, objects, read, preview: (revision = 'bundled-sha') => previewJiraReport(key, url, revision, read) };
}

test('previews a stable TEST2 remote link without including private evidence metadata', () => {
  const f = fixture();
  const first = f.preview();
  assert.equal(first.mode, 'preview-only');
  assert.equal(first.eligible, true);
  assert.equal(first.requestPreview.path, '/rest/api/3/issue/9042/remotelink');
  assert.deepEqual(first.requestPreview.body.object, { url, title: 'QA report: Passed', summary: 'TEST2-42 · cycle-002 · attempt 2' });
  assert.doesNotMatch(JSON.stringify(first), /customer-data/);
  assert.equal(first.publicationKey, f.preview('unrelated-commit').publicationKey);
  f.objects[`${root}/report.pdf`] = 'corrected-pdf';
  assert.notEqual(first.publicationKey, f.preview().publicationKey);
  assert.equal(first.requestPreview.body.globalId, f.preview().requestPreview.body.globalId);
});

test('blocks stale reviews, in-flight retries, missing files and stale importer state', () => {
  for (const change of [
    (f) => { f.review.cycleId = 'cycle-001'; },
    (f) => { f.status.testAttempts = 3; },
    (f) => { f.cycle.reworkPending = true; },
    (f) => { f.handoffs.push({ ticket: key, action: 'test_ticket' }); },
    (f) => { f.status.qaOutcome = 'Failed'; },
    (f) => { f.files[`${root}/ticket.json`].fields.status.name = 'To Do'; },
    (f) => { delete f.objects[`${root}/report.pdf`]; },
  ]) {
    const f = fixture();
    change(f);
    const result = f.preview();
    assert.equal(result.eligible, false);
    assert.equal(result.requestPreview, undefined);
  }
});

test('previews a reviewed blocker and never targets source Jira or a credential-bearing link', () => {
  const f = fixture();
  f.review.qaStatus = f.status.qaStatus = 'Blocked';
  f.review.overallOutcome = f.status.qaOutcome = 'Blocked';
  assert.equal(f.preview().requestPreview.body.object.title, 'QA report: Blocked');
  assert.throws(() => previewJiraReport('VM2ST-110', url, 'sha', f.read), /only accepts a TEST2 issue/);
  assert.throws(() => previewJiraReport(key, `${url}?secret=1`, 'sha', f.read), /clean HTTPS/);
});
