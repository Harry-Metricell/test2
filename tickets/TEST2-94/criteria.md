<!-- Converted from the complete Jira ticket source; each item has a testable starting state, action, and observable result. -->

## Acceptance Criteria

- [ ] Given the Beacon side-panel list has loaded, when a user enters text in the name search field, then only currently available Beacons whose names contain the entered text are displayed, with matching independent of letter casing and without requiring the full name.
- [ ] Given the currently available Beacon list contains no name matching the entered search text, when the search is applied, then no Beacon cards are displayed and the search field remains usable.
- [ ] Given a search is applied to the Beacon side-panel list, when the user clears the search text and the list refreshes, then all currently available Beacons are displayed again.
- [ ] Given the Beacon side-panel list has loaded with its current map view, active group/profile/status filters, list sorting and favourites, when the user searches by name and results are displayed, then the map extent, zoom, markers, active filters, list sorting and favourites remain unchanged.
- [ ] Given a Beacon can be opened in its report from the GIS map, when the user searches the Beacon side-panel list by name, then the search does not open a report and the existing report action still opens the report for the same Beacon.
