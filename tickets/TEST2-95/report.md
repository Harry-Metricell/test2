# TEST2-95 Evidence Review

- **Ticket:** TEST2-95 — O2 V4 GIS smoke test: open the map and return to the launcher
- **QA status:** Evidence Reviewed
- **Overall outcome:** Passed
- **Evidence reviewed:** attempt-001
- **Report:** [Evidence report](report.pdf)
- **Editable report:** [Download Word (.docx)](report.docx)

## Criterion results

1. **Passed:** From the authenticated O2 V4 Dev launcher, open the GIS module and verify that the GIS map canvas and its zoom controls are displayed.
   - criterion-1-initial-0e154e3b-77db-48e3-8408-25293cfa3e4b.png shows the GIS card on the signed-in launcher. criterion-1-final-6cf0e3df-1027-4be8-a035-212f9479aea8.png shows the rendered GIS map canvas with visible zoom-in and zoom-out controls at the upper right. The recorded browser destination is https://o2intelligence-v4-dev.metricell.com/gis.
2. **Passed:** After opening GIS from the authenticated launcher in the same tab, use browser Back and verify that the launcher is displayed with the GIS module card visible again.
   - criterion-2-initial-2ed8504c-96e8-45de-8a24-507b09c60295.png shows the initial signed-in launcher with the GIS card. criterion-2-gis-2eabe295-4855-449f-8143-abe2bd1e5898.png shows the GIS workspace after the recorded same-tab opening. criterion-2-final-2c15fca2-b391-45cf-96a9-7fcd76e01201.png shows the launcher with the GIS card visible again after the recorded browser Back action. The recorded browser destination is https://o2intelligence-v4-dev.metricell.com/launcher.

**Review summary:** Reviewed both source criteria against the five criterion-owned captures and recorded browser destinations from cycle-001 attempt-001.
