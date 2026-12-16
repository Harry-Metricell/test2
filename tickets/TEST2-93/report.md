# TEST2-93 Evidence Review

- **Ticket:** TEST2-93 — GIS: switch between base map styles
- **QA status:** Evidence Reviewed
- **Overall outcome:** Passed
- **Evidence reviewed:** attempt-002
- **Report:** [Evidence report](report.pdf)
- **Editable report:** [Download Word (.docx)](report.docx)

## Criterion results

1. **Passed:** In an ordinary map view in GIS, open the Map style control and verify that its chooser shows the current base map style and at least one alternative.
   - In criterion-1-final-f8777174-b92f-4626-8b9b-884e4180b7f8.png, the open Map style chooser overlays the ordinary single-map GIS view. The map icon is highlighted for the current Street style, and separate style buttons include the crescent icon for Dark.
2. **Passed:** Select an alternative style and verify that the visible base map changes while the location and zoom level remain the same, comparing recognisable map features or the scale bar before and after.
   - The unobscured Street baseline in criterion-2-baseline-map-9f372b91-7917-4dcc-9d22-b9afb0188771.png changes to the settled Dark rendering in criterion-2-final-996a5b89-8745-4a05-bfe2-042cd8c909c1.png, with the chooser closed. Trafalgar Square, St James’s Park and the Thames crossings stay in the same screen positions, and both captures show the same 200 m scale bar.
3. **Passed:** Select the original style and verify that the original base map is restored.
   - The sequence in criterion-3-baseline-map-e50d914c-2c7b-4d78-939a-a13d1a9af2fc.png, criterion-3-changed-map-7dae936d-c43d-477e-be59-6af98cfaf95b.png and criterion-3-final-fb50cc73-40be-49b9-abf9-7b349bac71ca.png shows the original Street rendering, the Dark rendering and the restored Street rendering. The original road, park and river colours return in the same central London view.

**Review summary:** Reviewed GIS in O2 V4 Development for cycle-003, attempt-002. The source ticket’s separate-capture requirement is met by the open chooser in criterion-1-final-f8777174-b92f-4626-8b9b-884e4180b7f8.png and the changed map with the chooser closed in criterion-2-final-996a5b89-8745-4a05-bfe2-042cd8c909c1.png.
