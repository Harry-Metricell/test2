# TEST2-97: Sort Beacon List

## Current State

- Jira status: READY FOR TESTING
- QA outcome: Unverified
- Workflow state: Blocked
- Action owner: Coordinator
- Next action: Manual review required; final evidence report published
- Jira: https://metricell.atlassian.net/browse/TEST2-97

## Acceptance Criteria

1. Given the Beacon list loads, when no order is chosen, then it is ordered by status: Alarming, Warning, Operational, and Disabled, with most recently changed Beacons first within each status.
2. Given the user chooses Last Connection Time, when the list updates, then Beacons are ordered with the most recent connection first.
3. Given the user chooses Last Status Change, when the list updates, then Beacons are ordered with the most recent status change first.
4. Given the user chooses Name (A–Z) or Name (Z–A), when the list updates, then Beacon names are ordered alphabetically in the chosen direction.
5. Given a name search or group/profile filter is active, when the user changes the order, then only the current matching Beacons are reordered.
6. Given a user changes the order, when the list updates, then the map view, active filters, and favourite states remain unchanged.

## Subtasks

No subtasks imported.

## Description

Source: VM2ST-75 · Parent: VM2ST-64 — Beacon Migration
As a SmartTools user
I want to order the Beacon side-panel list using relevant operational criteria
So that I can prioritise the Beacons I need to investigate
Issue/Change Description:
Provide an Order by control for the Beacon side-panel list with these options:
Status — default order: Alarming, Warning, Operational, Disabled; within the same status, most recent status change first.
Last Connection Time — most recent first.
Last Status Change — most recent first.
Name (A–Z).
Name (Z–A).
Sorting applies to the Beacons currently available after any active filters and name search. It does not alter map markers, filters, favourites, or report behaviour.
Acceptance Criteria:
Given the Beacon list loads, when no order is chosen, then it is ordered by status: Alarming, Warning, Operational, and Disabled, with most recently changed Beacons first within each status.
Given the user chooses Last Connection Time, when the list updates, then Beacons are ordered with the most recent connection first.
Given the user chooses Last Status Change, when the list updates, then Beacons are ordered with the most recent status change first.
Given the user chooses Name (A–Z) or Name (Z–A), when the list updates, then Beacon names are ordered alphabetically in the chosen direction.
Given a name search or group/profile filter is active, when the user changes the order, then only the current matching Beacons are reordered.
Given a user changes the order, when the list updates, then the map view, active filters, and favourite states remain unchanged.
Object Change List:
Merge Requests
Docusaurus Requests
Merge to Master:
Application Merge Requests
Merge to test:
Merge to main:
Project Upgrader Merge Requests
Feature folder merge:
Version folder Merge:
Database Merge Requests
Merge to staging:
Merge to main:
