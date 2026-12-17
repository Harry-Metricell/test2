# TEST2-96 Evidence Review

- **Ticket:** TEST2-96 — Add Beacon Status Map Legend
- **QA status:** Evidence Reviewed
- **Overall outcome:** Failed
- **Evidence reviewed:** attempt-001
- **Report:** [Evidence report](report.pdf)
- **Editable report:** [Download Word (.docx)](report.docx)

## Criterion results

1. **Failed:** When the Beacon map finishes loading, a persistent, non-interactive legend is visible with the four status labels and marker representations: Operational (green), Warning (yellow), Alarming (red), and Disabled (grey).
   - The settled GIS Beacons map shows Operational in green, Warning in yellow, Alarming in red, and Disabled in grey in criterion-1-before-6544e042-97e2-44d8-ba09-ad4f2a1fb020.png. In criterion-1-final-bdc43d02-8b8a-4a79-b9e2-6ad4f7c5c4c2.png the Operational eye is crossed out, the entry is dimmed, and the same map position no longer shows the green Beacon marker. This directly contradicts the non-interactive legend requirement. The legend stays visible across that filter action. Broader persistence during map use remains unverified by this criterion's captures.
2. **Unverified:** For each status represented by a Beacon map marker, side-panel status indicator, or cluster severity, the legend shows the same status label and colour mapping as that representation.
   - In criterion-2-final-25b355ce-5ccd-4dd8-821e-44bd7fa4447b.png, visible side-panel cards show green indicators and the text Operational, matching the legend. A green Beacon marker is visible, but the capture does not independently identify that plotted record's status. Warning, Alarming and Disabled comparisons and cluster severity lack matched representations. Full consistency across the three representation types remains unverified.
3. **Passed:** With one or more status filters applied and a status hidden from the map, the legend remains visible and continues to show all four statuses and their colours.
   - In criterion-3-before-92acb803-142b-496f-b5a2-8c757b6db810.png the green Beacon marker is visible with Operational enabled. In criterion-3-final-6673a3a6-fef2-4dc0-9efe-5a006d0730a6.png the Operational eye is crossed out and the marker is gone from the same map position. All four labelled colour swatches remain visible, with Operational dimmed but still recognisably green. This verifies legend visibility in the captured filtered state.
4. **Passed:** Each legend entry identifies its status by its text label as well as its colour.
   - In criterion-4-final-58e82665-abf9-4e3d-bb94-917d174cf362.png the Beacons legend displays readable Operational, Warning, Alarming and Disabled labels alongside their green, yellow, red and grey swatches. Each status can be identified from the text alone.
5. **Unverified:** At supported viewport sizes, the displayed legend does not prevent normal map navigation or point selection.
   - The map scale changes from 50 m in criterion-5-before-f5069279-f5bd-4a1a-a007-fd4678986819.png to 100 m in criterion-5-final-636a6458-8665-4d2c-9db5-6ee20579d332.png, with the legend visible at both zoom levels. This verifies zoom navigation at the captured 1440 × 900 viewport. The attempt supplies no normal point-selection sequence showing a selected Beacon and no other viewport capture. The source and checklist do not enumerate the supported viewport sizes, so full viewport coverage remains undefined and unverified.

**Review summary:** Reviewed the five source criteria against cycle-001 attempt-001 in the GIS Beacons layer. The Operational visibility control directly contradicts the non-interactive legend requirement. Complete status mapping, point selection and supported viewport coverage remain unverified.
