# Worker chat retention

The user authorises reversible archiving of verified-complete TEST2 worker chats. Use the existing coordinator run only. Never archive a coordinator, manually started chat, pinned chat, or live worker. Keep failures and unpublished or ambiguous work available.

During normal publication reconciliation, record only workers created for the exact handoff whose output is verified on GitHub and whose Status Bundler succeeded. Record the replacement and its predecessors together after successful publication. The connector snapshot recovery helper records the same proof when it retires a tester. For recovery without successful bundler proof, preserve the worker chat.

Once per run with the coordinator lock held, run `node scripts/coordinator-worker-archive.mjs` before final completion. An empty result needs no further calls. The helper returns up to ten due worker IDs and excludes every ticket with active bookkeeping. The seven days run from verified publication. Do not scan the full chat history or run extra imports for this sweep.

For each due candidate, apply all of these checks before archiving:

1. Check the fresh GitHub queue. If any handoff remains for the ticket, skip it. Read the ticket's current published status or its archived review. Require a passed, completed workflow and any required guide receipt. A blocked or failed result, a pending SharePoint update for this ticket, or an unreadable record needs retention. For a private guide handoff with SharePoint configured, compare the pending and confirmed source hashes before archiving.
2. Check the exact handoff staging path and current active bookkeeping. Keep the chat if any output, publisher error, replacement or job remains pending. Check the recent sidebar's pinned list once for the batch. If it is unavailable, defer.
3. Check only the recorded host and thread ID. Require an idle chat with a terminal latest turn and matching coordinator delegation for this TEST2 worker. Preserve any chat with a newer manual turn, missing identity or uncertain activity. Call `set_thread_archived` with that exact ID and host. Remove only that candidate after a positive archive acknowledgement. On an ambiguous response, check whether the exact chat is already archived before retrying. Move any deferred candidates to the end of the list without changing their recorded proof or age so later entries can be checked on the next run.

Treat cleanup as best effort. Missing tools or an unavailable signal never changes QA outcomes, reopens a handoff or warrants another worker. Keep the coordinator and its automation as they are.
