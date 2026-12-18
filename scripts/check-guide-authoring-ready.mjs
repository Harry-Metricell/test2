import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { firstCycle } from './testing-cycle.mjs';

// This is a Desktop readiness check. GitHub remains the queue authority.
export function guideAuthoringReady(queue, handoffId, handoffVersion) {
  const matches = /^handoff-(TEST2-\d+)(?:-(cycle-\d+))?-guide-update$/.exec(handoffId);
  if (!matches) throw new Error('Expected the exact live guide authoring ID and version');
  const [, ticket, scopedCycle] = matches;
  const versionPrefix = scopedCycle ? `${ticket}:${scopedCycle}:` : `${ticket}:`;
  if (!handoffVersion.startsWith(`${versionPrefix}guide_update_authoring:`)) {
    throw new Error('Expected the exact live guide authoring ID and version');
  }
  if (queue?.schema !== 'v4-qa-handoffs.v1' || !Array.isArray(queue.handoffs)) {
    throw new Error('Desktop queue is unreadable or invalid');
  }
  const cycleId = scopedCycle || firstCycle;
  const sameId = queue.handoffs.filter(handoff => handoff?.handoffId === handoffId);
  return sameId.length === 1 && sameId.every(handoff =>
    handoff.handoffVersion === handoffVersion && handoff.ticket === ticket &&
    handoff.cycleId === cycleId && handoff.action === 'guide_update_authoring');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [handoffId = '', handoffVersion = ''] = process.argv.slice(2);
  try {
    const queue = JSON.parse(readFileSync('status/handoffs.json', 'utf8').replace(/^\uFEFF/, ''));
    const ready = guideAuthoringReady(queue, handoffId, handoffVersion);
    console.log(JSON.stringify({ ready, reason: ready ? 'exact_desktop_handoff' : 'desktop_queue_behind_or_changed' }));
    if (!ready) process.exitCode = 2;
  } catch (error) {
    console.error(JSON.stringify({ ready: false, reason: 'desktop_queue_check_failed', detail: error.message }));
    process.exitCode = 1;
  }
}
