# TEST2-94 Evidence Review

- **Ticket:** TEST2-94 — Search Beacon List
- **QA status:** Evidence Reviewed
- **Overall outcome:** Unverified
- **Evidence reviewed:** attempt-001
- **Report:** [Evidence report](report.pdf)
- **Editable report:** [Download Word (.docx)](report.docx)

## Criterion results

1. **Unverified:** Given the Beacon side-panel list has loaded, when a user enters text in the name search field, then only currently available Beacons whose names contain the entered text are displayed, with matching independent of letter casing and without requiring the full name.
   - In criterion-1-baseline-17cea303-c829-4aab-be8c-99745fe30284.png the unsearched Beacons panel shows multiple cards. In criterion-1-final-06d0b456-3138-4d16-87ee-18125eef3cf5.png the mixed-case partial query “pItT” leaves a single matching card and excludes the visible nonmatches. The baseline ends partway through the list, so all available names could not be reconciled with the result. The screenshots establish the visible filtering behaviour. No request or implementation evidence establishes where the filtering runs.
2. **Passed:** Given the currently available Beacon list contains no name matching the entered search text, when the search is applied, then no Beacon cards are displayed and the search field remains usable.
   - In criterion-2-no-match-ea722ac0-d331-49b0-a15d-de93f1021c84.png the Beacons panel says “No Beacons match your search” and displays no cards. In criterion-2-final-b3658a1f-ec37-4a05-b607-d2c091c26e18.png replacing the query with “pitt” returns the matching card, showing the search field remained usable.
3. **Unverified:** Given a search is applied to the Beacon side-panel list, when the user clears the search text and the list refreshes, then all currently available Beacons are displayed again.
   - In criterion-3-baseline-02b37862-058d-45ba-9591-a7067631c741.png the Beacon list is unsearched. In criterion-3-searched-5fa2b485-4ada-4031-8cfa-983e31ba8594.png “pitt” narrows it to one card. In criterion-3-final-1a25fc2a-372b-408c-bc66-4bfca6b7a63d.png the field is empty and the same visible top cards return in the same order. The list continues below the captured area, so the evidence cannot establish restoration of every available Beacon.
4. **Unverified:** Given the Beacon side-panel list has loaded with its current map view, active group/profile/status filters, list sorting and favourites, when the user searches by name and results are displayed, then the map markers, active filters, list sorting and favourites remain unchanged.
   - The map extent and zoom match in criterion-4-baseline-00f269d1-8aee-453a-8388-1975e44d4ce3.png and criterion-4-final-507a83c0-8740-481f-bc2e-218765c3977a.png, and favourites remain at zero. The Status sort setting persists, but the single returned card cannot establish that ordering is preserved across multiple results. Neither image identifies any plotted Beacon markers or shows the selected group, profile or status filter values. The converted checklist also omits the source requirement to preserve report behaviour. This attempt contains no report comparison.

**Review summary:** Reviewed the selected GIS Beacons attempt. Complete list reconciliation, client-side execution, marker and filter preservation, and ordering across multiple results remain unverified. The converted checklist omits the source requirement to preserve report behaviour, and the attempt does not exercise reports.
