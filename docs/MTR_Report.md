# Midterm Review (MTR). Progress Report

**Guiding Star: Mentoring and Social Adaptation Platform for Children from Orphanages and Graduates of Boarding Schools**

Capstone Project (CP 2026), 6B06102 Software Engineering, Astana IT University

Supervisor: Salkenov Aldiyar. **Task board:** [mentorship-platform.youtrack.cloud](https://mentorship-platform.youtrack.cloud)

**Repository:** [github.com/Moldirkab/mentoring-and-social-adaptation-platform](https://github.com/Moldirkab/mentoring-and-social-adaptation-platform), tag **mtr**

**Status date:** 27 December 2026, end of week 3

| **Team member**   | **Responsibility in this course**                                                                                          |
|-------------------|----------------------------------------------------------------------------------------------------------------------------|
| Moldir Kabdykarim | Mentor, coordinator and staff accounts, email, matching, notes, chat, alerts; plan and risks                               |
| Assem Kadulbekova | Child and graduate registration, consents, email verification, password reset, CI, pairs, meetings, moderation, deployment |
| Anel Kashym       | Web client, mockups, end-to-end and usability tests                                                                        |

## 1. Summary

The first core scenario works from start to end: a mentor applies, a coordinator checks the application and approves it, and the mentor account becomes active. Several parts planned for weeks 4 and 5 are already finished: mentor approval, the email service with invitation links, automated test runs (CI), email verification and password reset.

*Table 1. Progress by requirements (26 requirements from PA2)*

| **Status**  | **Requirements**                                                                                                                      | **Number** |
|-------------|---------------------------------------------------------------------------------------------------------------------------------------|------------|
| Done        | F2 child and graduate registration, F3 mentor application, F4 mentor review, F12 email check and password reset, N9 private documents | 5          |
| Partly done | F1 sign-in, F11 consents, F13 role checks, F14 accounts and invitations, N1 secure sign-in, N2 audit log, N4 tests in CI              | 7          |
| Not started | All others: matching, pairs, chat, meetings, notes, alerts and their quality requirements                                             | 14         |

If a finished requirement counts as 1 and a partly finished one as 0.5, the progress is 8.5 of 26, or 33%. Finished requirements alone are 5 of 26, or 19%.

## 2. Core scenario for the demonstration

*Table 2. Steps of the scenario*

| **Step** | **User**      | **Action**                                         | **Result**                                           |
|----------|---------------|----------------------------------------------------|------------------------------------------------------|
| 1        | Administrator | Adds an NGO and a coordinator                      | The coordinator gets an email with a link            |
| 2        | Coordinator   | Opens the link and chooses a password              | The account is active; the link works only once      |
| 3        | Mentor        | Fills in the form and creates an account           | The mentor gets an email with a confirmation link    |
| 4        | Mentor        | Confirms the email, signs in and uploads documents | The application is a draft                           |
| 5        | Mentor        | Submits the application                            | The status is “Under review”, the answers are locked |
| 6        | Coordinator   | Opens the answers and the documents                | A document opens through a temporary link            |
| 7        | Coordinator   | Approves with a comment                            | The decision, author and time are saved              |
| 8        | Mentor        | Opens the application again                        | The status is “Approved”, the role is Mentor         |

| Before the decision | After the approval |
|---|---|
| ![Coordinator reviews an application](images/mtr-application-review.png) | ![The same application after approval](images/mtr-application-approved.png) |

*Figure 1. Coordinator reviews an application (fake data)*

**Negative cases.** A rejection without a comment is refused. If two coordinators decide at the same time, only the first decision counts. A mentor cannot sign in before the email is confirmed. A link from an email cannot be used twice.

**Also working.** Registration of children by institution staff, registration and approval of graduates, administrator pages for organisations, coordinators and institution staff, password reset by email.

**Not ready yet.** Matching, pairs, chat, meetings, notes, safety alerts, sign-in limit, refresh tokens and the full audit log.

## 3. Initial test results

*Table 3. Automated tests, commit dcbc5d4, 27 December 2026*

| **Part**                     | **Passed** | **Failed** | **Coverage** |
|------------------------------|------------|------------|--------------|
| Identity and Vetting service | 407        | 0          | 96%          |
| Web client                   | 175        | 0          | Not measured |

*Table 4. What the service tests check*

| **Feature**                         | **Tests** | **Examples**                                                             |
|-------------------------------------|-----------|--------------------------------------------------------------------------|
| Registration and applications       | 176       | Age limits, required answers, drafts, children only by institution staff |
| Accounts, invitations, email links  | 103       | A link works once and expires; the old password stops working            |
| Documents and storage               | 69        | File type and size, temporary links, missing files are listed            |
| Access by role and allowed websites | 27        | A user cannot open pages or data of another role or institution          |
| Decision on a mentor                | 24        | A comment is required; only the first decision counts                    |
| Database migrations                 | 8         | The database is built from the real migrations                           |

The service tests use a real PostgreSQL database, and the storage tests use MinIO. Since 27 December CI is set up to run all tests on every pull request and merge. Two web client tests of the administrator pages are unstable: each failed once and passed when repeated. We will fix them in week 4. Response time and usability are not tested yet.

## 4. Progress against the plan

### 4.1 Velocity

*Table 5. Tasks MSAP-15 to MSAP-26 on the board*

| **Week**           | **Tasks created so far** | **Closed in the week** | **Still open** |
|--------------------|--------------------------|------------------------|----------------|
| 1 (7-13 December)  | 9                        | 0                      | 9              |
| 2 (14-20 December) | 10                       | 0                      | 10             |
| 3 (21-27 December) | 12                       | 11                     | 1              |

The average velocity is 3.7 tasks per week, but this number is not reliable yet: 9 of the 11 tasks were closed on the last day. The board shows no closed tasks in weeks 1 and 2, but work was done. Moldir worked locally and pushed the code later. The repository has 22 of her commits from these weeks: the prototype source, updated diagrams and documents, and the first version of the mentor registration service with tests (18 December). So Table 5 shows when tasks were closed, not when the work was done. The open task, MSAP-17, is already merged.

In week 3 code was merged on two days, 25 and 27 December. From week 4 each member pushes at least twice a week, we close a task on the day it is merged, and we measure velocity in planned hours. To finish on time we need about 29 hours per week.

### 4.2 Burndown chart

![Burndown chart](images/mtr-burndown.png)

*Figure 2. Burndown: open tasks (a) and remaining planned hours (b)*

| End of week | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|
| Plan, hours left | 243 | 219 | 190 | 152 | 114 | 74 | 38 | 0 |
| Actual, hours left | 204 | | | | | | | |

### 4.3 Schedule and cost variance

The PA2 plan has hours for weeks 4-10 only, 243 hours in total. We count an item only when it is fully finished. One hour costs 2,500 KZT (team assumption).

*Table 6. Earned value: finished items*

| **Item from the PA2 plan**                              | **Hours** |
|---------------------------------------------------------|-----------|
| Mentor approval by coordinators                         | 8         |
| Email service and invitation links                      | 8         |
| Email verification and password reset                   | 8         |
| Staff accounts, invitation, approval and password pages | 15        |
| **Earned value (EV)**                                   | 39        |

*Table 7. Variance on the status date*

| **Measure**                         | **Hours**                | **KZT**                  |
|-------------------------------------|--------------------------|--------------------------|
| Planned value (PV)                  | 0                        | 0                        |
| Earned value (EV)                   | 39                       | 97,500                   |
| Actual cost (AC)                    | Not recorded             | Not recorded             |
| **Schedule variance, SV = EV − PV** | +39                      | +97,500                  |
| **Cost variance, CV = EV − AC**     | Cannot be calculated yet | Cannot be calculated yet |

We are ahead of the schedule. CI is also set up, but it is a part of a larger 12-hour item, so it is not counted. Real working hours were not recorded in weeks 1-3, and we do not want to guess them. From week 4 each member records hours in YouTrack, so the cost variance can be calculated from the next review.

### 4.4 Revised scope

The list of requirements from PA2 has not changed. The dates changed: the items in Table 6 and CI moved from weeks 4-5 to week 3. The remaining work is 204 hours of the 294 available, so the reserve grew from 51 to 90 hours. We will use it to start matching earlier, because it is the largest item (42 hours). If we fall behind, we follow the order from PA2: first no WebSocket, then no safety alerts.

## 5. Repository and task board

- **Repository:** finished work is in the main branch through pull requests. The tags pa1 and pa2 are in place.
- **Task board:** 25 of the 26 tasks are closed.

- **Documents:** the requirements, four architecture decisions (ADR), the [updated risk register](mtr-risk-register.md) and the [AI-use log](ai-use-log.md) are in `docs/`, the diagrams are in `diagrams/`.

## 6. Updated risk register

*Table 8. Risks (score = probability × impact, IDs from PA2)*

| **ID** | **Risk**                                     | **PA2** | **Now** | **Owner** | **What changed and the next action**                                                              |
|--------|----------------------------------------------|---------|---------|-----------|---------------------------------------------------------------------------------------------------|
| R1     | No suitable real data for matching           | 20      | 20      | Moldir    | Prepare synthetic data by 17 January                                                              |
| R6     | Scope is larger than the time                | 16      | 16      | Moldir    | The reserve grew, but matching and chat are still ahead                                           |
| R9     | A team member falls behind                   | 12      | **16**  | Anel      | **Raised.** Tasks were closed late, local work was not visible. Push and check tasks twice a week |
| R3     | Data of minors is exposed                    | 15      | 15      | Assem     | Access tests pass and are now part of CI                                                          |
| R8     | User needs are not validated enough          | 12      | 12      | Anel      | Ask one coordinator by 24 January                                                                 |
| R11    | Late changes from the supervisor             | 12      | 12      | Moldir    | Ask for feedback in week 4                                                                        |
| R13    | Alerts miss a risk or give many false alarms | 12      | 12      | Moldir    | The work starts in week 9                                                                         |
| R7     | Hosting costs more (financial)               | 9       | 9       | Assem     | Test the server size before week 8                                                                |
| R12    | Chat with refresh is too slow                | 9       | 9       | Moldir    | Measure on 31 January                                                                             |
| R4     | Late frontend and backend integration        | 12      | **8**   | Assem     | **Lowered.** The web client already works with the service                                        |

## 7. Individual contributions and technical decisions

*Table 9. Contributions from 7 December to commit dcbc5d4 (the number of commits does not show the size of the work)*

| **Member** | **Work done**                                                                                                                                                               | **Commits** |
|------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------|-------------|
| Moldir     | Prototype source, mentor registration, document storage, first administrator, organisations, coordinator and staff accounts, mentor decision, email service and invitations | 34          |
| Assem      | Registration of children and graduates, graduate decision, email verification, password reset, CI, requirements, ADRs, diagrams                                             | 11          |
| Anel       | Web client: sign-in, registration, administrator, coordinator and invitation pages, email confirmation and password pages; draft applications in the service                | 14          |

*Table 10. Technical decisions*

| **Member** | **Decision**                                                                                | **Alternatives**                     | **Reason**                                          | **Trade-off**                                          |
|------------|---------------------------------------------------------------------------------------------|--------------------------------------|-----------------------------------------------------|--------------------------------------------------------|
| Moldir     | Documents are in private storage and open through a link that lasts up to 5 minutes (ADR-3) | Files in PostgreSQL; a public folder | Keeps documents private and the database small      | A link works for anyone who has it until it expires    |
| Moldir     | Only a hash of the invitation token is stored                                               | Store the token itself               | The database does not contain working links         | A lost link cannot be shown again, a new one is sent   |
| Assem      | The answer to a password reset request is always the same                                   | Say that the account does not exist  | Nobody can check who has an account                 | A user is not told about a typing mistake in the email |
| Assem      | Three microservices (ADR-1)                                                                 | Monolith; modular monolith           | Identity data is separate from matching and chat    | More deployment work and network errors                |
| Anel       | The application is first a draft; after submission the answers are locked                   | Send the whole form at once          | The mentor can collect documents and continue later | More states to check in the pages and the service      |

## 8. Next steps

- **Weeks 4-5:** link between NGOs and institutions, sign-in limit, audit log (Assem); graduate page fixes (Assem and Anel); synthetic dataset and an early start of the matching service (Moldir).
- **Week 6:** filters and score in matching (Moldir), mentee profiles and the start of pairs (Assem), matching page and profile form (Anel). Weeks 7-10 stay as in the PA2 plan.

## 9. AI Use Statement

**Tool:** Claude (Anthropic).

**Report:** drafting and editing the text, collecting data from the repository and the task board, calculating the metrics, drawing Figure 2, running the tests in Table 3, and running the scenario with fake data for Figure 1.

**Program code:** AI tools helped as a supporting tool. Backend: suggestions for API endpoints, request validation and business logic. Database: help with SQLAlchemy models and migrations. Testing: test scenarios, edge cases and debugging. Documentation: help with technical documents.

**Team:** made the architecture and implementation decisions, integrated the code and checked the final software. **Key prompts:** [docs/ai-use-log.md](ai-use-log.md).
