# SharePoint guide handoff

Use the publisher's Python from the Desktop checkout:

```powershell
$guidePython = if ($env:TEST2_PYTHON) { $env:TEST2_PYTHON } else { "$env:USERPROFILE\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe" }
& $guidePython scripts/sharepoint-guide-export.py prepare
```

Allow the exporter up to ten minutes to paginate and verify the Word document. `unchanged` and `not_configured` need no SharePoint calls. For `ready`, verify that the exact GitHub guide-update receipt matches the returned ticket, cycle, handoff ID, and version. The pending record was written by the publisher after GitHub read-back. Use only the validated export path, never the private working guide.

1. Discover the SharePoint connector. Use its drive-item read and exact-file update actions with the returned drive and item IDs. Confirm the existing item is a Word file named `Metricell Platform User Guide.docx`, parent folder ID matches, and content tag equals the recorded tag. If the connector is inaccessible or the item or tag changed, report the precise blocker and leave the pending work intact. A changed tag could be a colleague's edit or an unconfirmed prior upload. Do not upload to another file or reset the tag.
2. Replace the same item using `update_file_exact` and the returned verified local file path. Read back the item. Require the same item ID, drive ID, folder ID, name, and a new content tag matching the upload result. Leave the file pending on an ambiguous response. Never create another SharePoint file or change permissions.
3. Record the verified result using `sharepoint-guide-export.py confirm --item-id <itemId> --source-sha256 <sourceSha256> --previous-tag <original-contentTag> --content-tag <new-contentTag>`. Pass content tags as single PowerShell arguments, including the literal double quotes. The confirmed source hash suppresses duplicate uploads. A newer verified private guide update supersedes an older unshared snapshot.

Report a SharePoint failure as pending independently of the successfully installed private guide and receipt. Never rerun the author to repair a SharePoint sync. Never write to Jira.
