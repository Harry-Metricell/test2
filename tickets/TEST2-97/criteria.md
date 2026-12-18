<!-- Converted from the complete Jira ticket source; each item has a testable starting state, action, and observable result. -->

- [ ] Given the Beacon list loads with multiple Beacons across statuses and differing status-change times, when no order is chosen, then the list is ordered Alarming, Warning, Operational, Disabled, with the most recently changed Beacon first within each status.
- [ ] Given Beacons have differing connection times, when the user selects Last Connection Time and the list updates, then the Beacons are ordered with the most recent connection first.
- [ ] Given Beacons have differing status-change times, when the user selects Last Status Change and the list updates, then the Beacons are ordered with the most recent status change first.
- [ ] Given Beacon names can be compared alphabetically, when the user selects Name (A–Z) or Name (Z–A) and the list updates, then the names are ordered alphabetically in the selected direction.
- [ ] Given a name search or group/profile filter is active, when the user changes the order, then only the currently matching Beacons are reordered.
- [ ] Given the map view, active filters, and favourite states are established, when the user changes the order and the list updates, then the map view, active filters, and favourite states remain unchanged.
