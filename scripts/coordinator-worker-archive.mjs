import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const retentionMs = 7 * 24 * 60 * 60 * 1000;
const workerStages = new Set(['criteria_conversion', 'test_ticket', 'evidence_review',
  'guide_impact_assessment', 'guide_update_authoring']);

function valid(record) {
  return /^TEST2-\d+$/.test(record?.ticket ?? '')
    && /^handoff-TEST2-\d+(?:-[a-z0-9]+)+$/.test(record.handoffId ?? '')
    && record.handoffId.startsWith(`handoff-${record.ticket}-`)
    && workerStages.has(record.stage)
    && /^[a-z0-9][a-z0-9._:-]{0,127}$/i.test(record.childHostId ?? '')
    && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(record.childTaskId ?? '')
    && Number.isFinite(Date.parse(record.publishedAt));
}

// Call only after the exact output and successful bundling have been verified.
export function recordPublishedWorkers(state, record, commit, publishedAt = new Date().toISOString()) {
  if (!/^[a-f0-9]{40}$/i.test(commit ?? '')) throw new Error('An immutable publication proof is required');
  const existing = state.archiveCandidates ?? [];
  if (!Array.isArray(existing)) throw new Error('Invalid worker archive state');
  const archiveCandidates = [...existing];
  for (const worker of [record, ...(record.supersededWorkers ?? [])]) {
    const candidate = { ticket: record.ticket, stage: record.stage, handoffId: record.handoffId,
      childTaskId: worker.childTaskId, childHostId: worker.childHostId, publishedAt, commit };
    if (valid(candidate) && !archiveCandidates.some(item => item.childTaskId === candidate.childTaskId)) {
      archiveCandidates.push(candidate);
    }
  }
  return { ...state, archiveCandidates };
}

// A due candidate still needs current GitHub, staging, and Codex checks.
export function dueWorkers(state, now = Date.now()) {
  if (!Array.isArray(state.active) || !Array.isArray(state.archiveCandidates ?? [])) {
    throw new Error('Invalid worker archive state');
  }
  const activeTickets = new Set(state.active.map(record => record.ticket));
  return (state.archiveCandidates ?? []).filter(record => valid(record)
    && /^[a-f0-9]{40}$/i.test(record.commit ?? '')
    && now - Date.parse(record.publishedAt) >= retentionMs
    && !activeTickets.has(record.ticket)).slice(0, 10);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const file = path.join('.agent-staging', 'coordinator-run-state.json');
  const state = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  const [command, handoffId, commit] = process.argv.slice(2);
  if (command === '--record') {
    const active = state.active.filter(record => record.handoffId === handoffId);
    if (active.length !== 1) throw new Error('Expected exactly one live bookkeeping record');
    const next = recordPublishedWorkers(state, active[0], commit);
    const temporary = `${file}.${process.pid}.tmp`;
    try {
      fs.writeFileSync(temporary, JSON.stringify(next, null, 2) + '\n', { flag: 'wx' });
      fs.renameSync(temporary, file);
    } finally {
      fs.rmSync(temporary, { force: true });
    }
    console.log(JSON.stringify({ recorded: next.archiveCandidates.length - (state.archiveCandidates?.length ?? 0) }));
  } else if (!command) {
    console.log(JSON.stringify({ candidates: dueWorkers(state) }));
  } else {
    throw new Error('Use the archive helper without arguments or with --record <handoffId> <commit>');
  }
}
