# PA2: evaluation plan, project plan and risk register

## 7. Verification and evaluation plan

*Table 7. Outcome metrics*

| **Metric**                     | **Target**                      | **Conditions**                            |
|--------------------------------|---------------------------------|-------------------------------------------|
| Mandatory acceptance tests     | 100% passed                     | All “must” requirements                |
| Unsuitable mentors recommended | 0                               | Synthetic dataset, FR-23                  |
| Precision@5, NDCG@5 (Järvelin and Kekäläinen, https://doi.org/10.1145/582415.582418)      | Higher than the baseline        | Labels are made before scoring, by people |
| Matching time, p95             | Under 1 s                       | 500 mentors, NFR-13                       |
| Chat delivery, p95             | Under 2 s                       | 50 active pairs, NFR-12                   |
| Safety alerts                  | Recall at least 80%             | 200 synthetic messages; report precision  |
| Usability test                 | At least 80% of tasks completed | At least 5 adults, NFR-05                 |

**Baselines, fixed in week 6 before the experiments:** for matching, the same filters with mentors in random order (fixed seed); for alerts, no automatic check. CI starts in week 4 (NFR-08). Only synthetic data and adult participants are used.

## 8. Project plan

Week 1 started on 7 December 2026. **Capacity** for weeks 4-10 is 3 students × 14 h × 7 weeks = **294 h**. The plan needs **243 h**, so the reserve is **51 h** (17%) for integration, testing and unexpected issues. Nobody has more than 14 h in a week. Weeks 4-5 are lighter because of the holidays. The estimate is bottom-up; from week 4 we log hours in YouTrack and check the estimate on 10 January.

*Table 8. Weekly plan. Hours are for Moldir / Assem / Anel*

| **Week**           | **Moldir**                                                                                | **Assem**                                                                 | **Anel**                                                   | **Hours** | **Milestone**                          |
|--------------------|-------------------------------------------------------------------------------------------|---------------------------------------------------------------------------|------------------------------------------------------------|-----------|----------------------------------------|
| **1** 7-13 Dec     | Prototype source code                                                                     | Align all docs and diagrams                                               | Mentor registration and login pages                        | past      | Prototype                              |
| **2** 14-20 Dec    | Mentor registration API, diagrams, PA1                                                    | Requirements and proposal updates                                         | Admin pages                                                | past      | Tag pa1                                |
| **3** 21-27 Dec    | Document storage, first administrator, organisations, coordinator and staff accounts; PA2 | Registration API for children and graduates; PA2, ADRs                    | Registration pages for children and graduates; PA2 mockups | past      | 27 Dec: proof of concept, **tag pa2**  |
| **4** 28 Dec-3 Jan | Email service, invitation links                                                           | Link between NGOs and institutions; CI; graduate registration fixes       | Staff accounts page, invitation page; graduate page fixes  | 8/8/8     | 3 Jan: invitations work                |
| **5** 4-10 Jan     | Mentor approval by coordinators; dataset for matching                                     | Email verification and password reset                                     | Approval pages (mentors, graduates), password pages        | 12/8/9    | 10 Jan: mentors can be approved        |
| **6** 11-17 Jan    | **Matching:** service, filters, weighted score                                            | Audit log, sign-in limit, refresh tokens; mentee profiles, start of pairs | Matching page, mentee profile form                         | 14/12/12  | 17 Jan: **Identity finished**          |
| **7** 18-24 Jan    | **Matching:** top 5 API, scores, tests; start of chat API                                 | Pairs and statuses, start of meetings                                     | Pair and consent pages                                     | 13/12/13  | 24 Jan: **matching works**, first pair |
| **8** 25-31 Jan    | Chat API with refresh, meeting notes                                                      | Consent checks for minors, meetings; first deployment                     | Meeting and notes pages, chat page                         | 13/14/13  | 31 Jan: chat works, **system online**  |
| **9** 1-7 Feb      | Safety alerts, finish notes                                                               | Moderation, complaints, reminders                                         | Chat page, alert list, end-to-end tests                    | 11/12/13  | 7 Feb: **feature freeze**              |
| **10** 8-14 Feb    | Evaluation of matching, final report                                                      | Backup, fixes, final deployment                                           | Usability test, demo, slides                               | 11/13/14  | 14 Feb: **final tag**, defence         |

*Table 9. Effort per major task, hours (the sums match Table 8)*

| **Major task**                                                                | **Weeks** | **Moldir** | **Assem** | **Anel** | **Total** |
|-------------------------------------------------------------------------------|-----------|------------|-----------|----------|-----------|
| Email service and invitation links                                            | 4         | 8          | \-        | \-       | 8         |
| Mentor approval by coordinators                                               | 5         | 8          | \-        | \-       | 8         |
| Email verification and password reset                                         | 5         | \-         | 8         | \-       | 8         |
| Graduate registration: fixes                                                  | 4         | \-         | 2         | 2        | 4         |
| Staff accounts, invitation, approval and password pages                       | 4-5       | \-         | \-        | 15       | 15        |
| NGO and institution link, CI, audit log, sign-in limit, refresh tokens        | 4, 6      | \-         | 12        | \-       | 12        |
| Matching: dataset, service, filters, score, top 5 API, mentee profiles, pages | 5-7       | 27         | 3         | 12       | 42        |
| Pairs with consent checks, pages                                              | 6-8       | \-         | 14        | 13       | 27        |
| Meetings and notes                                                            | 7-9       | 7          | 13        | 9        | 29        |
| Chat (simple version), moderation, complaints                                 | 7-9       | 12         | 9         | 8        | 29        |
| Safety alerts                                                                 | 9         | 9          | \-        | 5        | 14        |
| Evaluation, end-to-end and usability tests                                    | 9-10      | 4          | \-        | 8        | 12        |
| Deployment, gateway, backup, fixes                                            | 8-10      | \-         | 18        | \-       | 18        |
| Final report, demo, slides                                                    | 10        | 7          | \-        | 10       | 17        |
| **Total**                                                                     | 4-10      | **82**     | **79**    | **82**   | **243**   |

**Sprints:** S1 weeks 4-5, S2 weeks 6-7, S3 weeks 8-9; week 10 is for release. **Dependencies:** email → invitations and password reset; approved mentors and the link between NGOs and institutions → matching → pairs; consents → pairs of minors; pairs → meetings and chat; chat → alerts. **Chat:** the page asks for new messages every second. WebSocket (about 6 h) is added only if all checkpoints are met or NFR-12 fails.

## 9. Risk register

Score = probability × impact, both from 1 to 5. For cost we use 40% for probability 3 and 60% for probability 4, and 2,500 KZT per hour (team assumptions). The cost does not cover harm to people.

*Table 10. Main risks (IDs from the repository register; R12 and R13 are new)*

| **ID** | **Risk**                                     | **P × I** | **Cost, h / KZT** | **Expected KZT** | **Owner** | **Trigger**                        | **Response**                                         |
|--------|----------------------------------------------|-----------|-------------------|------------------|-----------|------------------------------------|------------------------------------------------------|
| R1     | No suitable real data for matching           | 4×5=20    | 10 / 25,000       | 15,000           | Moldir    | No dataset by 17 Jan               | Accept: synthetic data, state the limitation         |
| R3     | Data of minors is exposed                    | 3×5=15    | 30 / 75,000       | 30,000           | Assem     | An access test fails               | Reduce: synthetic data, access tests                 |
| R4     | Late frontend and backend integration        | 3×4=12    | 20 / 50,000       | 20,000           | Assem     | A page has no API for 1 week       | Reduce: agree the API first, integrate weekly        |
| R6     | Scope is larger than the time                | 4×4=16    | 30 / 75,000       | 45,000           | Moldir    | Reserve below 17 h; 10 Jan missed  | Reduce: no WebSocket, then cut alerts (saves 14 h)   |
| R7     | Hosting costs more (**financial**)           | 3×3=9     | \- / 30,000       | 12,000           | Assem     | Server needs more than 4 GB memory | Reduce: test size; pay monthly                       |
| R8     | User needs are not validated enough          | 4×3=12    | 8 / 20,000        | 12,000           | Anel      | Only 3 interviews by 24 Jan        | Reduce: ask one coordinator                          |
| R9     | A team member falls behind                   | 3×4=12    | 30 / 75,000       | 30,000           | Anel      | A task is 1 week late              | Reduce: weekly check                                 |
| R11    | Late changes from the supervisor             | 3×4=12    | 10 / 25,000       | 10,000           | Moldir    | No feedback by 10 Jan              | Reduce: ask in week 4                                |
| R12    | Chat with refresh is too slow                | 3×3=9     | 12 / 30,000       | 12,000           | Moldir    | More than 2 s on 31 Jan (NFR-12)   | Fallback: WebSocket from the reserve (6 h)           |
| R13    | Alerts miss a risk or give many false alarms | 3×4=12    | 12 / 30,000       | 12,000           | Moldir    | Recall below 80%                   | Reduce: human review; the report button always works |

**Total expected cost: 198,000 KZT.** The expected extra work is about 74 h, but the reserve is 51 h. If all risks happen, cutting alerts (R6) saves 14 h, and the other 9 h mean about half an hour more per person per week. **Budget:** a server in Kazakhstan costs about 28,000 KZT for two months; the team must decide who pays. R2, R5 and R10 stay in the repository register.

