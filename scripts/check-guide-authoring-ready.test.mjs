import assert from 'node:assert/strict';
import test from 'node:test';
import { guideAuthoringReady } from './check-guide-authoring-ready.mjs';

const current = {
  ticket: 'TEST2-93', cycleId: 'cycle-003', action: 'guide_update_authoring',
  handoffId: 'handoff-TEST2-93-cycle-003-guide-update',
  handoffVersion: 'TEST2-93:cycle-003:guide_update_authoring:2',
};
const ready = (...handoffs) => guideAuthoringReady(
  { schema: 'v4-qa-handoffs.v1', handoffs }, current.handoffId, current.handoffVersion);

test('only the exact live authoring handoff permits dispatch', () => {
  assert.equal(ready(current), true);
  assert.equal(ready({ ...current, action: 'guide_impact_assessment' }), false);
  assert.equal(ready({ ...current, handoffVersion: current.handoffVersion.replace(/2$/, '1') }), false);
  assert.equal(ready({ ...current, cycleId: 'cycle-002' }), false);
  assert.equal(ready(current, current), false);
  assert.equal(ready(), false);
});

test('an unreadable queue is an error, not a cleared handoff', () => {
  assert.throws(() => guideAuthoringReady({}, current.handoffId, current.handoffVersion), /invalid/);
});
