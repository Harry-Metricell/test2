# TEST2-97 Evidence Review

- **Ticket:** TEST2-97 — Sort Beacon List
- **QA status:** Evidence Reviewed
- **Overall outcome:** Unverified
- **Evidence reviewed:** attempt-001
- **Report:** [Evidence report](report.pdf)
- **Editable report:** [Download Word (.docx)](report.docx)

## Criterion results

1. **Unverified:** Given the Beacon list loads with multiple Beacons across statuses and differing status-change times, when no order is chosen, then the list is ordered Alarming, Warning, Operational, Disabled, with the most recently changed Beacon first within each status.
   - criterion-1-final-641a81a2-9721-47be-b8da-edba92eb2f27.png shows the GIS Beacons side panel with Status selected and visible Operational rows ordered by last status change from 23 Mar 2025 00:20 to 22 Mar 2025 17:05 to 19 Mar 2025 10:30. The two initial captures show the Launcher. The evidence does not show the four status groups in list order or the within-status sort beyond the visible Operational sample.
2. **Unverified:** Given Beacons have differing connection times, when the user selects Last Connection Time and the list updates, then the Beacons are ordered with the most recent connection first.
   - criterion-2-final-99e02401-5c99-4ac2-baec-d70d894f9bcd.png shows Last Connection Time selected and visible rows descending from 13:25 to 13:20 to 12:08 on 25 Mar 2025. The initial capture shows the Launcher. Lower list entries and their connection times were not captured.
3. **Unverified:** Given Beacons have differing status-change times, when the user selects Last Status Change and the list updates, then the Beacons are ordered with the most recent status change first.
   - criterion-3-final-180f3b88-f498-4896-a013-2623a08cc72d.png shows Last Status Change selected and the visible dated rows descending from 25 Mar 2025 02:55 to 24 Mar 2025 15:41 to 23 Mar 2025 00:20. The initial capture shows the Launcher. Lower list entries and their status-change timestamps were not captured.
4. **Unverified:** Given Beacon names can be compared alphabetically, when the user selects Name (A–Z) or Name (Z–A) and the list updates, then the names are ordered alphabetically in the selected direction.
   - criterion-4-ascending-6ce53e5e-a4b9-4cf9-b3b3-bd4ba39b1310.png and criterion-4-final-c275123c-35ff-498e-a356-0b7b100fa63a.png show the respective Name (A–Z) and Name (Z–A) selections and visible rows in the expected direction. The initial capture shows the Launcher. The full Beacon ordering in either direction is unverified because the remaining list entries are outside the captured viewport.
5. **Unverified:** Given a name search or group/profile filter is active, when the user changes the order, then only the currently matching Beacons are reordered.
   - criterion-5-baseline-027ec4a6-f619-40e1-8a3e-3dfaa3ba859b.png and criterion-5-final-9f1c84a1-af5d-4e59-b10f-50883a3b7aee.png show the Beacon search term 447 in both states and visible matching rows changing order from Status to Name (Z–A). No known excluded Beacon or complete matching set was established. The group/profile filter branch was not exercised.
6. **Unverified:** Given the map view, active filters, and favourite states are established, when the user changes the order and the list updates, then the map view, active filters, and favourite states remain unchanged.
   - criterion-6-baseline-b820b0dc-d663-4023-8af6-60242ec57c59.png and criterion-6-final-81d43c04-b328-407a-835e-a045f15dc218.png show the same visible geographic extent and 50 km scale, with search 447 held while the list changes from Status to Name (Z–A). The captures do not show the full group/profile filter configuration. Favourites (0) and hollow stars are visible in both states, but the search-scoped captures do not establish favourite identities across the list. Separate observation from the issue description: the plotted Metricell HQ marker near London appears larger in the final frame. The captures do not establish the cause or persistence of the size difference. Report behaviour was not exercised.

**Review summary:** The GIS Beacons side panel was exercised for cycle-001 attempt-001. The evidence did not establish complete sort ordering, group/profile-filter sorting or preservation of the full filter and favourite states.
