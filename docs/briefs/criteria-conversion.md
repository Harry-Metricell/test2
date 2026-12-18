# TEST2 Criteria Conversion Brief

## Select one live handoff

Execute immediately; do not summarise this brief. Fetch live GitHub main `status/handoffs.json`. Verify the supplied handoff ID, ticket, criteria_conversion action and handoffVersion; do not substitute another ticket. Without a supplied ID, select the first eligible criteria_conversion by handoffId. An absent/changed handoff requires a compact chat-only no-op, with no staging folder/output.

Read only its remote inputs.ticketJson, status/generated/<KEY>.json and tickets/<KEY>/criteria.md when present. Retry failed fetches once after a short wait; never use stale local inputs, direct Jira or conversation history.

## Check the complete ticket

If the handoff includes `inputs.testingContext`, read that exact remote file. It preserves the original source key and parent epic, the target module/layer and a human-confirmed resolution of conflicting links. Use that resolved scope, not a linked story's module name or an old setup comment. Without such a resolution, conflicting parent/description/linked-module evidence is a scope blocker: do not silently choose the easiest available module. Keep this provenance outside the checklist and preserve the original requirements.

Read the original summary, full description, acceptance criteria, change details, scope, exclusions and relevant notes. Existing criteria.md is input to assess, not proof of quality.

When the ticket has identifiable, testable acceptance criteria, use them as the source of pass/fail obligations. Keep each stated behaviour, comparison scope, condition and availability qualifier. Use the rest of the ticket to resolve terms, select the correct module or layer, understand fixture prerequisites and respect scope exclusions. Add a condition from the surrounding text only when an acceptance criterion explicitly depends on it or would otherwise be ambiguous. Keep other product notes, implementation details and supporting examples outside the checklist. For example, if an acceptance criterion says the full legend stays visible when a status is hidden, a separate description of a non-interactive legend does not create an additional pass/fail check.

Where prose appears to conflict with a clear acceptance criterion, test the criterion as written and record the discrepancy briefly as context. If the acceptance criteria themselves conflict or context is needed to identify a valid test target, state the precise ambiguity. Apply explicit human requirementClarifications in the selected testing context only within their recorded scope. When there are no usable explicit criteria, derive the smallest faithful checklist from the summary and description.

Preserve verified testing-context notes and their source links outside the checklist (an HTML comment is acceptable). They identify module/layer scope, not additional requirements. Never turn setup/provenance into a pass/fail criterion or replace the original acceptance criteria with navigation instructions. If context conflicts with the full ticket, report the conflict rather than silently choosing another module.

Each criterion must faithfully express one clear action/state, observable expected result and necessary starting condition, without hidden assumptions. Remove duplicates, separate independent behaviours, recover omitted acceptance requirements and replace vague/uncheckable wording with screenshot-testable criteria. Write the improved checklist even if the existing one is poor. Keep a coherent field list or related checks on one screen together when they share an action and expected state; do not create a separate criterion for each field, column or repeated setup step. Preserve every named item as an explicit subcheck for tester coverageChecks. Split when behaviours need independent starting conditions, different expected outcomes or distinct recovery branches. Criterion count is not a quality target; never remove source obligations to reduce it.

When splitting a source sentence into separate branches, preserve every shared qualifier in each branch it governs. For example, if loading, no-data and error states must avoid incorrect data, retain that requirement for all three states, not only the error branch. Before staging, compare the finished checklist with the explicit acceptance criteria for omitted conditions, field lists, fallback behaviour and shared constraints. If the checklist was derived from prose because there were no usable explicit criteria, compare against that source text.

Preserve "available", "reported" and "where returned" qualifiers. A summary of available information is not a guarantee that every optional value exists on every record. Distinguish that from a separately required conditional branch, such as displaying returned average metrics: testing that branch still needs a record supplying those metrics. Never drop mandatory fields or conditional branches, or remove a source conflict to obtain a pass.

Preserve the source's evidence scope: visible catalogue entries do not mean every off-screen entry. Do not invent a populated-list prerequisite for unchanged-state or no-new-item assertions. An empty initial list is a valid baseline unless the source requires populated entries or the asserted action inherently needs an item (for example reordering or removing one). State that real prerequisite explicitly when required; do not silently weaken such an assertion to an empty-list check.

Informal, shorthand, incomplete or absent acceptance-criteria formatting alone is not a blocker. Informal but usable acceptance criteria still take priority; use summary and description as the fallback only when explicit criteria do not supply a usable acceptance outcome. Block only when the full source supplies no recoverable behaviour or necessary outcome/scope/starting state cannot genuinely be inferred; state exactly what clarification is missing. Do not invent requirements or proxies for unobservable requirements. Explain unobservable scope in reason; block only if no faithful testable criteria remain.

Keep tester safety, setup advice, exclusions and QA/documentation instructions outside the checklist. For example, "do not create or modify audit data" constrains testing; it is not a demand to prove invisible backend side effects. Guide/report-update requests are owned by downstream stages unless the application itself has a testable documentation feature. Preserve relevant constraints in reason; do not turn headings or pipeline instructions into criteria.

Format criteriaMarkdown as one unchecked bullet per criterion, beginning exactly `- [ ] `. An optional Acceptance Criteria heading is allowed. Never use numbered lists, checked boxes, tables or prose-only criteria.

## Stage output and finish

Write `.agent-staging/<handoffId>/criteria-output.json` with handoffId, handoffVersion, ticket, criteriaMarkdown, qaStatus, noOp and reason. Copy live handoffVersion exactly. Set noOp false for a decision.

Set qaStatus "Ready for Testing" only with valid criteria. Otherwise set "Blocked", criteriaMarkdown empty and reason explaining missing information. A criteria block holds for manual clarification until Jira changes; it consumes no tester attempt.

Verify output exists and is non-empty. Do not modify permanent ticket files, Jira, screenshots, reports, credentials or authentication state. This is a criteria-quality check: do not read test evidence/results/PDFs.

Return only a compact receipt with handoffId, ticket and staged true; for no-op/failure, a compact reason. Never repeat the checklist or narrate routine calls; host-required updates must be one short sentence.
