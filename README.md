# Metricell V4 QA Automation

Repository-controlled QA workflow for Metricell Smart Network V4. This is a working internal prototype, not a production readiness or security certification. Automated results depend on the supplied ticket, available test data, browser access and independently reviewed evidence.

The system keeps durable QA state in GitHub and uses Codex only for authenticated browser testing, evidence review, criteria ambiguity, and other judgement that static code cannot safely perform.

Start with the [workflow](#flow), [component responsibilities](#component-responsibilities), and [new PC setup](#new-pc-setup). Operational instructions live in [the coordinator brief](docs/briefs/coordinator.md) and [publisher diagnostics](docs/publisher-operations.md).

### Returning a fixed ticket for testing

Jira status history, not polling snapshots alone, owns testing-cycle changes. Returning a previously tested ticket from To Do, In Progress, Blocked, Rejected or Done to READY FOR TESTING starts its next `cycle-NNN`, with attempt 1 and one available retry (two total attempts). A quick rework/return between imports is detected through the fully paginated Jira changelog. TESTING IN PROGRESS is not rework. Ordinary edits and unchanged imports do not reset attempts. Deployment baselines existing history without granting fresh cycles.

The importer writes `tickets/<KEY>/qa-cycle.json`, archives the entire previous cycle under `tickets/<KEY>/cycles/<old-cycle>/`, and preserves its report, source, criteria, results and attempt history. Verified criteria carry forward only when the source title/description is unchanged; otherwise criteria checking runs again. New-cycle results cannot pass on an old report. Later-cycle handoff IDs/versions and private evidence paths include the cycle ID; late workers cannot overwrite the new cycle, including when the cycle changes during report rendering. Private evidence remains under `V4-QA-evidence/<KEY>/cycles/<cycle>/screenshots/attempt-NNN/` (legacy first-cycle evidence keeps its existing path). Do not edit cycle metadata or delete history to force retries.

Setup: the importer requires the existing Jira account/token to have permission to read each TEST2 issue's changelog. No new credential or Jira write permission is needed. An unavailable or incomplete search/changelog fails the import without committing partial source data. Changed issues fetch complete changelog pages; unchanged issues reuse the last complete history. Only the configured Jira project is read. Existing historical output stays intact, including during Done/archive/reopen.

### Preview a QA report link for Jira

Jira stays read-only. From the full TEST2 checkout, fetch the current GitHub snapshot and supply the access-controlled URL for the verified report or its evidence page:

```powershell
git fetch origin main
& "$env:LOCALAPPDATA\TEST2\node\node.exe" .\scripts\jira-report-preview.mjs TEST2-87 https://your-private-report-host.example/qa/TEST2-87
```

The command reads committed artifacts from `origin/main`. It makes no Jira HTTP calls and needs no Jira credentials. It previews one remote link on the TEST2 issue only when the imported status is in testing, the published cycle and latest evidence review agree, no QA handoff is pending, and the reviewed PDF is present. An ineligible preview prints the reason. Supply an existing private link with the intended readership and no query or fragment. The preview does not upload a report or verify the destination's access policy.

The stable Jira remote-link `globalId` keeps one report link per issue across retests. A separate publication key identifies the exact cycle, review, PDF and destination for replay checks. If Jira writes are explicitly approved later, the sender must re-read the live Jira issue, fetch the current GitHub snapshot, confirm the preview still matches, then read back the remote link after writing. A delivery failure should retry delivery only. Keep guide publication as a separate receipt and leave Jira transitions under human control.

### Human-requested recheck

Automatic retries remain limited to transient problems. An explicitly authorised human recheck may use the remaining second attempt even after a reviewed blocker or product finding. Record `tickets/<KEY>/retry-request.json` with schema `v4-qa-retry-request.v1`, the exact `ticket` and current `cycleId`, unique `requestId`, UTC `requestedAt`, `authorizedBy: "human"`, the user's `reason`, `afterAttempt: 1` and `targetAttempt: 2`. Only create this record after direct human authorisation; workers and the coordinator must not grant themselves retries. Status Bundler validates the request against published history, a completed review/report, verified criteria and Jira READY FOR TESTING. Legacy requests without cycleId apply only to cycle-001. The request remains as an audit record and becomes inert after attempt two. It never deletes reports, resets counters, bypasses Jira or allows a third attempt.

## Flow

1. The importer reads Jira and saves ticket snapshots under `tickets/<KEY>/ticket.json`; it does not write to Jira. A coordinator requests a fresh import before its first queue decision; the five-minute GitHub schedule remains a safety net, not a guaranteed clock.
2. Status Bundler creates `status/handoffs.json` from the imported tickets and published QA artifacts. A criteria worker checks or rewrites the criteria for each eligible ticket before testing.
   Tickets marked Done or absent from a complete Jira import move to `archive/tickets/<KEY>/` with their history and reports intact. They disappear from active status/site projections and return to `tickets/<KEY>/` if reopened in Jira. A partial Jira response never triggers archiving.
   If the complete Jira source is genuinely too ambiguous to make testable criteria, a Blocked criteria decision records the reason and holds the ticket for manual clarification. It does not consume a tester retry or dispatch the same criteria handoff again until Jira changes.
3. A fresh coordinator chat reads the live GitHub brief and dispatches criteria, tester, evidence-review, and (after a Passed review) user-guide workers in stage order.
4. Workers stage JSON and browser PNGs in the Desktop checkout's ignored `.agent-staging/<handoffId>/` folder. They do not publish permanent ticket files directly.
5. The local publisher validates staged output, copies screenshots and reports to the private evidence folder, and pushes ticket-scoped results from a clean temporary Git worktree.
6. Status Bundler regenerates status, handoffs, and the retry counter. The coordinator resumes from the live queue after publication; the scheduled publisher and Desktop sync do not launch it.

Testing permits at most two total attempts (the first run plus one retry). The tester labels each non-passing criterion with an auditable `retryClass`. Only an all-transient result, or an inconclusive evidence review of an otherwise retryable result, receives the automatic retry. Missing accounts/data, flawed criteria, and observed product failures go straight to evidence review; a final report is required even when testing stops after the first attempt. Older results without a retry classification also go to review rather than being blindly retried. A report still requires valid evidence and successful publisher verification.

The PDF follows the approved template's binary pass/fail convention: Unverified is displayed as Failed with an explanation that evidence was inconclusive; review JSON retains Unverified. See [report evidence](#report-evidence) for capture selection and verification.

The displayed retry limit is one: `Retry 1/1` means the second total test attempt. `testAttempts` separately records published attempts. Queuing and exhaustion use durable attempt history, so correcting the display cannot allow a third attempt. Reports pair original/restored map and complete-list captures directly beneath their criterion; earlier setup stays in the full reviewed evidence. Routine recovery steps and the audit chart title are not testing limitations, but actual errors, timeouts and cleanup problems remain disclosed.

## Component responsibilities

| Component | Owns | Does not do |
| --- | --- | --- |
| Jira importer | Read-only Jira snapshots; archive/reopen detection | Change Jira or test the application |
| Status Bundler | Derived tracker state, handoffs and attempt/retry eligibility | Perform browser tests or judge evidence |
| Coordinator | Child dispatch; ignored lock, run state and import requests | Write ticket status, inspect screenshots or build reports |
| Criteria worker | Whole-ticket interpretation and staged checklist decision | Test the application or publish files |
| Tester | One independent browser attempt and its staged results/PNGs | Write permanent reports, assign retries or handle credentials |
| Evidence reviewer | Independent assessment of the selected attempt's local evidence | Change criteria or render documents |
| Guide workers | Passed-only impact decision and concise proposed instructions | Capture new evidence or edit the Word guide |
| Publisher | Validation, private evidence copies, verified documents and ticket-scoped Git commits | Include unrelated Desktop changes in a push |
| Desktop sync | Safe fast-forward of the working checkout | Resolve conflicting human source edits automatically |

Worker chat completion is a receipt, not proof of publication. Dependent stages require the exact remote output and successful bundler propagation. The five active handoff actions and their gates are defined in the coordinator brief; each worker brief links any conditional proof rules it requires.

Criteria, testing and review preserve the ticket's evidence scope. A settled empty list is valid for unchanged-state/no-new-item assertions unless the ticket or action requires populated entries. Results must say it remained empty, not claim populated ordering coverage. Reordering/removal still requires data; absent panels or loading errors do not prove emptiness. Visible catalogue restoration does not imply off-screen catalogue coverage. These brief contracts have regression checks, but only a fresh model/browser run validates interpretation.

Criteria conversion preserves shared constraints across every branch when splitting a source requirement. Before a controlled retest, check the complete source, required examples and access separately from previous tester interruptions; retain historical results and use the importer-owned cycle process. Keep internal preparation notes and requests in ignored `.agent-staging/`, outside worker handoff folders, until their publication is authorised.

Verified module/layer provenance may be retained as a testing-context HTML comment outside the `criteria.md` checklist. It is setup, not an added acceptance criterion, and remains available to testing/review without another handoff or source-Jira access. Workers inspect nested Active layer/test-type choices before declaring a feature missing; similarly named Surveyor, Automobile and MS Teams features are not interchangeable. Source links explain the routing decision but do not grant permission to modify that project.

### Controlled exception-state testing

Testers may use narrowly scoped browser-local request delays or documented empty/error responses for explicit loading, no-data and error UI criteria on the configured V4 development host. They first identify the real request through normal UI use. No-data requires a verified empty-response contract, not an invented payload. This cannot substitute for backend integration, missing access/data/modules or ordinary successful behaviour, and must never conceal a genuine failure.

Every affected result and review reason retains `SIMULATED UI STATE:` with the method, scope, contract source, recovery and cleanup; the PDF therefore distinguishes simulated UI handling from real backend coverage. Independent review checks the exact panel and criterion. Each criterion still needs its own evidence. Handlers are record/request scoped, unmatched traffic falls through, and only owned handlers are removed. Unverified cleanup blocks the result and retains the browser lease for reconciliation. See the tester and evidence-review briefs for the full rules. This adds no worker, handoff or retry allowance, does not change existing results, and does not automatically restart exhausted tickets.

### Report evidence

Evidence review publication includes both `tickets/<KEY>/report.pdf` and its editable `report.docx`. The ticket detail page offers **Download Word (.docx)** only when the file is published alongside a PDF. Save manual amendments under a new filename; editing a downloaded Word report does not update Jira, QA outcomes or the site's published report. Testing-cycle resets archive both formats together.

Reports use buffered HTTP/1.1 Git pushes with a stalled-transfer timeout. Editable files over GitHub's 100 MiB blob limit receive lossless PNG recompression and exact duplicate-image consolidation; captured pixels, dimensions and document text remain unchanged, and the original private Word copy is retained. If a Word copy still exceeds the limit, the verified PDF and review publish normally, the report explains that Word is retained locally, and no stale Word download is left behind. The Site streams report downloads rather than buffering large files in Worker memory.

PDF verification has a bounded allowance of two minutes plus one second per expected evidence image, up to ten minutes. If ordinary text extraction splits intact words, layout-based extraction must still recover the exact required text. Missing content, changed values and unmatched evidence continue to fail verification; see [publisher diagnosis](docs/publisher-operations.md).

Browser testing is serialized per host. The coordinator allows one active tester, and each tester acquires `scripts/tester-browser-lease.mjs` before any Playwright call. The shared browser must not be driven by multiple chats even when MCP uses `--isolated`. Criteria and evidence reviews can run in parallel. Leases never expire by age; coordinator recovery releases one only after confirming the owning tester has stopped. See the coordinator brief for recovery commands.

PDF content verification excludes the template's exact page-margin lines and normalizes line wrapping inside hyphenated words. It still requires the entire limitations text, outcome, recorded URLs, captions and expected evidence images. A footer inserted between extracted pages must not reject an otherwise complete report.

Reports show decisive criterion states with descriptive captions. Redundant named setup steps and adjacent pixel-identical states are omitted from the printed report, not deleted from private evidence; a changed pixel or a later return to an earlier state is never removed by similarity matching. A small setup appendix retains context.

Where the before/after captures displayed together show a localized change, Word adds clearly labelled detail enlargements beneath those exact full-context images. A crop is never carried over to unrelated setup images. These are display crops of the original embedded PNG, not retouched screenshots; broad changes fall back to complete screenshots. Repeated layer-dialog/loading setup is omitted from settings checks but retained when configuration itself is asserted. Recovered tool errors and cleanup difficulties are reported even when the criterion passed, without changing the reviewed outcome.

The report builder preserves ordered criterion-specific transitions, including unfamiliar capture names, and retains configuration baselines for default checks. It excludes cleanup, removes redundant setup, labels continued image rows and preserves the Metricell format. Environment comes from recorded target hosts; browser identity comes from the running browser, with missing version metadata listed as a limitation.

Image verification proves selected images survived DOCX/PDF conversion, not that they prove the requirement. The independent reviewer must assess the complete attempt. Existing published reports are not rebuilt silently when report code changes.

The summary uses `Pass (Y/N)`, `Fail (Y/N)`, `Blocked (Y/N)` and `Defect No`. Passed criteria are Y/N/N, failed or inconclusive criteria are N/Y/N, and blocked criteria are N/N/Y; their explicit outcome and reason remain in the detailed assessment. Opening limitations are short; full review reasoning and recovered automation/cleanup notes sit beneath their own criterion and are checked during PDF verification. Reviewed simulated exception checks pair the decisive state with genuine recovery and repeat the simulation label beside their images; record-comparison baselines follow. Selected-point content checks retain the selected-record identity and any asserted technology-only configuration rather than repeating layer setup. Explicit lifecycle/toggle/restoration journeys retain their existing comparison rules. All source screenshots remain in the private attempt folder.

Disabled-control claims require an observed normal activation attempt and its settled result, with keyboard activation checked when exposed. ARIA flags, tooltips and styling support the assessment but cannot alone prove clicks are prevented. Available/reported field checks explicitly name fields not exercised at the start of their assessment; optional values remain optional, and a limited-record pass is not proof of every possible field. These requirements also apply to manual reassessments. Publisher/schema and PDF-image checks cannot determine whether the claimed behaviour occurred; independent evidence review must enforce that distinction. Brief changes do not retroactively validate or regenerate existing reports.

A complete recheck explicitly accepted by the reviewer as superseding earlier evidence replaces that earlier journey in the printed report. Without an explicit supersession decision, both journeys remain visible. Search checks begin at their settled search or complete layer-list baseline; all required list scroll captures remain. Returned-launcher checks retain their own launcher-to-destination baseline. Image sizes and the Metricell template are unchanged.

When a review names decisive captures, recognised numbered layer-setup sequences and test-type/service-configuration screenshots can move out of the criterion's printed proof. Cited setup, configuration assertions, comparison baselines and unfamiliar states remain protected; the complete original attempt is retained. Sorting/filtering must be tested in the source-required view: a working selection list does not automatically prove an individual record's detail or sample table. Manual report corrections retain the previous review and identify their report inputs and provenance under the ticket's `reassessment-history/` folder.

Restoration comparisons print the original and restored views together, including “does not change”, “remains the same”, “clearing restores the original catalogue”, and “restored to the recorded initial state” wording. Preservation during a search also retains the intermediate search state after the decisive comparison. A single full-context layer baseline can pair with the final viewport; multiple list-scroll baselines still require their matching restored views. A single unsaved Username cancellation pairs the explicitly captured entered value with the final reopened empty field; repeated edits and unfamiliar capture names retain their relevant journeys. These are report presentation rules, not new pass/fail rules, and do not rewrite existing PDFs automatically. Unknown journeys and the complete reviewed source evidence remain retained. The coordinator uses an ignored event-key ledger to suppress repeated optional announcements; host-required periodic updates cannot be suppressed by a repository brief.

Criterion assessments precede their evidence pictures. Bounded assessment rows stay together to avoid orphaned testing notes; longer notes can flow across pages. Named Service/Building layer-creation captures move out of point-detail exhibits into the small supporting appendix; selected-record and technology comparisons remain. PDF content checks exclude only the complete known repeated case-table heading near a page boundary, as well as the existing exact template footers. Missing sentences still fail verification.

Copied tickets can retain original source hierarchy and explicit human scope decisions in `config/testing-context/<KEY>.json`. Live handoffs supply this file as `inputs.testingContext`; workers must read it before deciding the module. A conflicting linked-story title is not a module assignment. Resolve a conflict with the ticket owner, record the resolution, and never substitute Surveyor for Automobile simply because its feature is available. These context files are source provenance/setup, not new acceptance criteria. Reviewers verify actual module evidence as well as the `testedModule` declaration. The publisher requires matching tester/reviewer declarations for scoped tickets; this is a provenance check, not proof of screenshot content. Context revisions change handoffVersion so stale workers cannot publish into a corrected scope.

When scope is corrected, preserve previous reports/history through the normal Jira rework cycle. `supersededEvidence` identifies historical cycles that are not acceptance evidence for the resolved target. Import updates only the setup comment after archiving the old cycle, leaving checklist bullets and old reports intact. Aborted unpublished browser captures are preserved privately before reusing their staging path. Source VM2ST remains read-only.

Passed original/restored comparisons do not add detail enlargements for incidental cursor or focus changes. Full-context pictures remain paired; actual edit/toggle assertions and failed comparisons still use localized enlargements where appropriate.

PDF verification checks each selected image's identity, not dimensions alone. It first compares exact image identity, then original and exported RGB pixels at a common resolution capped at 256 pixels on the long edge, with mean, changed-pixel and localized-change limits. This suppresses Word's resizing/JPEG colour-subsampling noise on dense map markers without increasing those limits. Every expected image requires a distinct matching PDF image; the audit names matches and missing evidence. Unrelated images, missing images and tested local control changes still fail regression checks. This conversion-tolerant comparison is not pixel-perfect identity or a substitute for independent evidence review. A verification failure means identity could not be proved, not necessarily that an image was physically removed.

Inconclusive (`Unverified`) evidence is displayed as **Failed** in reports but contributes **zero** to `Defect No`, as do blockers. Only directly contradicted (`Failed`) criteria contribute to that column. These are criterion-level counts, not deduplicated Jira bug counts. Reviewers retain `Unverified` for evidence gaps rather than claiming an application contradiction.

Recovered captures supersede same-named originals. Zoom checks retain their map/settings baseline; second-configuration cancellation retains its own list/settings baseline. Default assertions retain untouched configuration captures, including `after-open-surveyor-before-add`. Cancel and browser Back checks retain their decisive before/after states. Original captures remain private, unknown journeys remain visible, and continued tables repeat their column headers.

## Start the coordinator

The complete, canonical coordinator brief is [`docs/briefs/coordinator.md`](docs/briefs/coordinator.md). Keep the rules in that file rather than duplicating them in the README, so the coordinator has one source of truth.

Use local Codex/Work execution attached to the synchronised `Test2-github` checkout. Before sending the prompt, check the task's selected project and local environment; the project name or access to the GitHub plugin alone does not provide Desktop files, locks or worker-task tools. If a chat reports `local_execution_unavailable`, run the same prompt in the local task instead. No Jira reset, publisher reinstall or credential change is needed just to correct that launch environment.

Start each manual coordinator cycle as a fresh Codex task in the saved Test2 project with exactly this prompt:

> [@GitHub](plugin://github@openai-curated-remote)read and follow: docs/briefs/coordinator.md

Do not add instructions to that launch message. The brief requires a fresh live read and contains the worker-selection, lock, retry, and publication rules. A completed chat is not itself proof that output was published; check the live handoff queue and ticket files.

New criteria, guide-impact and guide-authoring chats use `gpt-6-luna` with `low` reasoning. Browser testing uses `gpt-6.1-terra` with `medium` reasoning, and independent evidence review uses `gpt-6.2-sol` with `medium` reasoning. The coordinator uses its existing model. Import, publishing and status bundling run as scripts. Use the next fresh ticket to check evidence completeness, retries and measured tokens per completed ticket. See the [coordinator brief](docs/briefs/coordinator.md#child-task-creation-and-models) for allocation and fallback rules.

## Publishing safety

The publisher must never push from the dirty Desktop checkout. It uses GitHub Desktop Git and a temporary clean worktree based on the exact live remote `main` SHA. Its private index is populated from that worktree's `HEAD` before staging, so publishing cannot replace the repository with a partial tree.

The publisher validates worker JSON and handoff identity, checks ticket-scoped paths and local PNG evidence, verifies rendered PDF evidence, and reads back its GitHub commit. Its temporary Git worktree keeps unrelated Desktop edits out of the push. A task exit code of zero may mean there was nothing to publish; check `%LOCALAPPDATA%\TEST2\publisher.log` for a `published` event and the resulting ticket files on GitHub.

Desktop sync runs every two minutes. It fast-forwards `main` when safe, preserves unrelated local files, backs up overlapping generated projections, and skips conflicting source edits or local-only commits. Read `%LOCALAPPDATA%\TEST2\desktop-sync.log` if it does not update. Both background tasks and the publisher repair task are configured to start and continue on battery power.

## New PC setup

Complete these steps in order before starting the coordinator. First sign in to GitHub Desktop and clone this repository on the `main` branch into `C:\Users\<user>\Documents\ChatGPT\Test2-github`. The scheduled publisher relies on a Git installation with unattended GitHub push access; a successful Desktop sign-in alone should be verified with a normal push before relying on the publisher. GitHub contains the code, document templates, and package lock; your saved V4 login remains private and must be supplied separately.

For a new GitHub repository, configure Actions secrets `JIRA_URL`, `JIRA_EMAIL`, and `JIRA_API_TOKEN`, and set the `JIRA_PROJECT_KEY` repository variable (or accept the TEST2 fallback). Keep the Import and Status Bundler workflows enabled. They use repository write permission; the local publisher also needs push access to `main`. No Jira credentials belong in this checkout.

1. Open PowerShell and enter the repository folder:

```powershell
cd "C:\Users\<user>\Documents\ChatGPT\Test2-github"
```

2. Install portable Node locally if it is not already present. This avoids organisation policies that can block the MSI installer:

```powershell
$nodeDir="$env:LOCALAPPDATA\TEST2\node"
New-Item -ItemType Directory -Force $nodeDir | Out-Null
Invoke-WebRequest -Uri "https://nodejs.org/dist/v24.19.0/node-v24.19.0-win-x64.zip" -OutFile "$env:TEMP\node.zip"
Expand-Archive "$env:TEMP\node.zip" "$env:TEMP\node-unpack" -Force
Copy-Item "$env:TEMP\node-unpack\node-v24.19.0-win-x64\*" $nodeDir -Recurse -Force
$env:Path="$nodeDir;$env:Path"
node --version
& "$nodeDir\npm.cmd" --version
```

3. Install the repository packages and Chromium with the portable runtime. Use these explicit paths even if `npm` and `npx` are not on PATH:

```powershell
& "$env:LOCALAPPDATA\TEST2\node\npm.cmd" ci
& "$env:LOCALAPPDATA\TEST2\node\npx.cmd" playwright install chromium
```

4. Install the saved V4 browser login and Playwright MCP. You must provide the private `user.json` source path; it is deliberately not stored in GitHub:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\install-test2-playwright-mcp.ps1 -ImportStorageState "C:\path\to\private\user.json"
```

Restart the Codex desktop app after this step. A tester task must then show the Playwright browser tools, including `browser_navigate`, `browser_snapshot`, and `browser_take_screenshot`.

The configured Playwright MCP launcher starts without a network login check, so a site or authentication outage cannot hide its browser tools. Its page hook performs the approved email-and-Continue recovery in the active V4 development browser and saves the refreshed session. Tester chats do not operate sign-in forms. If password, MFA, or consent is needed, use the interactive command below. It opens a private browser; complete sign-in yourself, wait for the launcher, then press Enter. It replaces only the local login file and does not send credentials to GitHub:

```powershell
& "$env:LOCALAPPDATA\TEST2\node\node.exe" .\scripts\refresh-test2-auth.mjs
```

Restart the Codex desktop app after changing MCP configuration; after a login refresh, start a fresh tester task so it loads the updated state. An existing isolated tester does not inherit a later refresh. A session can still expire during a test; a redirect to sign-in is an environment blocker, not an instruction for the tester to enter credentials.

5. Complete the [reporting dependency](#reporting-dependencies) and [guide-renderer](#user-guide-document-renderer) checks below, then install the two hidden background tasks. Run this in an elevated PowerShell window if task registration is denied:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\install-test2-publisher.ps1 -Repo "$PWD"
powershell -ExecutionPolicy Bypass -File .\scripts\install-test2-desktop-sync.ps1 -Repo "$PWD"
```

6. Confirm the setup before running the coordinator:

```powershell
& "$env:LOCALAPPDATA\TEST2\node\node.exe" --version
& "$env:LOCALAPPDATA\TEST2\node\npx.cmd" playwright --version
Get-ScheduledTask -TaskName "TEST2 Agent Publisher","TEST2 Agent Publisher Repair","TEST2 Desktop GitHub Sync" | Select-Object TaskName,State,@{N='RunsOnBattery';E={-not $_.Settings.DisallowStartIfOnBatteries -and -not $_.Settings.StopIfGoingOnBatteries}}
Test-Path "$env:LOCALAPPDATA\TEST2\auth\user.json"
```

The Desktop sync task fast-forwards only `main` when it is not ahead of GitHub. If incoming changes overlap generated Jira/status projections (`status/generated/*.json`, `status/handoffs.json`, `status/ticket-status.md`, `status/tickets.json`, and imported ticket `status.json`/`ticket.md`), it saves byte-for-byte copies under the ignored `.agent-staging/desktop-sync-backup/` folder and refreshes those projections from GitHub. Hand-edited source files and local commits are never overwritten; an overlap there is logged and requires manual reconciliation. The sync log is `%LOCALAPPDATA%\TEST2\desktop-sync.log`.

The report template is safely stored in Git at `assets/templates/Automated Test Case Template.docx`; the publisher uses it by default. Do not commit `.auth/user.json`, API keys, or other credentials.

The evidence folder defaults to the current Windows user's `%USERPROFILE%\Documents\V4-QA-evidence`, not a named person's profile. Set `TEST2_EVIDENCE` on the publisher and reviewer host if evidence belongs elsewhere. The publisher likewise finds bundled Git and Python under the current user's profile; set `TEST2_GIT` or `TEST2_PYTHON` when using other installations. Reviewer tasks must use the same evidence root as the publisher.

### Reporting dependencies

QA report PDF conversion currently requires Microsoft Word at `C:\Program Files\Microsoft Office\root\Office16\WINWORD.EXE`, with its COM automation available to the signed-in publisher user. The Python packages alone do not supply a PDF renderer. Confirm Word is installed, activated and has completed first-run setup before enabling publication:

```powershell
Test-Path 'C:\Program Files\Microsoft Office\root\Office16\WINWORD.EXE'
```

The publisher uses the pinned packages in `requirements-reporting.txt` to build evidence reports and verify their screenshots. It defaults to Codex's bundled Python; verify that interpreter has the packages on the target PC. If it does not, install them into the Python selected by `TEST2_PYTHON` (or into the bundled interpreter) before enabling the publisher:

```powershell
$reportPython = if ($env:TEST2_PYTHON) { $env:TEST2_PYTHON } else { "$env:USERPROFILE\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe" }
& $reportPython -c "import docx, PIL, pypdf"
```

Only if that import check fails, install the pinned requirements into the selected interpreter:

```powershell
& $reportPython -m pip install -r .\requirements-reporting.txt
```

### User-guide document renderer

Word guide updates are rendered to a temporary PDF and checked for the approved text and screenshots before publication. Install the local-only LibreOffice renderer once; it is extracted under `%LOCALAPPDATA%\TEST2\libreoffice` and does not alter the shared Windows installation:

```powershell
$downloadDir = "$env:TEMP\TEST2-document-renderer"
$msi = "$downloadDir\LibreOffice_26.8.0_Win_x86-64.msi"
New-Item -ItemType Directory -Force $downloadDir | Out-Null
if (-not (Test-Path -LiteralPath $msi)) {
  Invoke-WebRequest -Uri "https://download.documentfoundation.org/libreoffice/stable/26.8.0/win/x86_64/LibreOffice_26.8.0_Win_x86-64.msi" -OutFile $msi
}
New-Item -ItemType Directory -Force "$env:LOCALAPPDATA\TEST2\libreoffice" | Out-Null
Start-Process msiexec.exe -ArgumentList @('/a', $msi, '/qn', "TARGETDIR=$env:LOCALAPPDATA\TEST2\libreoffice") -WindowStyle Hidden -Wait
& "$env:LOCALAPPDATA\TEST2\libreoffice\program\soffice.exe" --version
```

The tracked guide template and living guide already contain the hidden `[[AUTO_GUIDE_CONTENT]]` marker. Approved ticket updates are inserted before that marker with yellow highlighting; the updater is active, not a future manual step.

To repair or reinstall background task registration, repeat setup step 5. The publisher installer registers the logon repair task and Startup shortcut. Worker staging and coordinator state stay in the ignored .agent-staging directory; these background tasks do not launch the coordinator.

### Local retention

The publisher removes a handoff's staging folder after successful publication, and archives stale worker output instead of publishing it. Pending or failed handoffs remain for retry. Separately, it prunes only old renderer/debug by-products from `.agent-staging` after 14 days, such as generated draft reports, console logs, and page snapshots. It does not prune the private Playwright login, installed browser/runtime files, or permanent `%USERPROFILE%\Documents\V4-QA-evidence` folder.

For publisher errors, check `%LOCALAPPDATA%\TEST2\publisher.log` and follow [publisher diagnostics](docs/publisher-operations.md). Query Windows tasks outside the sandbox before concluding that registration is missing. A task exit code of zero is not sufficient evidence that a ticket published.

### Playwright screenshots for tester tasks

Tester captures use `scripts/tester-capture.mjs`: reserve a unique criterion/phase filename, capture through Playwright MCP, then seal its hash before changing the page. Captures are never overwritten; the publisher checks sealed evidence for changed bytes. See the tester brief for the exact commands. Existing staged legacy outputs remain compatible.

The tester saves a private per-criterion checkpoint. If an execution wrapper becomes stale, it may attempt one recovery only after verifying the same live handoff and browser ownership, no pending action or interception handler, and a fresh read-only page observation. It restarts only the interrupted criterion, retaining completed work. Uncertain execution or cleanup still blocks safely. The shared browser reservation applies to manual Chrome/Computer inspections too; a separate tab is not isolation. This recovery does not fix an unavailable external host.

Tester tasks use Playwright MCP so the browser that performs each action also writes the evidence PNG. The files go directly to the repository-local `.agent-staging\<handoffId>\screenshots`; login state remains local and is never committed.

For MCP installation or configuration changes, follow setup step 4 and restart the app. The page hook handles the approved email-and-Continue redirect; tester chats never operate sign-in controls. External identity-provider or repeated redirects require human sign-in. Missing browser tools use blockerCode browser_tools_unavailable and may receive the one fresh-chat retry; if still missing, verify MCP configuration and restart the app.

A wholly untested attempt where every criterion is Blocked, every evidence list is empty, and each blocker has a reason can receive a final PDF explicitly stating that no browser evidence was captured. This exception cannot pass a ticket or qualify it for guide updates. Passed, Failed, Unverified, and referenced-but-missing evidence retain the normal screenshot verification requirement.

Check the actual MCP connection and its ability to reach the launcher and save a PNG:

```powershell
& "$env:LOCALAPPDATA\TEST2\node\node.exe" .\scripts\check-test2-playwright-mcp.mjs --browser
```

Without `--browser`, this checks only the handshake and required tool names. Health-check screenshots stay in `.agent-staging/mcp-health`; they are never ticket evidence or committed. The browser check waits for the launcher's GIS module card before taking its screenshot, allowing the approved authentication hook to finish if it interrupted the original navigation.

When the saved V4 session expires, refresh it through the dedicated private browser flow rather than an ordinary browser window:

The local preflight is limited to the V4 development host and the approved email-and-Continue action. To check or refresh it manually without opening a visible browser:

```powershell
& "$env:LOCALAPPDATA\TEST2\node\node.exe" .\scripts\refresh-test2-auth.mjs --email-continue
```

If the site instead needs a password, MFA, or other human action, use the existing interactive flow below. The automatic command keeps the old saved login if it cannot reach the launcher.

```powershell
& "$env:LOCALAPPDATA\TEST2\node\node.exe" .\scripts\refresh-test2-auth.mjs
```

Complete sign-in in the opened browser, press Enter only after the V4 launcher is visible, and restart Codex. The script refuses to overwrite the saved state if the browser is still on an authentication page.

## Useful commands

Run these from the repository root. `generate` rewrites derived status files; use it only when intentionally rebuilding them, not as a Desktop sync command.

```powershell
& "$env:LOCALAPPDATA\TEST2\node\npm.cmd" run check
& "$env:LOCALAPPDATA\TEST2\node\npm.cmd" run check:guide
& "$env:LOCALAPPDATA\TEST2\node\npm.cmd" run check:guide-impact
& "$env:LOCALAPPDATA\TEST2\node\npm.cmd" run check:guide-update
& "$env:LOCALAPPDATA\TEST2\node\npm.cmd" run generate
```

GitHub Actions runs the Node publisher/status/criteria/Jira regression tests and Python report/guide tests on relevant code changes. For local publisher regression tests, set `TEST2_GIT` to a Git executable first; the tests use a disposable local remote, not the live GitHub repository.

## Coordinator publication recovery

### Import freshness and missing Jira tickets

Controlled tester-quality follow-up is tracked in [the verification checklist](docs/qa-verification-2026-10-23.md). Its temporary config/qa-verification-batch.json releases at most two audited tickets and holds the others at the bundler gate; it does not change attempt limits. Retire this temporary hold explicitly after verification, not by silently releasing all tickets. New test/review handoffs require per-assertion coverageChecks, validated structurally by the publisher; independent review must still check semantic completeness and actual visible evidence.

After sleep/restart, the hidden publisher reconciles an existing import request with its exact GitHub run before timing it out; it never treats an old success as fresh proof. The coordinator reuses that correlation ID, requests new proof when stale, and permits one replacement for a retryable timeout per invocation. Explicit workflow failures, identity mismatches and authentication/permission errors still stop for action. An unavailable publisher or unresolved replacement remains a bounded blocker, not an endless retry. None of this resets ticket testing cycles or attempts.

GitHub scheduled events may be delayed or dropped. The coordinator therefore writes an ignored refresh request with `node scripts/jira-import-refresh.mjs --request` at startup, reusing pending work or verified success within the five-minute freshness window. The existing hidden publisher services it once per normal tick, reuses Desktop's existing GitHub authentication without a sign-in window, and dispatches the importer with a unique request identifier. No extra AI worker, Jira credential, scheduled task or self-hosted runner is needed. Before reporting an empty queue, the coordinator requires successful import proof no older than five minutes and reads the queue again from GitHub. A successful no-change import is valid even if `status/handoffs.json` has an older `generatedAt`.

Use `node scripts/jira-import-refresh.mjs --status` in the Desktop checkout to inspect progress. A dispatch acknowledgement, queued run, failed import or timeout never counts as success. Lost dispatch responses are correlated by the unique workflow run name rather than dispatched repeatedly. Failures stay in the ignored request file and the normal publisher log; they do not alter tester retries or stop publication of unrelated outputs. If refresh is blocked, check the referenced importer run and publisher authentication, then request a new refresh after correcting the cause.

For a new machine, keep the existing publisher and Desktop sync tasks running and verify GitHub authentication. Dispatch requires a classic/OAuth token with `repo` access or a fine-grained token with repository **Actions: write** permission; Git push permission alone does not prove this. The task reuses the configured credential helper, or an already configured `GH_TOKEN`/`GITHUB_TOKEN` environment variable; never put tokens in the repository or chat. For another repository, update `config/jira-import-refresh.json` (`repository`, `branch`, `workflow`). Its default freshness limit is five minutes and its timeout is fifteen minutes. The canonical coordinator brief contains the full gate and the credential-free sandbox fallback. The coordinator launch prompt above stays unchanged.

Coordinator recovery checks publication before child-chat availability. If a tester chat cannot be looked up but its exact attempt history is remote and its old handoff has advanced, the coordinator retires that bookkeeping and proceeds to review. `node scripts/reconcile-coordinator-tests.mjs --apply` performs this check from a freshly fetched remote snapshot, backs up the local run-state file, and leaves unresolved tasks and all ticket status fields untouched. A failed task lookup alone must never trigger a duplicate tester.

No active tester entries means no Git subprocess is needed. If the sandbox denies Git spawning, the coordinator uses its GitHub connector to collect commit-pinned queue/history data and successful bundler confirmation, then runs the helper with `--snapshot .agent-staging/coordinator-recovery-snapshot.json --apply`. The snapshot must be complete and less than five minutes old. This fallback does not weaken publication checks or require broader machine permissions; its exact schema and procedure are in the coordinator brief.

## User guide updater

Guide authoring must supply `screenshotCaptions`, one caption per verified screenshot in the same order, describing its actual visible state. The publisher rejects missing or incomplete captions. Historical records without captions remain buildable using neutral screenshot identifiers, never guessed step-to-picture mappings.

New guide instructions describe user goals, not mandatory QA cleanup. The authoring brief explains how to turn test evidence into useful instructions; the publisher rejects explicit test bookkeeping, evidence capture, and recorded-initial-state restoration rituals. Legitimate undo and reset-to-default actions remain permitted. Existing published guide sections are not automatically rewritten by this policy change.

The guide updater runs after a **Passed** evidence review and verified PDF. The impact worker compares the ticket with the relevant guide section. Only `update_required` creates an authoring handoff. The author supplies instructions and screenshot paths from the ticket's reviewed evidence, together with the exact private section ID and revision hash. The publisher builds and verifies a private candidate before installing it. GitHub receives completion and impact receipts with operational metadata only. The public repository's older guide assets are historical.

The generated next-action field follows queued guide work: it names the impact-assessment or authoring handoff instead of saying only `QA review complete`. The successful QA outcome remains Passed while those downstream guide stages are pending.

On the publisher PC, copy the approved indexed V1 Word guide to `%LOCALAPPDATA%\TEST2\private-guide\Metricell Platform User Guide.docx`. On a replacement PC, transfer the current private living guide to that location with the same account that runs the publisher. Keep the file outside the Git checkout. The current guide carries its section markers, figure bookmarks and completed update identities. Validate the plan with:

```powershell
& "$env:LOCALAPPDATA\TEST2\node\node.exe" .\scripts\check-user-guide-plan.mjs
```

If guide build or verification fails, the staged worker output remains for retry and no partial guide update is pushed. The PDF is a temporary verification artifact, not the published guide. Keep the local LibreOffice renderer described above installed on the publisher PC, or set `TEST2_SOFFICE` to its `soffice.exe` path.

To list the headings and read a single section locally:

```powershell
$reportPython = if ($env:TEST2_PYTHON) { $env:TEST2_PYTHON } else { "$env:USERPROFILE\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe" }
& $reportPython .\scripts\private-user-guide.py list
& $reportPython .\scripts\private-user-guide.py section gis.workspace.zoom
```

The builder adds yellow instructions and image panels in the chosen section, then refreshes numbers and links across the guide. The installed guide also records the exact update identity so retries cannot duplicate the content. The publisher keeps the previous verified private Word file next to the active copy for recovery.

### Editorial integration

The [guide builder contract](docs/user-guide-builder-contract.md) defines section placement, caption numbering and figure links. Workers supply caption text and local screenshot references. The builder assigns the final figure numbers across the document.

Private mode uses exact section markers. The `editorial.sectionRoutes` and retirement settings describe the legacy public builder.

`editorial.retiredUpdates` records explicitly consolidated duplicate sections, their replacement ticket and the editorial reason. This is not an automatic similarity-based deletion: historical ticket records, reports and original screenshots remain stored. Retired sections cannot be recreated by rebuilding old ticket records. Removed screenshot relationships are pruned from the Word package, while cover/header artwork and remaining images are preserved. Screenshots and captions stay together; pictures are not shrunk to reduce page count.

Optional `editorial.captionOverrides` corrects known historical caption-to-image mismatches without changing the original ticket records. Each override must describe every screenshot in its block in order. `restartBaselineNumbering` restarts each baseline procedure at 1 while preserving instruction text. Short generated introductions and instructions stay with their first illustration.

The impact assessor compares the delivered user task with the current index and relevant indexed instructions. Another test of already documented behaviour is `not_needed`; a material instruction change amends the existing block. The example baseline is still illustrative, not a claim that every described module has been tested. Editorial decisions are maintained in configuration, not hidden in chat history.

### Ticket-driven guide decisions

Only tickets with a completed, **Passed** evidence review can be assessed for user-guide impact. Failed, blocked, unreviewed, and report-less tickets never enter this stage. The short assessor records either `not_needed` or `update_required`. For `update_required`, a compact authoring worker reuses only the ticket’s verified PNG evidence and writes a proposed section title, ordered user steps, and the source screenshots to `tickets/<KEY>/guide-update.json`. The deterministic Word builder then applies these approved inputs to the living guide, keeping the insertion marker for the next update.

This behaviour is deliberately easy to change without code: edit `config/user-guide-impact-policy.json`, then validate it before starting the coordinator:

```powershell
& "$env:LOCALAPPDATA\TEST2\node\node.exe" .\scripts\check-user-guide-impact-policy.mjs
& "$env:LOCALAPPDATA\TEST2\node\node.exe" .\scripts\check-user-guide-update-policy.mjs
```

Do not set `onlyForPassedEvidenceReviews` to `false`: validation rejects it so the guide remains based on verified delivered behaviour.

## Key folders

- `.github/workflows/`: import, validation, and status generation.
- `tickets/`: Jira snapshots and per-ticket QA records.
- `status/`: generated dashboard data and Codex handoffs.
- `docs/briefs/`: complete worker and coordinator instructions.
- `scripts/`: deterministic import, generation, validation, and publishing code.

## Boundaries and known limitations

Do not upload credentials or authentication state. Do not change Jira from this repository. Do not change `criteria.md` during testing. Do not claim Passed without direct evidence. Keep the original GitHub report concise and record actual tester `steps_taken`.

Current importer limitation: it requires a complete Jira search response (the workflow requests at most 100 issues). If Jira has more than 100 matching issues, import fails rather than silently importing a partial set. Done or absent tickets are retained under `archive/tickets/`, including their QA history and reports; the active tracker reads only `tickets/`.

- Machine migration requires the local runtimes, saved private browser state, document renderers, GitHub access and hidden tasks. Update the saved project ID in the coordinator brief for the destination Codex project; copying Git files alone does not transfer these capabilities.
- The current implementation contains TEST2 ticket-key and V4 development-host assumptions. Changing the Jira repository variable alone is not a complete migration to another production platform.
- Scheduled tasks use the signed-in Windows user's session. Battery operation is supported, but a powered-off/asleep/logged-out host cannot execute local work. GitHub schedule timing is not guaranteed; the import freshness gate compensates for delayed scheduled imports.
- The coordinator lock uses a 15-minute age threshold, not a distributed lease. Long or overlapping coordinator runs still require care; runtime reconciliation does not prove an unobservable worker has stopped.
- Guide amendments replace exact generated sections. Known duplicate updates are explicitly retired and retained sections are routed beside their chapters; this is not a semantic merge engine for arbitrary manual content. New baseline chapters or deployment terminology may need route configuration and editorial review.
- `docs/briefs/user-guide-capture.md` describes an optional standalone section capture, not an active coordinator/publisher stage. The active guide pipeline reuses passed ticket screenshots.
- Raw screenshots and login state stay local, but published PDFs embed selected screenshots. Repository access therefore governs report data visibility; a public repository does not make embedded test data private. Never publish production-sensitive evidence without an appropriate access review.

## Review and maintenance

Canonical operating rules are in `docs/briefs/`; installers and deterministic scripts are in `scripts/`; configurable policies are in `config/`. Keep launch messages minimal and change the canonical brief rather than layering instructions into coordinator chats.

After changing a brief, check its required output fields and publication gates against the publisher and bundler contracts. CI validates prompt contracts and runs the existing regression suite. Those checks catch accidental contract drift, not every model interpretation or browser failure; a representative end-to-end run remains necessary after material prompt changes.

### Developer handover

| Source | Authority and change owner |
| --- | --- |
| Jira | Requirements and Jira lifecycle; importer reads it, this pipeline does not edit it |
| `tickets/`, `archive/tickets/` and remote attempt history | Durable published QA inputs/outputs; publisher writes selected ticket artifacts |
| `status/` and generated ticket projections | Rebuildable views owned by Status Bundler; never hand-edit to force progress |
| `.agent-staging/` | Ignored local outbox, lock and run bookkeeping; not evidence of remote publication |
| Private evidence and auth folders | Original PNGs and browser session; migrate securely, never commit credentials |
| Tracker site | Presentation of published state; not a workflow authority |

Policies are intentionally separate from prompts and code. `config/jira-import-refresh.json` selects import dispatch/freshness; `config/test2-publisher-task.json` selects task registration settings; `config/user-guide-impact-policy.json` controls passed-only guide decisions; `config/user-guide-update-policy.json` controls update validation; `config/user-guide-plan.json` owns document paths, highlighting and editorial placement. Use the matching validators after changing configuration. Retry eligibility is implemented in `scripts/test-result-policy.mjs` and `scripts/generate-status.mjs`, not an editable policy file. The coordinator's saved project ID is machine-specific and must match the destination project.

Before handover, run the complete regression workflow, verify background tasks and unattended GitHub access, exercise the MCP browser check, and put one representative ticket through import, criteria, testing, review/PDF and guide impact. Confirm exact remote output, successful bundling and an advanced/empty live queue—not just completed chats. Use the recovery table in [publisher operations](docs/publisher-operations.md) for faults; do not reset retries or discard output to conceal them.

The **static Playwright updater proposal is archived**. It proposed turning suitable, passed Jira acceptance criteria into maintainable Playwright regression checks and feeding them into the existing static suites. TEST2 has no coordinator stage or job for this proposal. The separately maintained static Playwright suites and the browser automation used for dynamic ticket testing continue in their existing workflows. If the proposal is reopened, start with one reviewed regression check and validate it in the static deployment pipeline before adding automatic updates.

GitLab migration requires replacing GitHub workflow dispatch, connector reads and publication verification. For production, review repository visibility, data handling, account permissions and always-on host operation before reusing this test deployment.


## Credit economy

New workers reduce orchestration overhead while preserving source requirements and evidence checks:

- The [coordinator brief](docs/briefs/coordinator.md#child-task-creation-and-models) defines the model and reasoning effort for each new worker.
- The coordinator uses cursor-based, batched waits and caches immutable inputs within a stage. Import requests reuse pending work or verified success no older than five minutes; they do not force another Actions run on every resume. Exact remote run verification and completion freshness still apply.
- `node scripts/coordinator-observation.mjs --previous <lastDigest>` returns only changed local progress counts. Omit `--previous` on first use and retain its digest in ignored run state. It reads local bookkeeping without changing files or contacting services. Missing/unreadable state fails explicitly. These hints never establish liveness, publication, queue completion or lease expiry.
- Criteria keep coherent field lists together, with every field checked explicitly. Testing follows the source scope rather than expanding a one-column assertion into every-column regression. Required branches and independent starting conditions remain separate.
- Capture the criterion's own launcher initial, decisive final and required comparisons. Avoid pictures of routine setup steps and repeated inspection of images already checked. Unique filenames, sealing, independent review and PDF image verification remain mandatory.

These rules apply on the next stage/invocation; do not interrupt active browser work to apply them. They reduce unnecessary work, not the acceptance standard. No percentage credit saving is claimed: compare actual account usage and completed-run quality before considering a cheaper tester/reviewer model. Never add a new retry or reset a cycle solely to measure cost.

CSV/API/DOM verification can travel with a result as `supportingEvidence` references. Workers stage only explicit criterion-owned CSV/JSON files under their private `supporting/` folder; the publisher checks SHA-256, size and ownership before copying them to the selected private evidence cycle/attempt. Raw exports and responses are not pushed to GitHub. Reviewers may inspect those exact hash-matched files, so a valid CSV export does not fail merely because its bytes cannot be proved by a screenshot. UI screenshots and all existing publication gates remain required. Generic failed-load simulations may use a documented standard HTTP failure; empty-success/no-data simulations still require the real project response contract.

For map completeness checks, first choose a small genuine scope permitted by the ticket, then reconcile every returned aggregate/member with normal selection and save the raw private proof. One fully reconciled record is valid; a representative click from a larger unchecked set is not. Never narrow a scope fixed by the source. Numeric colour checks need the real plotted marker, identity and KPI association, not a legend or notes alone. These plans avoid expensive country-wide sampling followed by an avoidable Unverified result.

Evidence-review identities now include a deterministic fingerprint of the selected results, criteria and testing context. An authorised evidence correction receives fresh review work without resetting the testing cycle or consuming a tester attempt; unchanged inputs keep the same identity and the normal one-replacement limit. The publisher rejects a review if its source evidence changed, including before Status Bundler has updated the queue. This avoids both stale reports and repeated-review replacement blockers.

## Repository-backed QA skills

The package contains `metricell-criteria-check`, `metricell-evidence-review` and `metricell-qa-suite` under [skills](skills). The first two operate existing live handoffs; the suite skill routes work to existing components. Canonical instructions remain in [docs/briefs](docs/briefs). Existing coordinator messages continue to work unchanged; installing skills does not require rerunning completed work.

To install on a PC, open PowerShell **in this repository checkout** and run:

```powershell
$qaSkillsHome = Join-Path $env:USERPROFILE '.codex/skills'
New-Item -ItemType Directory -Force -Path $qaSkillsHome | Out-Null
Copy-Item -Path './skills/metricell-*' -Destination $qaSkillsHome -Recurse -Force
```

If you use a custom `CODEX_HOME`, use its `skills` directory instead. Start a new chat if needed to reload skills. Run from the QA project checkout, for example `$metricell-criteria-check` or `$metricell-evidence-review` with the exact handoff ID and ticket. The installed skill needs the checkout path and live repository connector; it is not a standalone test runner. Recopy these three folders after pulling skill updates; Desktop Git sync updates the checkout, not installed skill copies.

[config/qa-skill-binding.json](config/qa-skill-binding.json) records the repository, target, source-project restrictions and role mappings. **It is descriptive, not runtime configuration:** changing its target does not migrate the engine. Existing TEST2 ticket-key assumptions, Windows tasks/evidence paths, GitHub publishing/CI and the coordinator's local project ID still need adapters and verification before another deployment. See the [component map](skills/metricell-qa-suite/references/component-map.md). No credentials or private evidence belong in the package.

The reviewer loads map/data, interaction and simulated-state proof rules only when source or evidence requires them; the tester similarly loads simulation instructions for exception-state criteria. Complete source coverage, exact-attempt identity, independent outcomes and publication gates remain mandatory. The reviewer no longer reads an older report as a default input. This reduces default instruction context; live credit savings have not been measured. Models and retry policy are unchanged.

Validate routing and existing contracts with:

```powershell
node --test scripts/qa-skills.test.mjs scripts/brief-contracts.test.mjs
```

GitHub regression CI runs these checks too. GitLab runner integration for the existing static suites is separate work.

Further context savings: coordinator import/publication recovery and tester execution-host recovery are linked procedures loaded on the corresponding interruption. Normal ownership, freshness, checkpoint and publication gates stay in the main briefs. Reviewers keep a compact assessment while inspecting all required evidence and reopen unchanged images only to resolve a specific proof question. These changes reduce instruction and repeated-read overhead; they do not reduce acceptance coverage or demonstrate a measured credit saving.

### Automatic local token measurement

Each invocation of the existing hidden publisher makes a best-effort token-counter collection. It uses no model calls, new scheduled task or external telemetry service. A collector error never prevents publication. The installed publisher task must be running for automatic refresh; manual refresh is `node scripts/qa-token-usage.mjs` from this checkout.

Read `.agent-staging/usage/summary.md` for role totals, or `summary.json` for exact thread/handoff/ticket counters. These files and the counter-only cache/worker registry are local and ignored by Git. No chat text, screenshots, session credentials or raw logs are copied into the report or uploaded. Collection reads bounded metadata/counter windows from local Codex JSONL files; unchanged files use the cache. Files themselves remain untouched.

The collector recognises explicit canonical-brief launches, incoming desktop `codex_delegation` launch records and child IDs observed in coordinator run state. It verifies the role/handoff identity, normalises Windows long-path prefixes and excludes guardian/approval-helper chats rather than treating their quoted QA instructions as worker launches. It restricts collection to this checkout; the normal `Test2-github` installation also includes its sibling `Test2` project. For another layout set `TEST2_USAGE_PROJECT_ROOTS` to exact project directories separated by the platform path separator (`;` on Windows). Session files are read under `CODEX_HOME/sessions`, defaulting to the current user's `.codex/sessions`. Set `TEST2_USAGE_DISABLED=1` to disable collection without affecting publishing.

Coverage is explicitly partial. On first installation, the collector makes one bounded discovery of up to 90 days of session-start directories. Later checks discover new sessions from the last 14 UTC days and revisit known workers even if their chats started earlier. A private `ledger.json` retains one last-known cumulative record per exact worker; aging or removal of its log does not erase measured history. Missing/reset counters retain the previous valid measurement as historical data, with the collection problem recorded. Changed project/source roots start a separate ledger scope. Remote, archived, unrecognised and mixed-handoff chats are not counted; parented chats are measured only when exact-thread `token_usage_record.thread_token_usage` counters establish their own usage. Copied parent records are never counted for a child. The latest cumulative counters are counted once per thread, including after repeated collector runs. Cached input is part of input and reasoning is part of output: neither is added twice. Model metadata is only the last observed model, not a per-model billing breakdown. Tokens are **not** an exact measure of ChatGPT subscription allowance or money. Use comparable completed handoffs, model settings and coverage when assessing savings.

The local log format is an implementation detail; if Codex changes it, the collector may need updating. Official usage notifications and token telemetry are documented in [Codex App Server](https://learn.chatgpt.com/docs/app-server) and [Advanced Configuration](https://learn.chatgpt.com/docs/config-file/config-advanced). Regression checks: `node --test scripts/qa-token-usage.test.mjs`.

Ticket pages also show **Token usage** from `status/token-usage.json`: retained measured worker totals by role, separate uncached/cached input, output and known unavailable chats. Missing counters display **Not yet measured**, never a zero cost. Collector-check time (rounded to its UTC hour) and latest measured activity are separate. A scan with no attributable workers still updates collection health; it does not claim zero usage. Previously published aggregates that lack private worker identities remain explicitly historical and separate from newer counters, because overlap cannot be proved. They are never added to the new ledger total. Coordinator overhead is not arbitrarily allocated to tickets. This is token usage, not a currency or subscription-credit estimate.

The tracker loads by route: dashboard/API lists read the compact status summary (including report availability), a ticket page reads only that ticket's files/history, and document downloads stream only the requested file. Each request verifies the current GitHub main commit; small immutable JSON/blob reads are cached by commit or SHA, with bounded memory. A failed live access check never serves cached data as fresh. Resource listings do not load ticket bodies. No second status database is introduced.

The existing publisher publishes this sanitised projection from a separate clean worktree only when it has no staged QA output to process, at most once per 15 minutes. Unchanged counters and health create no commit within the same UTC hour; the hourly collection heartbeat can create one idle commit even without new measurements. Only allowlisted ticket keys, roles, counters and measurement metadata are published: raw logs, thread IDs, handoff IDs, model details, paths and credentials stay local. Usage-only commits do not trigger Status Bundler or regression Actions. Set `TEST2_USAGE_SITE_DISABLED=1` to disable these optional site updates. Measurement/publication failures never change QA outcomes, consume attempts, block reports or dispatch workers. The tracker reads the optional file with its normal GitHub snapshot; missing/malformed usage does not hide ticket status or reports. Collection and projection use ordinary code and make no model/API inference calls, so running the monitor itself consumes **zero model tokens**.

## Guide writing and presentation

Generated updates follow [the user guide editorial standard](docs/user-guide-editorial-standard.md): task-based headings, numbered actions, optional supporting bullet notes, selected reviewed screenshots and yellow highlighting. The builder bounds screenshot width and height and keeps captions with images. The separately prepared full-platform indexed guide is a local review draft; it has not replaced the live baseline or activated baseline-section amendments.

Each update also requires a whole-document consistency sweep. The author checks related wording across the current guide; the builder scans every paragraph, including tables, links, text boxes and header/footer stories, for documentation caveats and broken internal or numbered-section references. New issues stop the build before the changed Word content is saved. Before installing a private candidate, the verifier checks instruction order, yellow highlighting, the exact screenshot under each caption and the figure links from those instructions. It also checks that the approved instructions and screenshots survived PDF rendering. Existing findings are reported as `user_guide_consistency_scanned` in the publisher log and need a scoped editorial amendment; the renderer never deletes manual wording automatically. The scan itself uses no model tokens and does not establish semantic agreement or product correctness. Documentation gaps and test history belong in supporting records, while reader sections contain the task and only necessary usage qualifications.
