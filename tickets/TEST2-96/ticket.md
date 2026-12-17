# TEST2-96: Add Beacon Status Map Legend

## Current State

- Jira status: READY FOR TESTING
- QA outcome: Failed
- Workflow state: Blocked
- Action owner: Coordinator
- Next action: Manual review required; final evidence report published
- Jira: https://metricell.atlassian.net/browse/TEST2-96

## Acceptance Criteria

1. Given the Beacon map is displayed, when the map finishes loading, then a visible legend shows Operational, Warning, Alarming, and Disabled with their green, yellow, red, and grey marker representations.
2. Given a user compares the legend with a Beacon marker, side-panel status indicator, or cluster, when they represent the same status, then the label and colour mapping are consistent.
3. Given one or more status filters are applied, when a status is hidden from the map, then the full legend remains visible to explain the possible marker statuses.
4. Given a user cannot distinguish colours, when they view the legend, then each status is identifiable by its text label as well as colour.
5. Given the map is used at supported viewport sizes, when the legend is displayed, then it does not prevent normal map navigation or point selection.

## Subtasks

No subtasks imported.

## Description

Source: VM2ST-68 · Parent: VM2ST-64 — Beacon Migration
As a SmartTools user
I want to see a status legend over the Beacon map
So that I can interpret Beacon marker and cluster colours without selecting a Beacon
Issue/Change Description:
Add a persistent legend within the Beacon map view. It must use the same status mapping as the map markers, side-panel status indicators, and cluster severity:
Operational — green
Warning — yellow
Alarming — red
Disabled — grey
This story depends on VM2ST-67 for the status-marker mapping. It includes a non-interactive legend only; changing filters, markers, cluster logic, status values, and report functionality are out of scope.
Acceptance Criteria:
Given the Beacon map is displayed, when the map finishes loading, then a visible legend shows Operational, Warning, Alarming, and Disabled with their green, yellow, red, and grey marker representations.
Given a user compares the legend with a Beacon marker, side-panel status indicator, or cluster, when they represent the same status, then the label and colour mapping are consistent.
Given one or more status filters are applied, when a status is hidden from the map, then the full legend remains visible to explain the possible marker statuses.
Given a user cannot distinguish colours, when they view the legend, then each status is identifiable by its text label as well as colour.
Given the map is used at supported viewport sizes, when the legend is displayed, then it does not prevent normal map navigation or point selection.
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
