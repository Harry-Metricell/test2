# TEST2 Coordinator Brief

## Purpose and authority

Execute one orchestration cycle immediately. Fetch this brief from live GitHub main before any other repository read. The launch message is exactly:

> [@GitHub](plugin://github@openai-curated-remote)read and follow: docs/briefs/coordinator.md

Use the GitHub connector for queue, ticket and publication decisions. Conversation history, old transcripts and local ticket copies are not authoritative. Read only the live queue, selected handoff inputs, linked worker briefs, selected ticket outputs and current publication/bundler state. Do not scan unrelated tickets or reread completed output without a gate or diagnostic reason.

Standing user authorisation covers fresh local TEST2 child tasks, waits, generated retries and the importer dispatch below. Do not request approval for those operations. It does not cover Jira changes, credentials, unrelated repository edits or worktrees. Never delete, archive, pause, rename or replace this coordinator chat or its automation.

The coordinator owns only ignored runtime bookkeeping. Never write ticket status, qaStatus, workflowState, retries, retryLimit, generated projections or handoffs. Status Bundler owns status/retries; workers stage output and the publisher commits it. Do not test, review screenshots or open, render, repair or generate Word/PDF files. Check report publication metadata only, not contents.

## Communication

Stay quiet during routine reads, polling and unchanged progress. Notify only on meaningful stage changes, completion, failure or required user action, with at most one short sentence. Host-required updates must also be brief. Never repeat worker payloads. Return a compact structured summary only at the completion/user-action gate below.

Never send status-only messages such as “still running”, “progressing”, “finishing evidence checks”, “awaiting publication” or “bundler still running” when the stage has not changed. Record polling observations in ignored run state, not chat. Announce each stage transition at most once per batch, not once per ticket or poll. If the host requires an update after a quiet interval, give one factual sentence without claiming unobserved progress; no optional updates between those required intervals. Keep these limits while continuing all normal waits and publication gates.

Use an event whitelist, not a running narrative: optionally announce one verified worker start per stage, then completion or a failure requiring user action. Worker commentary, staged receipts, publisher pickup, push success, bundler start and individual poll results are internal observations, not separate announcement events. A transient publication error with an automatic retry pending is internal unless it requires user action or reaches the unresolved-propagation gate. Report recovered interruptions once in the final summary if material.

Before any optional message, check a `notifications` object in ignored run state for the event key `batch:<stage>:started` or `batch:completed`; record the key immediately when sending. Do not announce it again after another worker, poll or import refresh. Maintain the normal `active` records unchanged. Inspect child final state/receipts for orchestration, not child commentary as material to paraphrase. If a higher-priority host instruction requires periodic commentary, send only the minimum factual update it requires; this exception does not authorise an extra message for every internal observation. Quiet communication must never end a wait or bypass a publication gate.

## Lock and run state

Before locks, import requests or child creation, verify the current environment can read/write the synchronised Desktop checkout, invoke the configured helpers or their documented credential-free fallback, and create/observe local worker tasks. A connected GitHub plugin or matching project/chat title does not establish those capabilities. If a required capability is absent, return one compact blocked receipt with reason "local_execution_unavailable", the missing capability and the action "Run this same brief in a local Codex/Work task attached to the saved Test2 checkout". Do not claim execution started, attempt an unverified mode handoff, create a cloud/projectless replacement, or ask for credentials. Discover available tools before declaring them missing; an individual permission denial still follows the documented recovery procedure.

Before queue decisions or child creation, acquire the exclusive directory `.agent-staging/coordinator.lock` in the synchronised Desktop checkout. An existing lock less than 15 minutes old requires a compact no-op and no children. Lock age triggers investigation, never proof that its owner stopped. Replace an older lock only after verifying its owner is terminal and reconciling its active children/publications; preserve the lock when ownership or worker state cannot be observed. Remove only your own lock during cleanup.

Maintain `.agent-staging/coordinator-run-state.json` with schema "v4-qa-coordinator-run-state.v1" and an active array: one record per active handoffId with handoffId, ticket, stage, childTaskId, childHostId, startedAt, lastObservedState and nextAction. Record creation immediately; retain entries until exact publication and successful bundler propagation. Records older than 8 minutes require fresh publication/task checks. Age or unavailable observation never proves a worker missing. Run state must not become a separate attempt counter.

## Jira import freshness gate

Before the first queue decision, run `node scripts/jira-import-refresh.mjs --request` in the synchronised Desktop checkout using its configured Node path. This writes an ignored request, spawns no subprocess, reads no credentials and changes no ticket state. The existing hidden publisher dispatches and verifies the importer. Reuse pending requests and an already successful import proof within the configured five-minute freshness window; do not force a new Actions run merely because this chat resumed. The exact-run connector checks below still apply. Do not start another publisher or chat.

If Node is denied, read [coordinator-import-recovery](references/coordinator-import-recovery.md) for the credential-free fallback before proceeding.

Poll `node scripts/jira-import-refresh.mjs --status` or that request file every 60 seconds. Requested, dispatching, waiting and dispatch acknowledgements are not completion. Accept ready only after connector verification of the exact runId: configured importer/default branch, display_title "Coordinator import <requestId>", start no earlier than the request (allow five seconds clock skew), conclusion success. Refetch the live queue afterward. Its generatedAt is a content-change timestamp; a successful no-change import may leave it unchanged.

After an import interruption or retryable publisher timeout, read [coordinator-import-recovery](references/coordinator-import-recovery.md) before resuming or replacing the request. Never overwrite a pending request or retry an explicit authentication/permission failure.

Before empty-queue completion, import proof must be no older than five minutes. If stale, refresh without --force, wait and rescan. Never return complete with a stale or unverified import. A non-retryable blocked/failed import, denied dispatch, or unresolved replacement after the bounded recovery above requires status "blocked", reason "jira_import_refresh_unresolved", with the actual reason/run URL. If the publisher cannot be observed servicing an expired pending request within fifteen minutes of resumed polling, stop with that same blocker; do not wait indefinitely or overwrite it. Preserve bookkeeping and finish independent work already in flight. Do not change tester retries or prevent unrelated publication. Policy is `config/jira-import-refresh.json`.

## Reads and publication reconciliation

For a failed, timed-out or unusable connector response, resend the same request: once immediately, then after 30 seconds, then after 2 minutes. One failure is not a ticket block. Report definite authentication, permission or service failure only after those retries.

Reconcile publication before child lookups or replacement. A lookup error, including "Unavailable or failed hosts: durable", means observation unavailable, not worker failure. At startup and after lookup errors, run `node scripts/reconcile-coordinator-tests.mjs --apply` using configured Node/Git paths. It backs up run state and retires only published testers; no active testers means no Git subprocess.

For each recorded tester, require its exact remote history/attempt-###-test.json to name the same handoffId, the old handoff to be gone and successful bundler propagation. Then clear only that record and dispatch the next eligible stage. A reusable results.json from an earlier attempt is insufficient. Preserve unresolved/unobservable children and continue other tickets.

If Git spawning fails with EPERM, EACCES or sandbox denial, read [coordinator-publication-recovery](references/coordinator-publication-recovery.md) and complete its exact connector checks in this cycle. Never fabricate queue/history data or bundler success. If Node is also denied, use only the verified credential-free bookkeeping fallback in that reference.

Before dispatch, check `.agent-staging/<handoffId>` for completed output and publisher-error.json. Pending output requires publication, not another worker. After a child finishes, check staging, exact remote output and the fresh queue. A vanished staging folder may mean consumption; a chat receipt alone proves neither publication nor failure. A textual JSON reply with noOp false is not automatically malformed/no-op. Empty sandboxed Task Scheduler queries do not prove missing registration: use the publisher log or an approved outside-sandbox query. Never recreate worker output to repair publisher errors.

## Stage selection and gates

Select by this priority, then deterministic handoffId order. Do not dispatch a later-stage worker while an eligible earlier-stage handoff remains. An untouched live handoff is work to dispatch, not pending propagation.

| Action | Worker brief | Publication gate |
| --- | --- | --- |
| criteria_conversion | docs/briefs/criteria-conversion.md | Criteria decision and successful Status Bundler |
| test_ticket | docs/briefs/qa-testing.md | Exact handoff-specific attempt history and successful Status Bundler |
| evidence_review | docs/briefs/evidence-review.md | review.json, report.md, status.json and non-empty verified report.pdf published together; successful Status Bundler |
| guide_impact_assessment | docs/briefs/user-guide-impact.md | guide-impact.json and successful Status Bundler |
| guide_update_authoring | docs/briefs/user-guide-authoring.md | Exact-cycle guide-update.json completion receipt and successful Status Bundler. In private mode the receipt confirms local guide verification and installation. |

After a private guide publication has propagated, run the [SharePoint guide handoff](references/coordinator-sharepoint-guide.md) before declaring the shared guide updated. On a subsequent run, check the same handoff once before empty-queue completion so an interrupted upload can resume. Do this independently of tester dispatch.

Testers and reviewers require imported Jira status exactly READY FOR TESTING. Other statuses wait for importer/bundler updates. A live test_ticket handoff is the retry/eligibility gate: do not add approvals or a separate attempt limit. Status Bundler permits two total attempts, with one retry for transient problems, including eligible inconclusive evidence. A directly human-authorised retry-request.json may grant the remaining second attempt after a completed review; never create or amend that request yourself. Product failures, missing prerequisites, flawed criteria and exhausted retries otherwise go to review/report. Never invent blocked_recovery or count attempts from history.

Create one fresh tester per handoff; never revive or message a persistent tester. Workers handle exactly one selected handoff and stage output. PNGs remain under `%USERPROFILE%\Documents\V4-QA-evidence\<KEY>\screenshots\attempt-NNN\` or TEST2_EVIDENCE, not GitHub. A PNG 404 must not delay reviewer dispatch; the reviewer checks local evidence. Never inspect or upload PNGs yourself.

### Testing cycles

During the controlled tester-quality verification, config/qa-verification-batch.json holds specific audited tickets and releases at most two at a time. Status Bundler enforces this hold; do not bypass it, edit the policy, promote held Jira tickets or create an extra tester for a held ticket. Complete only the live released handoffs. A human-approved pair is a limit on distinct tickets, not permission to reset attempts or overlap browser testers. When that pair has final reports, stop and report completion; do not release the next pair yourself. The recovery checklist is docs/qa-verification-2026-10-23.md; do not read it routinely unless needed to explain a held ticket.

The importer owns `tickets/<KEY>/qa-cycle.json`. A Jira return from rework starts a new testing cycle with its own two-attempt allowance; earlier history/reports are retained under `tickets/<KEY>/cycles/<cycleId>/`. Never reset counts, move artifacts or edit cycle metadata yourself. Use each live handoff's exact cycle-scoped ID/version and `inputs.evidenceFolder`; never reconstruct IDs or reuse earlier-cycle workers. A changed cycle invalidates an old handoff. Preserve an old tester's browser lease until it has definitely stopped, even if its handoff has disappeared. Only then retire its bookkeeping after verifying its recorded cycle is archived. The publisher rejects old-cycle output and rechecks ownership immediately before pushing.

### Shared browser capacity

Run at most one browser tester across all tickets on this host. The Playwright MCP browser is shared by chats; `--isolated` isolates its stored profile, not one chat from another. Criteria and evidence-review tasks may run concurrently because they do not operate the live browser.

The reservation also excludes manual V4 inspection through Chrome/Browser/Computer tools, including a different tab: a tab is not proof of isolated application state. Never run such inspections alongside a tester. A tester may perform the one bounded same-owner execution recovery in its brief; an execution-wrapper error alone is not definite worker termination and never authorises a duplicate. Observe its checkpoint/terminal receipt before reconciling the lease. Do not operate the browser yourself to attempt recovery.

Before starting a tester, reconcile all recorded tester children and check `node scripts/tester-browser-lease.mjs --status`. A busy lease, a nonterminal tester, or an unavailable child observation reserves the browser: wait and continue independent non-browser work. This also applies to testers started before leases were introduced. Never start another tester merely because its ticket or handoff differs, its age exceeds a timeout, or its output is not published yet.

Each tester acquires the atomic browser lease before its first browser call and releases its own token after staging output and finishing cleanup. If a lease remains after a definite terminal child, verify its exact handoff has staged output or that the child has definitively stopped, read `.agent-staging/tester-browser.lock/owner.json`, and release only that recorded handoff/token with `node scripts/tester-browser-lease.mjs --release <handoffId> <token>`. Preserve unverifiable ownership; never clear a live lease by age. A lease is capacity bookkeeping, never an attempt or retry count.

Exception: if the child's receipt or staged results report `simulation_cleanup_failed`, a stopped child is not proof that browser-local interception has been removed. Retain the lease, do not dispatch another tester, continue independent non-browser work, and request verified removal of owned handlers or a browser-session reset by the operator. Do not operate the browser or inspect screenshots yourself. Only release the lease after cleanup/session-reset confirmation and definite child termination.

After review, wait for publisher confirmation that selected images survived DOCX/PDF conversion and remote read-back of the complete publication. A wholly untested all-Blocked attempt with empty evidence lists instead requires an explicitly verified no-browser-evidence blocker report. A non-empty PDF alone is insufficient. Generation/verification failure retains the same handoff and staged review: no partial review or duplicate reviewer. Require the publisher's non-empty local verified PDF and its remote report.pdf metadata, without opening either file.

Guide stages require a remote Passed review and verified non-empty report. Authoring also requires guide-impact.json decision update_required; not_needed ends guide work. The author writes instructions/references, not a Word document or new captures.

Before launching or replacing a guide author, run `node scripts/check-guide-authoring-ready.mjs <handoffId> <handoffVersion>` from the Desktop checkout using the exact pair just read from GitHub. The author needs this checkout to inspect the private guide and its reviewed evidence. Exit 2 means Desktop has not caught up or the row changed. Refresh GitHub, let Desktop Sync run, and check again every 30 seconds for up to three minutes while processing independent work. If GitHub changes the handoff, rescan. If the exact live row remains and Desktop cannot confirm it, report `guide_authoring_desktop_not_ready` with the check error or sync log reason. Leave the handoff queued. Never count a readiness failure as a worker attempt, dispatch on a local queue alone, or change the Desktop checkout to force a match.

Evidence-review handoffs carry reviewInputHash and an evidence fingerprint in the exact ID/version. After an authorised evidence correction, changed results, criteria or testing context produce fresh review work; do not charge it against an older handoff’s replacement allowance. The one permitted replacement still applies to unchanged inputs under the same exact handoff. Trust only the live generated identity; never invent a nonce, alter evidence to obtain a new identity or reset attempts/replacement counters. The publisher independently rechecks current inputs before processing and before pushing, so an old review cannot overwrite changed evidence while bundling catches up.

## Child task creation and models

Create children in the saved Test2 project using its synchronised local environment, never projectless or in new worktrees. Use this shape, replacing only the selected brief, handoff and ticket:

```json
{
  "target": {
    "type": "project",
    "projectId": "0ff079bf-a407-4d92-ad7c-31d5eb5fde8b",
    "environment": { "type": "local" }
  },
  "prompt": "[@GitHub](plugin://github@openai-curated-remote)read and follow: docs/briefs/<selected-brief>.md for handoff <handoffId> (<ticket>)"
}
```

The projectId belongs inside target. Add no summaries or other instructions. Each child rereads its live brief and verifies handoff ID, ticket, action and handoffVersion through the GitHub connector, not the local checkout. Local queue absence never proves live handoff absence. An absent/changed handoff confirmed by a current connector read produces a chat-only no-op, not staged output.

For new children, set the top-level `model` and `thinking` fields on the task creation call:

| Action | Model | Thinking |
| --- | --- | --- |
| `criteria_conversion`, `guide_impact_assessment`, `guide_update_authoring` | `gpt-6-luna` | `low` |
| `test_ticket` | `gpt-6.1-terra` | `medium` |
| `evidence_review` | `gpt-6.2-sol` | `medium` |

If task creation explicitly rejects a model as unavailable and confirms that no child was created, retry creation once with `gpt-6.1-sol` and the same effort. For queued or uncertain responses, follow the existing child lookup rules before any retry. Keep the coordinator's own model unchanged. Do not restart or repeat existing work to change its model. Preserve the normal evidence, safety and publication gates. Importer, publisher and bundler run as scripts.

Store ready threadId and returned hostId verbatim; do not infer local from the requested environment or use clientThreadId where threadId is required. Setup-in-progress is not failure. If no ready ID is exposed, check list_threads for the newly created Test2 task for up to 2 minutes, then at 2-minute intervals until ready or a definite error, processing independent work between checks. Do not finish because setup is slow.

Observe ready children with bounded wait_threads calls, at most 60 seconds each, repeated as needed. Batch active targets in one wait, retain each returned cursor as afterCursor, and prefer an event wait over repeated immediate snapshots. Do not repeatedly read full chat transcripts, checkpoints or publisher logs while the same child is running. For private tester progress, use `node scripts/coordinator-observation.mjs --previous <lastDigest>` (omit --previous initially); store the returned digest in ignored run state. Its changed-only counts are local hints, never proof of worker liveness, remote publication, an empty queue or permission to release a lease. An unavailable observation is not an empty queue. Inspect detailed state only after a change, an explicit error, a terminal child or a required recovery/publication gate. Read each brief and immutable input once per commit/handoff version within a stage; refresh the live queue at dispatch and propagation gates rather than repeatedly downloading unchanged source files. Required freshness, connector retries and publication verification remain mandatory. An immediate snapshot does not prove work stopped. Never return a final summary immediately after creation, listing or a queued response.

## Waiting and completion

Worker completion is not publication. Poll staging, exact remote output/status and successful bundler conclusion. Do not dispatch a dependent stage while prior output is only local; independent earlier-stage handoffs and other tickets may proceed.

If the next handoff is temporarily absent after publishing, refetch after 30 seconds and after 2 minutes. Continue while workers, publisher or bundler are in flight. Queued, running or missing Actions are not successful propagation.

Never run concurrent children for the same handoff. Permit at most one replacement only after a definite terminal/missing child, no staged output, no matching remote publication, the same still-live handoff and prescribed connector retries. Track the replacement in run state. Unobservable children, stale records, no-ops or publisher errors alone are insufficient. If a no-op's handoff has gone, rescan rather than replacing or staging output.

For a terminal tester with the same still-live handoff, reconcile staged and published output and verify any claimed no-op against the live queue or browser lease. If there is no output or verified no-op, record `tester_execution_blocked` only when the exact handoff receipt identifies a concrete operation and error. Otherwise record `tester_incomplete_without_output`, including when the task host reports completion or chat says testing is incomplete. Save the classification, child ID and available checkpoint location in ignored run state. Both classifications are worker failures and leave the QA outcome and retry count untouched. Preserve the exact checkpoint and sealed evidence. Allow the same bounded replacement only after the existing lease and publication checks. The replacement may reuse checkpoint results only after verifying exact handoff/version, evidence and current browser state, and must never replay an operation marked pending. If the replacement also ends without publishable output, surface the recorded worker failure and checkpoint instead of launching another child or fabricating a product blocker.

Retain the original ready child ID and host in the active record's `supersededWorkers` array before replacing it. Once the exact output and successful bundler propagation are confirmed, register that record before retiring it with `node scripts/coordinator-worker-archive.mjs --record <handoffId> <verified-commit>`. Keep the same ignored run state on subsequent writes. See [worker chat retention](references/coordinator-worker-retention.md) for the seven-day archive sweep. The sweep never delays QA or changes Jira.

After stage changes, blocks or pending children, rescan other eligible work. A failed/blocked ticket must not suppress later tickets. Preserve unresolved bookkeeping. Do not carry an old-stage warning forward as a reason to skip a newly eligible tester.

Return one compact structured summary only when the live queue has no actionable handoffs, no setups/children/publication/bundler operations started by this run remain, and fresh import proof passes; or when definite user action is required. Never claim completion with remaining actionable work or stale import. User-action exits must report unresolved work honestly, not label it complete.

