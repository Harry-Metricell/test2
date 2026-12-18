# TEST2-96 Evidence Review

- **Ticket:** TEST2-96 — Add Beacon Status Map Legend
- **QA status:** Evidence Reviewed
- **Overall outcome:** Passed
- **Evidence reviewed:** Cycle 001 · Attempt 001
- **Report:** [Evidence report](report.pdf)
- **Editable report:** [Download Word (.docx)](report.docx)

## Criterion results

1. **Passed:** Given the Beacon map is displayed, when the map finishes loading, then a visible legend shows Operational, Warning, Alarming, and Disabled with their green, yellow, red, and grey marker representations.
   - The map loaded with a visible legend showing Operational in green, Warning in yellow, Alarming in red and Disabled in grey.
2. **Passed:** Given a user compares the legend with a Beacon marker, side-panel status indicator, or cluster, when they represent the same status, then the label and colour mapping are consistent.
   - The green Operational side-panel indicator matched the legend in both label and colour. This comparison covered the visible Operational status.
3. **Passed:** Given one or more status filters are applied, when a status is hidden from the map, then the full legend remains visible to explain the possible marker statuses.
   - Filtering out Operational removed its map marker. The full legend remained visible with all four statuses.
4. **Passed:** Given a user cannot distinguish colours, when they view the legend, then each status is identifiable by its text label as well as colour.
   - All four entries could be identified by their text labels alongside the colour swatches.
5. **Passed:** Given the map is used at supported viewport sizes, when the legend is displayed, then it does not prevent normal map navigation or point selection.
   - Map navigation and point selection accepted by manual review. The screenshots show the map scale changing from 50 m to 100 m while the legend remains visible.

**Review summary:** All five Jira acceptance criteria passed. The legend displayed the required labels and colours and remained visible when points were filtered. The report distinguishes the observed Operational comparison and the manual acceptance for map interaction.
