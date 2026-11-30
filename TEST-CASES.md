# FIND IT Test Cases and Proposal Cross-Reference

**Review date:** 2026-11-30  
**Application:** FIND IT local Node.js and SQLite prototype  
**Reference:** Team 8 CPE 3121 proposal, version 0.5, especially its Functional Requirements Matrix, Test Case Matrix (TC-01–TC-18), Defect Log, and UAT sections.

This document records tests run against the current repository. It supplements,
but does not replace or edit, the supplied proposal. The proposal describes an
earlier project state; update its Test Case Matrix, Defect Log, UAT results, and
project conclusion before presenting them as final results.

## Automated test run

Run from the project directory:

```powershell
npm test
```

**Latest recorded result:** 9 tests passed, 0 failed. The tests use
Node's built-in test runner and in-memory SQLite databases. They are unit and
service-level tests; they do not represent full browser, HTTP authorization,
or user-acceptance testing.

| Test file | Covered behavior |
|---|---|
| `tests/auth.test.js` | Password policy; valid and invalid password checks; account registration; normalized email; duplicate and invalid email rejection; successful authentication and wrong-password rejection. |
| `tests/community.test.js` | New-user posts pending review; admin-created post moderation and item statuses; SQLite post and image persistence; galleries up to five photos; pending-post visibility; approval and item status changes; upvote toggling; comments; post edits and deletion; profile-picture persistence; promotion of a regular user to admin. |

## Proposal test-case cross-reference

Status definitions:

- **Pass (automated):** the stated behavior is covered by the current automated tests.
- **Partial:** some behavior is implemented or tested, but the proposal's full acceptance criterion is not verified or differs from the current product behavior.
- **Not run:** a manual or end-to-end check remains to be performed.
- **Not implemented:** the feature is not present in the current application.

| Proposal test | Requirement | Result against current app | Evidence / follow-up |
|---|---|---|---|
| TC-01 Register with valid email and strong password | R-01 | Pass (automated) | Registration and subsequent authentication are exercised in `tests/auth.test.js`. |
| TC-02 Reject weak passwords | R-01 | Pass (automated) | Short, lowercase-only, number-free, and symbol-free passwords are checked in `tests/auth.test.js`. |
| TC-03 Reject invalid or duplicate email | R-01 | Pass (automated) | Duplicate and malformed email rejection are checked in `tests/auth.test.js`. |
| TC-04 Sign in with valid credentials and open home | R-02 | Partial | Successful authentication is tested; the browser redirect and session-cookie flow need an end-to-end check. |
| TC-05 Reject wrong password | R-02 | Partial | The authentication helper rejects a wrong password; the rendered browser error message is not covered by automated tests. |
| TC-06 Regular user attempts an admin action | R-02 | Not run | Server-side admin guards exist. Add/run an HTTP test proving a regular user's direct request receives 403. |
| TC-07 Admin sign-in exposes admin controls | R-02 | Not run | Verify with real admin and user sessions in a browser; not covered by `npm test`. |
| TC-08 Create a lost-item report | R-03 | Partial | Lost post creation and persistence are covered at service level. Current policy holds user posts for admin approval rather than showing them to all users immediately. |
| TC-09 Create a found-item report | R-03 | Partial | Found post creation is covered at service level. User posts remain pending until approved; admin-created posts publish immediately. |
| TC-10 Reject a report with required fields missing | R-03 | Not run | Browser and server validation exist, but no automated test currently submits an incomplete report through the HTTP API. |
| TC-11 Search reports by keyword | R-04 | Not run | Keyword search is implemented in the browser; add a browser-level test for matching and no-match results. |
| TC-12 Filter by type and status | R-04 | Partial | Lost/found type filters exist. A filter by item status, as required by the proposal, is not implemented. |
| TC-13 User claims an open item | R-05 | Not implemented | No claim submission or pending-claim workflow exists in the current app. |
| TC-14 Admin approves a pending claim | R-05 | Not implemented | No claim review workflow or Returned status exists. |
| TC-15 Admin rejects a pending claim | R-05 | Not implemented | No claim rejection workflow exists. |
| TC-16 Admin edits a report | R-06 | Partial | Post edits and status changes are covered at service level; admin-only HTTP authorization and cross-user browser visibility need end-to-end tests. |
| TC-17 Admin views basic reports | R-06 | Not implemented | No totals/dashboard report for types, statuses, and claims exists. |
| TC-18 One user's report is visible in another browser | R-03/R-04 | Partial | Posts now use SQLite instead of browser `localStorage`, and database-level visibility after approval is tested. A two-session/two-browser acceptance check remains. |

## Added cases for features absent from the proposal matrix

| Test ID | Scenario | Expected result | Current evidence |
|---|---|---|---|
| TC-19 | User creates a post with a photo; another user requests the board before review | The author's post is pending and private to its author/admin; a different user cannot see it until approval. | Pass at service level in `tests/community.test.js`. |
| TC-20 | Admin approves a pending post and changes its item status | The post becomes visible to users; updated details and status persist. | Pass at service level in `tests/community.test.js`. |
| TC-21 | User/admin saves a profile picture | The user's image MIME type and data persist in SQLite. | Pass at service level in `tests/community.test.js`; actual browser upload still needs manual verification. |
| TC-22 | Admin promotes a regular user | The account role changes from user to admin; no super-admin role is created. | Role change is tested in `tests/community.test.js`; admin-only HTTP permission enforcement still needs a direct-request test. |
| TC-23 | Admin deletes a post | The post and its attached image are no longer available. | Pass at service level in `tests/community.test.js`. |
| TC-24 | Admin uses the Manage members dashboard tab | The admin can open the member list and see the promotion action. | Dashboard layout has been manually/browser-smoke checked; the smoke check used fixture API responses, not a live authenticated production session. |
| TC-25 | User attaches up to five photos to a post | The post saves all selected photos; only the first photo is shown on the board, and all photos are available in post details. | Pass at service level for the five-photo limit, persistence, and replacement. Browser gallery behavior still needs verification. |
| TC-26 | User upvotes a published post | The user's upvote is counted once and can be removed by clicking again. | Pass at service level in `tests/community.test.js`; browser interaction still needs verification. |
| TC-27 | User comments on a published post | The comment is saved and appears in the post details; comments on pending posts are rejected. | Pass at service level in `tests/community.test.js`; browser interaction still needs verification. |

## Outstanding verification and proposal alignment

Before calling the proposal's complete matrix passed:

1. Add HTTP integration tests for session handling, admin-only post moderation,
   admin-only user promotion, image validation/size limits, and required fields.
2. Add browser tests for keyword search, lost/found filters, role-specific
   navigation, post/profile dialogs, post photo galleries, upvotes, comments,
   and profile-image upload.
3. Perform the two-account/two-browser approval and post-visibility check.
4. Decide whether to implement the proposal's status filter, claim workflow,
   Returned/Pending Claim states, and admin totals report. These are currently
   missing and should not be marked passed in the proposal.
5. Complete and record the proposal's UAT scenarios with the named testers.

The current product's approval-before-publication behavior is intentional and
differs from proposal TC-08/TC-09's immediate visibility expectation. Align the
proposal acceptance criteria with the approved product policy before final UAT.
