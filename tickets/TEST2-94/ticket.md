# TEST2-94: Search Beacon List

## Current State

- Jira status: READY FOR TESTING
- QA outcome: Unverified
- Workflow state: Blocked
- Action owner: Coordinator
- Next action: Manual review required; final evidence report published
- Jira: https://metricell.atlassian.net/browse/TEST2-94

## Acceptance Criteria

1. Given the Beacon side-panel list has loaded, when a user enters text in the search field, then only Beacons whose names contain that text are displayed.
2. Given a user enters search text using different letter casing, when matching Beacon names are displayed, then matching is case-insensitive.
3. Given a user enters part of a Beacon name, when the search is applied, then the full Beacon name does not need to be entered for it to match.
4. Given no Beacon name matches the search text, when the search is applied, then no Beacon cards are displayed and the search field remains usable.
5. Given a user clears the search text, when the list refreshes, then all currently available Beacons are displayed again.
6. Given a user searches the list, when results are displayed, then the current map view and active filters remain unchanged.

## Subtasks

No subtasks imported.

## Description

Source: VM2ST-74 · Parent: VM2ST-64 — Beacon Migration
As a SmartTools user
I want to search the Beacon side-panel list by name
So that I can quickly find a specific Beacon
Issue/Change Description:
Add a name search field to the Beacon side panel. Entered text filters the currently available list using a case-insensitive partial match against Beacon names. Clearing the search restores the current unsearched list.
This story covers client-side name searching only. It must not change map markers, active group/profile/status filters, list sorting, favourites, or report behaviour.
Acceptance Criteria:
Given the Beacon side-panel list has loaded, when a user enters text in the search field, then only Beacons whose names contain that text are displayed.
Given a user enters search text using different letter casing, when matching Beacon names are displayed, then matching is case-insensitive.
Given a user enters part of a Beacon name, when the search is applied, then the full Beacon name does not need to be entered for it to match.
Given no Beacon name matches the search text, when the search is applied, then no Beacon cards are displayed and the search field remains usable.
Given a user clears the search text, when the list refreshes, then all currently available Beacons are displayed again.
Given a user searches the list, when results are displayed, then the current map view and active filters remain unchanged.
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
