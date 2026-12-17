# TEST2-94 Evidence Review

- **Ticket:** TEST2-94 — Search Beacon List
- **QA status:** Evidence Reviewed
- **Overall outcome:** Passed
- **Evidence reviewed:** attempt-002
- **Report:** [Evidence report](report.pdf)
- **Editable report:** [Download Word (.docx)](report.docx)

## Criterion results

1. **Passed:** Given the Beacon side-panel list has loaded, when a user enters text in the name search field, then only currently available Beacons whose names contain the entered text are displayed, with matching independent of letter casing and without requiring the full name.
   - The GIS Beacons side panel shows a single card whose name contains the mixed-case partial query. The hash-verified DOM inventories reconcile the one returned card against all 13 mounted baseline cards and exclude the other 12. Decisive captures are criterion-1-complete-list-before-159808bc-b03f-4395-80dd-ed294c011515.png, criterion-1-final-ae422a09-68de-41a7-9e8e-8770754d45f1.png. The evidence establishes visible list filtering. A passive request log was unavailable for checking whether typing reloaded the list.
2. **Passed:** Given the currently available Beacon list contains no name matching the entered search text, when the search is applied, then no Beacon cards are displayed and the search field remains usable.
   - The unmatched query shows “No Beacons match your search” with zero cards. The same field accepts a replacement query and displays a matching card. Decisive captures are criterion-2-empty-state-d75a6bea-d93e-4935-bd47-9acbdad73e69.png, criterion-2-final-d13cf199-4ee7-4ad0-b232-601555ad8623.png.
3. **Passed:** Given a search is applied to the Beacon side-panel list, when the user clears the search text and the list refreshes, then all currently available Beacons are displayed again.
   - The baseline list narrows to one card while the query is present. Clearing the field restores the visible baseline, and the hash-verified DOM inventories independently reconcile all 13 mounted card identities in the same order. Decisive captures are criterion-3-baseline-e9fb92ab-0cd0-4ca4-90e5-51ddda00f2a9.png, criterion-3-searched-d132cb3e-6dbb-4ea3-a660-cfd4d4753468.png, criterion-3-final-31113f9b-d258-4073-83f0-76021e8c3f37.png.
4. **Passed:** Given the Beacon side-panel list has loaded with its current map view, active group/profile/status filters, list sorting and favourites, when the user searches by name and results are displayed, then the map extent, zoom, markers, active filters, list sorting and favourites remain unchanged.
   - The centred baseline and searched state show the same map extent and 50 m scale, with the plotted marker in the same place even though its card is excluded. Both Configure Beacons captures show All groups and All profiles, with Operational, Warning and Alarming selected and Disabled excluded. Status sorting and the empty Favourites state are preserved. The hash-verified ordered inventories place both search results in their original relative order. Decisive captures are criterion-4-filters-active-before-db60dfc6-fcf2-45b9-a1ad-49f91e221ba8.png, criterion-4-centred-before-99a025a8-0c49-438f-b16b-8b79fbdb9122.png, criterion-4-markers-after-25b56d8b-c9d0-41d8-aace-ada7d92ac235.png, criterion-4-filters-after-a32ca49c-7a5e-434d-881e-2f7bea332b4c.png, criterion-4-final-871afcf2-e749-4ef2-8ae9-045ce409c99b.png.
5. **Passed:** Given a Beacon can be opened in its report from the GIS map, when the user searches the Beacon side-panel list by name, then the search does not open a report and the existing report action still opens the report for the same Beacon.
   - The baseline report and the report reopened from the original map marker show the same Beacon identity, Overview view, date controls and view selector. The intermediate capture shows the new name query and matching card with the report closed and the original marker still available. The comparison covers report opening and selection. Decisive captures are criterion-5-baseline-report-6368ddfd-394a-4f3a-84ab-b861d8400c59.png, criterion-5-search-no-report-d52f432c-6ed6-463a-96f3-f5a4f9409da0.png, criterion-5-final-5de18872-ad1a-493c-b105-25fc0796a907.png.

**Review summary:** Independent review of the GIS Beacons layer reconciled the criterion-owned screenshots and hash-verified supporting observations for cycle-001 attempt-002.
