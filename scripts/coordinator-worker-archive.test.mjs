import assert from 'node:assert/strict';
import test from 'node:test';
import { dueWorkers, recordPublishedWorkers } from './coordinator-worker-archive.mjs';

const birth = '2026-12-16T13:00:00.000Z';
const elapsed = 7 * 24 * 60 * 60 * 1000;
const commit = '1'.repeat(40);
const older = { childTaskId: '00000000-0000-0000-0000-000000000001', childHostId: 'local' };
const current = {
  childTaskId: '00000000-0000-0000-0000-000000000002', childHostId: 'local',
  ticket: 'TEST2-94', handoffId: 'handoff-TEST2-94-test-attempt-001', stage: 'test_ticket',
  supersededWorkers: [older],
};

test('publication starts one seven-day retention window for the worker and its replacement', () => {
  const state = recordPublishedWorkers({ active: [] }, current, commit, birth);
  const dueAt = Date.parse(birth) + elapsed;
  assert.deepEqual(dueWorkers(state, dueAt - 1), []);
  assert.deepEqual(dueWorkers(state, dueAt).map(record => record.childTaskId),
    [current.childTaskId, older.childTaskId]);
  assert.deepEqual(recordPublishedWorkers(state, current, commit, new Date(dueAt).toISOString()), state);
});

test('live ticket activity and unverifiable identities preserve worker chats', () => {
  const state = recordPublishedWorkers({ active: [{ ticket: current.ticket }] }, current, commit, birth);
  const dueAt = Date.parse(birth) + elapsed;
  assert.deepEqual(dueWorkers(state, dueAt), []);
  assert.deepEqual(dueWorkers({ active: [], archiveCandidates: [{ ...current, publishedAt: birth }] }, dueAt), []);
  assert.deepEqual(recordPublishedWorkers({ active: [] }, { ...current, stage: 'coordinator' }, commit, birth).archiveCandidates, []);
  assert.throws(() => recordPublishedWorkers({ active: [] }, current, 'unknown', birth));
});
