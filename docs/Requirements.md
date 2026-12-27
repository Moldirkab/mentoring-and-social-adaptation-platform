# Requirements Specification

## 1. Purpose and scope

This document defines what the mentoring and social adaptation platform must do (functional requirements) and how well it must do it (non-functional requirements). It covers user accounts, roles and permissions, mentor discovery and matching, communication, mentoring sessions, notifications and the planned AI functionality.

### 1.1 How to read a requirement

| Field | Meaning |
|---|---|
| **ID** | Unique and stable. `FR-xx` is functional, `NFR-xx` is non-functional. An ID is never reused for a different requirement. The number shows when a requirement was added, not its importance. Requirements are grouped by feature and sorted by number inside each group, so numbers can jump between groups. They are not renumbered, because code comments and project documents refer to them. Section 1.5 lists all IDs in number order. |
| **Priority** | MoSCoW. **M** (must) is mandatory for the diploma release. **S** (should) is important but the release is acceptable without it. **C** (could) is desirable if time allows. **W** (won't) is out of scope for this release and listed so the boundary is explicit. |
| **Acceptance criterion** | A condition that is either met or not met. Written as *Given / When / Then* or as a numeric threshold. |
| **Verify** | How fulfilment is checked: **T** automated test (unit, API or end-to-end), **L** load or performance test, **S** security scan or security test, **I** inspection of code, configuration or logs, **U** usability test with participants. |

A mandatory (M) requirement counts as fulfilled only when every part of its acceptance criterion passes. Every M requirement has at least one automated check (T, L or S) unless the Verify column says otherwise.

### 1.2 Roles

| Role | Who | Key constraint |
|---|---|---|
| Mentee (minor) | Orphanage resident or boarding school student aged 10–17 | Account is created only by orphanage / boarding school staff, together with the consent of the child's legal representative. Can sign in with a username, because many children have no email |
| Mentee (adult) | Graduate aged 18–23 | May self-register with proof of living or studying in an orphanage or boarding school. Any coordinator can review the application; after approval the graduate belongs to that coordinator's organisation |
| Mentor | Adult volunteer (18+), citizen of Kazakhstan | Application states: `draft` → `pending` → `approved` / `rejected`; an approved mentor can be `suspended`. Only `approved` mentors can be matched or contacted. One mentor works with one mentee at a time. Does not belong to an organisation |
| Coordinator | Staff of a partner NGO | Sees only the data of their own organisation, except mentors and graduates who are waiting for approval: any coordinator can review any of these applications. Verifies mentors, proposes matches and monitors pairs. Does not activate a pair for a minor alone |
| Orphanage / boarding school staff | Staff of the child's institution | Registers minor mentees of their own institution and records the consents. Follows the child's pair. No pair for a minor without the consent of the child and the institution |
| Guardianship officer | Representative of the guardianship body | Uploads the home inspection and conclusion, gives consent to a pair, registers the three-party agreement. Legal decision-maker for pair activation |
| Administrator | Technical administrator of the platform | Manages organisations, accounts and settings; does not read chat content |

Each user has exactly one role. A user belongs to exactly one organisation, except mentors, graduates who are not approved yet, the administrator and the guardianship officer.

### 1.3 Check against ISO/IEC/IEEE 29148

The requirements were reviewed against the characteristics of individual requirements and of a requirement set in ISO/IEC/IEEE 29148:2018.

| Characteristic | Result of the check | Action |
|---|---|---|
| Conforming, uniquely identified | 68 IDs, all unique, one template | None. The text uses "can" and "is" instead of "shall"; this is a deliberate choice for all requirements |
| Verifiable | Every active requirement has an acceptance criterion and a verification method | None |
| Unambiguous | NFR-03, NFR-05, NFR-11, NFR-12, NFR-13 and NFR-20 used words such as "fast" or "easy" | Replaced with measurable values |
| Complete | NFR-02 had no law, NFR-11 had no retention period | Law added; 12 months proposed (section 1.4) |
| Singular | FR-01, FR-03 and FR-06 contain several related conditions | Kept, because the IDs are already used in code comments and documents. Each condition gets its own test |
| Correct (traceable to a source) | FR-03 comes from Order No. 97, paragraph 8, and FR-23 (one mentor, one child) from paragraph 17. FR-05, FR-07, FR-08, FR-09 and FR-12 come from the interviews in `relevance-evidence.md`, section 3.7 | None |
| Consistent (set) | FR-43 contradicted the planned safety alerts | FR-43 withdrawn, FR-44 to FR-47 added |

### 1.4 Open issues

| # | Issue | Affects | Who decides |
|---|---|---|---|
| 1 | Approval of safety alerts, because they check messages of minors | FR-44 to FR-47 | Supervisor |
| 2 | A child belongs to an orphanage, and a coordinator sees only their own NGO. The link between the two organisations is not defined | FR-18, FR-05 | Team, supervisor |
| 3 | What happens to an active pair when a consent is revoked | FR-13, FR-06 | Supervisor |
| 4 | Retention period of 12 months | NFR-11 | Partner organisations |
| 5 | Who creates accounts of guardianship officers. FR-48 covers only coordinators and staff | FR-48, FR-13 | Team |
| 6 | Order No. 97 also asks for certificates of people who live with the applicant. They are not collected | FR-03 | Supervisor |
| 7 | Law No. 94-V restricts paper copies of identity documents (article 7) and requires storage in Kazakhstan (article 12). Check digital copies and the hosting location | FR-03, NFR-02, NFR-16 | Supervisor |
| 8 | The consent record must contain all fields required by article 8 of Law No. 94-V | FR-13 | Team, supervisor |
| 9 | Whether Law No. 230-VIII "On Artificial Intelligence" covers alerts based on keyword rules | FR-44 to FR-47 | Supervisor |

### 1.5 All requirements in number order

| ID | Section | Priority |
|---|---|---|
| FR-01 | 2.1 | M |
| FR-02 | 2.1 | M |
| FR-03 | 2.3 | M |
| FR-04 | 2.3 | M |
| FR-05 | 2.3 | M |
| FR-06 | 2.3 | M |
| FR-07 | 2.4 | M |
| FR-08 | 2.4 | M |
| FR-09 | 2.5 | M |
| FR-10 | 2.5 | S |
| FR-11 | 2.5 | S |
| FR-12 | 2.6 | M |
| FR-13 | 2.1 | M |
| FR-14 | 2.1 | M |
| FR-15 | 2.1 | M |
| FR-16 | 2.1 | S |
| FR-17 | 2.2 | M |
| FR-18 | 2.2 | M |
| FR-19 | 2.2 | M |
| FR-20 | 2.2 | C |
| FR-21 | 2.3 | M |
| FR-22 | 2.3 | S |
| FR-23 | 2.3 | M |
| FR-24 | 2.3 | S |
| FR-25 | 2.4 | M |
| FR-26 | 2.4 | M |
| FR-27 | 2.4 | C |
| FR-28 | 2.4 | C |
| FR-29 | 2.5 | M |
| FR-30 | 2.5 | M |
| FR-31 | 2.5 | S |
| FR-32 | 2.6 | M |
| FR-33 | 2.6 | S |
| FR-34 | 2.6 | C |
| FR-35 | 2.7 | S |
| FR-36 | 2.7 | C |
| FR-37 | 2.7 | M (if AI enabled) |
| FR-38 | 2.7 | M (if AI enabled) |
| FR-39 | 2.7 | M (if AI enabled) |
| FR-40 | 2.7 | M (if AI enabled) |
| FR-41 | 2.7 | S |
| FR-42 | 2.7 | S |
| FR-43 | 2.7 | withdrawn |
| FR-44 | 2.7.1 | S |
| FR-45 | 2.7.1 | M (if alerts enabled) |
| FR-46 | 2.7.1 | M (if alerts enabled) |
| FR-47 | 2.7.1 | M (if alerts enabled) |
| FR-48 | 2.1 | M |
| NFR-01 | 3 | M |
| NFR-02 | 3 | M |
| NFR-03 | 3 | S |
| NFR-04 | 3 | M |
| NFR-05 | 3 | S |
| NFR-06 | 3 | S |
| NFR-07 | 3 | C |
| NFR-08 | 3 | M |
| NFR-09 | 3 | S |
| NFR-10 | 3 | M |
| NFR-11 | 3 | S |
| NFR-12 | 3 | M |
| NFR-13 | 3 | S |
| NFR-14 | 3 | M |
| NFR-15 | 3 | M |
| NFR-16 | 3 | M |
| NFR-17 | 3 | S |
| NFR-18 | 3 | S |
| NFR-19 | 3 | S |
| NFR-20 | 3 | C |

## 2. Functional requirements

### 2.1 User accounts

| ID | Requirement | Priority | Acceptance criterion | Verify |
|---|---|---|---|---|
| FR-01 | Users can register and sign in with email and password. Minor mentees sign in with a username or, if they have one, an email. Each account has exactly one of the roles in section 1.2. | M | Given a registered user of each role, when they sign in with valid credentials, then they receive a session and see only the navigation sections of their role (one automated test per role). Invalid credentials return a generic error that does not reveal whether the email exists. | T |
| FR-02 | A mentee under 18 can be registered only by orphanage or boarding school staff. A graduate aged 18–23 can register themselves, uploads at least one document that proves the stay in the institution, and becomes a mentee only after a coordinator approves the application. | M | Given the self-registration form, when a birth date under 18 is entered, then registration is rejected with an explanation and no account is created. Given a staff member, when they register a 15-year-old mentee, then the account is created in the staff member's institution. Given a user of any other role, the same request is rejected with 403. Given a graduate's application without a document, submission is rejected. Given a submitted application, when a coordinator approves it, then the graduate becomes a mentee of the coordinator's organisation; when it is rejected, a comment is required and the graduate can correct and resubmit it. | T |
| FR-13 | A mentee under 18 is registered only together with the consent of their legal representative (head of the institution, parent or guardian) to the processing of the child's personal data. A pair for the minor becomes active only after the consent of the child, the institution and the guardianship body and the registered three-party agreement are recorded. | M | Given a registration without the legal representative's consent (who gave it, date, and a scanned document or reference number), then it is rejected and no account is created; with it, the account is created and active. Given a pair for a minor without the consent of the child, the institution or the guardianship body, or without the registered agreement, pair activation is rejected. | T |
| FR-14 | Email verification and password reset by a one-time link. | M | A new self-registered account cannot sign in until the email is verified. A reset link works once and expires after 60 minutes; a second use or a late use is rejected. | T |
| FR-15 | Users can view and edit their own profile (name, city, interests, availability, preferred language, "about me"). Birth date and role can be changed only by a coordinator or administrator. | M | Given a mentee, when they change their interests, then the change is saved and used by the next matching run. When they try to change their birth date or role through the API, then the request is rejected with 403. | T |
| FR-16 | A coordinator can deactivate an account; the user can request deletion of their data. | S | Given a deactivated account, sign-in fails and the user disappears from matching results. A deletion request appears in the coordinator's queue and, once confirmed, personal fields are anonymised within 30 days (see NFR-11). | T |
| FR-48 | Coordinators and orphanage / boarding school staff join only by an email invitation from the administrator. | M | Given an invitation, when the user opens the link and sets a password, then the account becomes active with the role and organisation chosen by the administrator. The link works once and expires after 72 hours; a second use or a late use is rejected. Public registration cannot create these roles. | T |

### 2.2 Roles and permissions

| ID | Requirement | Priority | Acceptance criterion | Verify |
|---|---|---|---|---|
| FR-17 | Every API operation checks the user's role on the server according to the permission matrix in section 2.2.1. | M | For every endpoint, an automated test calls it as each of the seven roles (minor mentee, adult mentee, mentor, coordinator, orphanage / boarding school staff, guardianship officer, administrator) and as an unauthenticated client; 100% of the results match the matrix. | T, S |
| FR-18 | Data is isolated by organisation and by pair: a coordinator sees only their organisation (mentors and graduates who are not approved yet are the exception: they have no organisation, and every coordinator sees their submitted applications); a mentor sees a mentee only while they share an active pair. | M | Given coordinator A of organisation 1, when they request a pair, mentee profile or chat of organisation 2 (including by changing an ID in the URL), then the response is 403 or 404 and no data is returned. Given a mentor whose pair has ended, when they open the mentee's profile, then access is denied. | T, S |
| FR-19 | The administrator manages organisations, coordinator accounts and role assignments. | M | Given an administrator, when they create an organisation and a coordinator for it, then the coordinator can sign in and sees an empty organisation. Every role change is written to the audit log with author, old role, new role and time. | T |
| FR-20 | Coordinators can enable a second sign-in factor (one-time code); the administrator can make it mandatory for coordinators. | C | When the setting is on, a coordinator who enters only a password cannot reach any coordinator page. | T |

#### 2.2.1 Permission matrix

R = read, W = create or change, own = only own records, pair = only within own active pair, org = only within own organisation, — = no access.

| Resource | Mentee | Mentor | Coordinator | Orphanage / boarding school staff | Guardianship officer | Administrator |
|---|---|---|---|---|---|---|
| Own profile | R W | R W | R W | R W | R W | R W |
| Mentee profiles | own | pair (R) | org (R W; cannot register minors) | org (R W) | — | — (account fields only) |
| Graduate application and documents | own (R W) | — | not approved: all; approved: org (R, decision) | — | — | — |
| Mentor application and documents | — | own (R W) | all (R, decision) | — | home inspection and conclusion (W) | — |
| Consents and three-party agreement | own (R) | own agreement (R) | org (R) | org (R W: consents of the legal representative, child and institution) | R W: guardianship consent, agreement | — |
| Matching recommendations | — | — | org | — | — | — |
| Pairs | own (R) | own (R) | org (R W) | org (R) | R, consent | — |
| Chat messages | pair (R W) | pair (R W) | org (R, moderate) | — | — | — |
| Meetings and notes | pair (R W); notes R only if shared | pair (R W) | org (R) | — | — | — |
| Goals and skill tracks | own (R W) | pair (R) | org (R W) | — | — | — |
| Complaints | own (W, R own) | own (W, R own) | org (R W) | — | — | — |
| Safety alerts | — | — | org (R, review) | — | — | — |
| Audit log | — | — | org (R) | — | — | R |
| Organisations, roles, settings | — | — | — | — | — | R W |

### 2.3 Mentor discovery and matching

| ID | Requirement | Priority | Acceptance criterion | Verify |
|---|---|---|---|---|
| FR-03 | A mentor applicant fills in a questionnaire (motivation, experience, interests, city, format, availability) and uploads the documents required by paragraph 8 of the Rules approved by Order No. 97: application, identity document, health, narcology and psychiatric certificates, criminal record certificate and income certificate. A married applicant also uploads the spouse's consent and certificates. The consent of the spouse is not required if family relations have ended or the spouses have lived apart for more than a year. The applicant consents to personal data processing before uploading documents. An application is a draft until the applicant submits it, and it has a visible review status. | M | Given a draft, the applicant sees which required documents are still missing and cannot submit it until all are uploaded. Given a draft, a coordinator cannot see it. Given a submitted application, the applicant sees the status `pending` and can no longer change it. Uploading documents never approves the application. Given an unmarried applicant, when they upload a spouse document, then it is rejected. Given a mentor in any status other than `approved`, when a coordinator tries to put them in a pair, then the action is rejected. | T |
| FR-04 | The coordinator approves or rejects a mentor application with a comment. | M | When the coordinator approves or rejects, then a comment is required, the decision is stored with author and timestamp, and the applicant is notified (FR-12). A rejected mentor cannot be found in mentor search or recommendations. | T |
| FR-05 | For a selected mentee the coordinator receives the top 5 recommended mentors, ranked by a weighted score over interests, city, availability and preferences, with the score shown per criterion. | M | Given the reference test dataset (synthetic profiles with a precomputed expected ranking), when recommendations are requested, then the 5 mentors and their order match the reference and each result shows the per-criterion scores that sum to the total. | T |
| FR-06 | The coordinator creates, pauses and ends a pair. The coordinator chooses the mentor; the system never creates a pair by itself. A mentor and a mentee can each have only one active pair at a time. A pair for a minor stays inactive until the consents and the agreement in FR-13 are recorded. | M | When a pair becomes active, both participants are notified and the chat opens. Given a mentor or a mentee who already has an active pair, activating a second pair is rejected. Given a pair for a minor without all consents, the chat stays closed. When a pair is paused, messages cannot be sent. When a pair is ended, both participants lose chat access, and the reason is stored. There is no code path that creates a pair without a coordinator action (checked by test and code inspection). | T, I |
| FR-21 | The coordinator can browse and filter approved mentors by city, meeting format (online, offline), interests, availability and whether the mentor has no active mentee. | M | Given a test set of 20 approved mentors, when the coordinator filters by city = Almaty and format = offline, then exactly the mentors that satisfy both filters are listed. Mentors in other statuses never appear. | T |
| FR-22 | A mentee can state matching preferences (interests, preferred format, preferred mentor gender, topics they need help with). Mentees do not browse or contact mentors directly. | S | Given a mentee with saved preferences, the next recommendation run uses them as filters or criteria (visible in the score breakdown). No API endpoint returns a list of mentors to a mentee. | T |
| FR-23 | Matching applies hard filters before scoring: mentor is `approved`, same city or online format, at least one overlapping time slot, and the mentor has no active pair (one mentor works with one mentee at a time). | M | Given a test dataset in which 4 mentors violate one filter each, when recommendations are requested, then none of those 4 mentors appears in the result. | T |
| FR-24 | The coordinator can change the criterion weights for their organisation. | S | When the weight of "shared interests" is set to 0, then the ranking for the reference dataset changes to the reference ranking computed without that criterion. | T |

### 2.4 Communication

| ID | Requirement | Priority | Acceptance criterion | Verify |
|---|---|---|---|---|
| FR-07 | Mentor and mentee of an active pair exchange text messages in an in-platform chat. The coordinator of the organisation can view the chat, and both participants are told so before the first message. | M | Given an active pair, a message sent by one participant appears for the other (latency in NFR-12). Given a new pair, the chat shows a moderation notice that must be acknowledged before the first message can be sent. Given a coordinator of the organisation, they can open the chat history. | T |
| FR-08 | A "Report a problem" button is available in the chat and in the profile. A report reaches the coordinator marked as urgent. | M | Given a mentee, when they submit a report (with or without text), then a complaint with status `new` and flag `urgent` is created, the coordinators receive a safety notification (section 2.6.1), and the reporter sees a confirmation. The reported user is not notified. | T |
| FR-25 | Users can message only the other member of their own active pair; there is no direct messaging between arbitrary users. | M | Given a mentor, when they try to send a message to a mentee who is not in their active pair (through the UI or API), then the request is rejected with 403 and nothing is stored. | T, S |
| FR-26 | The coordinator can handle a complaint: change its status (`new`, `in_progress`, `resolved`), add notes, hide a message, and pause the pair. | M | When the coordinator hides a message, then neither participant sees it and the original stays available to the coordinator. Every status change is logged with author and time. | T |
| FR-27 | The chat warns users when a message contains a phone number, a messenger handle or an external link, and reminds them that communication should stay on the platform. | C | Given the message "write me on +7 701 123 4567", when it is sent, then the sender sees a warning and the message is flagged for the coordinator. | T |
| FR-28 | Participants can attach images or PDF files to chat messages. | C | Files over 10 MB or of other types are rejected; accepted files are stored privately (NFR-16). | T |

### 2.5 Mentoring sessions

| ID | Requirement | Priority | Acceptance criterion | Verify |
|---|---|---|---|---|
| FR-09 | A participant of an active pair schedules a meeting (date, time, duration, format, place or video link). The meeting appears for both participants and a reminder is sent 24 hours before. | M | Given a meeting scheduled for tomorrow at 15:00, then it appears in both participants' calendars, and reminder notifications are created between 14:55 and 15:05 today (scheduler test with a controlled clock). | T |
| FR-10 | The mentee has personal goals and skill tracks (finance, housing, documents, work) with progress. | S | Given a track with 4 lessons, when the mentee completes the second lesson, then progress shows 50%. The mentor of the active pair can see the progress but cannot change it. | T |
| FR-11 | The coordinator dashboard lists the organisation's pairs with the date of last contact (message or held meeting) and highlights pairs inactive for 14 days or more. | S | Given a test pair whose last message and last held meeting are 14 days old, it appears in the alert list; a pair with a message 13 days ago does not. | T |
| FR-29 | A meeting has a status: `proposed`, `confirmed`, `held`, `cancelled`, `missed`. The other participant confirms or declines a proposed meeting. | M | Given a proposed meeting, when the mentee confirms, then the status becomes `confirmed` and the mentor is notified. A meeting whose end time has passed without a status update is shown to the mentor as "awaiting outcome". | T |
| FR-30 | After a meeting the mentor records a short note (topic, outcome, any concern). Notes are visible to the coordinator; a note is visible to the mentee only if the mentor marks it as shared. | M | Given a held meeting without a note 48 hours after its end, the mentor receives a reminder. A note with the "concern" flag creates a safety notification for the coordinator. A mentee cannot read an unshared note through the UI or API. | T |
| FR-31 | After a meeting the mentee can give optional feedback: a 1–5 rating and a comment. | S | Feedback is stored for the meeting and visible only to the coordinator. Submitting no feedback does not block any action. | T |

### 2.6 Notifications

| ID | Requirement | Priority | Acceptance criterion | Verify |
|---|---|---|---|---|
| FR-12 | The platform sends in-app and email notifications for the events in section 2.6.1. Users can turn off email for non-safety events but cannot turn off safety notifications. | M | Given a user who turned off email, when a meeting reminder is triggered, then only the in-app notification is created. When a safety event is triggered for a coordinator, then both channels are used regardless of preferences. The settings page shows safety notifications as locked. | T |
| FR-32 | An in-app notification centre shows notifications with read/unread state, newest first. | M | Given 3 unread notifications, the counter shows 3; after opening one, it shows 2. | T |
| FR-33 | Urgent safety notifications (complaint, flagged note, flagged message) are escalated: if no coordinator acknowledges within 24 hours, the notification is sent to all coordinators of the organisation and to the administrator. | S | Given an urgent complaint not acknowledged for 24 hours (controlled clock), then escalation notifications are created for every coordinator of the organisation and the administrator. | T |
| FR-34 | Optional SMS or push channel for urgent safety notifications. | C | When the channel is configured, an urgent notification is passed to the gateway; when it is not configured, nothing fails and email is used. | T |

#### 2.6.1 Notification events

| Event | Recipients | Channels | Safety (cannot be turned off) |
|---|---|---|---|
| Mentor application approved or rejected (FR-04) | Applicant | In-app, email | No |
| Pair created, paused or ended (FR-06) | Mentor, mentee | In-app, email | No |
| New chat message (FR-07) | Other participant | In-app (email digest if unread for 12 h) | No |
| Meeting proposed, confirmed, cancelled (FR-29) | Other participant | In-app, email | No |
| Meeting reminder 24 h before (FR-09) | Both participants | In-app, email | No |
| Meeting note missing after 48 h (FR-30) | Mentor | In-app | No |
| Complaint submitted (FR-08) | Coordinators of the organisation | In-app, email, SMS/push if configured | **Yes** |
| Note or message flagged as a concern (FR-27, FR-30) | Coordinators of the organisation | In-app, email | **Yes** |
| Safety alert created (FR-44) | Coordinators of the organisation | In-app, email | **Yes** |
| Pair inactive for 14 days (FR-11) | Coordinator | In-app | No |
| Escalation of an unacknowledged urgent item (FR-33) | All coordinators, administrator | In-app, email | **Yes** |
| Password reset, email verification (FR-14) | User | Email | **Yes** |

### 2.7 Planned AI functionality

AI features extend the weighted matching in FR-05 and are planned after the baseline works. Their priority is S or C, but the safety constraints FR-37 to FR-40 are **mandatory whenever any AI feature is enabled**: an AI feature may not be switched on in a release where these constraints fail.

| ID | Requirement | Priority | Acceptance criterion | Verify |
|---|---|---|---|---|
| FR-35 | Semantic ranking: profile texts (interests, goals, "about me") are converted to embeddings, and candidates that pass the hard filters (FR-23) are re-ranked by a combination of the weighted score and cosine similarity. | S | Given the reference dataset with expected semantic matches (for example "wants to become a programmer" and "software developer"), the expected mentor is in the top 5 in at least 8 of 10 reference cases. | T |
| FR-36 | An LLM re-ranks the top candidates and writes a short justification (at most 300 characters) for each of the top 5, shown next to the per-criterion scores and labelled "AI suggestion". | C | Every recommendation produced with the LLM shows the label and a justification of at most 300 characters. A justification that mentions a fact not present in either profile counts as an error; on the reference dataset, at most 1 of 50 justifications is an error (manual review). | T, I |
| FR-37 | **Human decision.** AI output is advisory only. The coordinator chooses the mentor and confirms the pair; the system never creates, changes or ends a pair, approves a mentor or rejects a mentee based on AI output alone. | M (if AI enabled) | Given AI recommendations, no pair exists until the coordinator presses "Create pair". Code inspection shows that the matching module has no write access to pairs or applications. When the coordinator chooses a mentor outside the AI top 5, the action succeeds and an optional reason is stored. | T, I |
| FR-38 | **Data minimisation for external AI services.** Only pseudonymised interest and goal text is sent to an external LLM or embedding API. Names, contacts, birth dates, documents, chat messages and meeting notes are never sent. | M (if AI enabled) | An automated test captures all outgoing requests to the AI provider during a matching run and checks that none contains the test names, emails, phone numbers, birth dates or document identifiers. | T, I |
| FR-39 | **Minors.** No personal data of mentees under 18 is sent to an external LLM or embedding API. For them, matching uses the weighted baseline or a self-hosted embedding model. Sending minors' data to an external provider would require a separate, approved data protection plan and is out of scope for this release. | M (if AI enabled) | Given a 16-year-old mentee, when recommendations are requested, then zero requests are made to the external AI provider (checked with a mock that fails the test on any call) and the results are still returned. | T |
| FR-40 | **Fallback.** If the AI service is unavailable or does not answer within 5 seconds, the coordinator gets the weighted baseline result (FR-05) with a notice that AI ranking was not used. | M (if AI enabled) | Given a mocked AI provider that times out, when recommendations are requested, then the baseline top 5 is returned within the NFR-13 limit and the notice is shown. | T |
| FR-41 | **Evaluation log.** Each recommendation run stores the candidates, scores, whether AI was used, and which mentor the coordinator finally chose. | S | After 10 test runs, a report shows the share of pairs where the chosen mentor was in the top 5 (agreement rate), separately for AI and baseline runs. | T |
| FR-42 | The administrator can switch AI features on or off per organisation. | S | When AI is off, no request reaches the AI provider and the UI shows only baseline scores. | T |
| FR-43 | *Withdrawn in PA2.* It excluded any analysis of chat messages. Replaced by FR-44 to FR-47. | — | — | — |

#### 2.7.1 Safety alerts in chat

The first version uses keyword rules. A self-hosted machine learning model may replace the rules later. FR-45 to FR-47 are **mandatory whenever alerts are enabled**. This section needs the supervisor's approval (section 1.4).

| ID | Requirement | Priority | Acceptance criterion | Verify |
|---|---|---|---|---|
| FR-44 | The platform checks new chat messages for defined risk indicators (bullying, threats, self-harm, boundary violations such as a request for secrecy) in Kazakh, Russian and English, and creates a safety alert with risk type and severity. | S | Given the fixed synthetic test set, every message that matches a rule creates exactly one alert linked to that message, and precision and recall per risk type are reported. If the check fails, the message is still delivered. | T |
| FR-45 | **Human decision.** An alert is only shown to the coordinator of the organisation, who reviews it. The system never blocks a message, pauses a pair or changes an account because of an alert. | M (if alerts enabled) | Given an alert, the pair, the accounts and the message stay unchanged until a coordinator acts. The review is stored with author, time and status. Mentor and mentee cannot read alerts (403). | T, I |
| FR-46 | Both participants are told about the automatic check before the first message. | M (if alerts enabled) | Given a new pair, the moderation notice (FR-07) mentions the automatic check, and no message can be sent until it is acknowledged. | T |
| FR-47 | Chat text is not sent to external services for this check and is not used to train a model. | M (if alerts enabled) | An automated test captures outgoing requests while messages are checked and finds none that contain message text. | T, I |

### 2.8 Out of scope (won't have in this release)

- Native iOS and Android apps (the web client is responsive instead, NFR-04).
- Built-in video calls; the platform stores only a link to an external service (FR-09).
- Automatic pairing without a coordinator (excluded by FR-37).
- AI chat with mentees, and safeguarding decisions made by AI (FR-45).
- Payments or donations.

## 3. Non-functional requirements

| ID | Category | Requirement | Priority | Acceptance criterion | Verify |
|---|---|---|---|---|---|
| NFR-01 | Security | Passwords hashed with Argon2id (or bcrypt); HTTPS only; short-lived access tokens with refresh rotation; sign-in rate limited. | M | Inspection shows no plain or reversible passwords in the database. HTTP requests are redirected to HTTPS. Access tokens expire after at most 15 minutes. After 5 failed sign-ins in 15 minutes, further attempts are throttled. An OWASP ZAP baseline scan of the test deployment reports 0 high-severity findings. | I, S, T |
| NFR-02 | Privacy | Personal data is processed according to the Law of the Republic of Kazakhstan No. 94-V of 21 May 2013 "On Personal Data and Their Protection" (current edition). Every view of a minor's profile and every change to sensitive data is written to an audit log. | M | Given a coordinator opening a 15-year-old's profile, an audit record with user, record, action and time is created. The audit log cannot be edited or deleted through the application (API test). | T, I |
| NFR-03 | Performance | 95% of API responses take less than 500 ms with 100 concurrent users. | S | A load test with 100 concurrent virtual users over 10 minutes on the reference environment shows p95 response time under 500 ms and an error rate under 1%. | L |
| NFR-04 | Responsiveness | Key scenarios work on screens from 360 px wide. | M | End-to-end tests for sign-in, chat, scheduling a meeting and reporting a problem pass at 360×640 and at 1280×800, with no horizontal scrolling. | T |
| NFR-05 | Usability | Mentees (18+) and coordinators rate the platform at least 68 on the System Usability Scale. | S | In a usability test with at least 5 participants, the mean System Usability Scale score is at least 68 and at least 80% of the tasks are completed without help. | U |
| NFR-06 | Localisation | Russian is the first interface language; Kazakh and English can be added without code changes. | S | Inspection finds no hard-coded UI strings outside translation files. Switching the language setting changes all labels on the tested screens. | I, T |
| NFR-07 | Accessibility | Contrast, labels and keyboard navigation follow [WCAG 2.1 AA](https://www.w3.org/TR/WCAG21/). | C | Lighthouse accessibility score of at least 90 on the 5 key pages; all form fields have labels. | T |
| NFR-08 | Access control | Broken access control (changing IDs to reach other users' data) is prevented. | M | The access-control test suite (FR-17, FR-18) runs in CI on every merge and passes 100%; a manual test of 10 endpoints with changed IDs returns no foreign data. | T, S |
| NFR-09 | Availability | The pilot deployment is available during the evaluation period. | S | Uptime of at least 99% per month, measured by an external health check on `/health`. | I |
| NFR-10 | Backup and recovery | Data can be restored after a failure. | M | Automatic daily database backup (data loss at most 24 hours). A restore into an empty environment completes in under 4 hours and the restored data passes a consistency check. | T, I |
| NFR-11 | Data retention | Data of ended pairs and deleted accounts is removed or anonymised after a fixed retention period. | S | A scheduled job anonymises or deletes messages, notes and documents of pairs ended more than 12 months ago (proposed value, see section 1.4); a test with a controlled clock shows the records are removed. | T |
| NFR-12 | Real-time chat | 95% of chat messages are displayed to the other participant in less than 2 s, and no message is lost after reconnection. | M | With 50 active pairs sending messages, the time from send to display for the other participant is under 2 s for 95% of messages. If the real-time connection drops, messages are delivered after reconnection without loss. | L, T |
| NFR-13 | Matching response time | 95% of recommendation requests take less than 1 s with 500 mentors. | S | Baseline matching (FR-05) over 500 mentors returns in under 1 s (p95). With AI ranking (FR-35, FR-36), the result or the fallback (FR-40) returns in under 10 s (p95). | L |
| NFR-14 | Explainability | Every recommendation can be explained to the coordinator. | M | Every item in the top 5 shows the score for each criterion; AI-assisted items also show the label and justification (FR-36). No recommendation is shown without a breakdown (UI test). | T |
| NFR-15 | Logging | Application logs support troubleshooting without exposing personal data. | M | Inspection of the logs produced by the full test suite finds no passwords, tokens, message texts or document contents; every request log line has a request ID. | I, T |
| NFR-16 | File security | Uploaded documents are stored privately and checked on upload. | M | Only PDF, JPG and PNG up to 10 MB are accepted. The storage bucket is not publicly readable. Documents are served only through signed links that expire after at most 5 minutes. Mentor documents are served only to the mentor and to coordinators; documents of a mentee only to the roles allowed by the permission matrix in section 2.2.1. | T, S |
| NFR-17 | Maintainability | The code is testable and documented. | S | Automated test coverage of the business-logic layer is at least 70%. The API is described by an OpenAPI specification generated from the code. A linter runs in CI with zero errors. | T, I |
| NFR-18 | Portability | The platform can be started in a new environment in a repeatable way. | S | A new developer starts the whole system with one documented command (for example `docker compose up`) and the end-to-end smoke test passes. Configuration comes from environment variables; no secrets are stored in the repository. | T, I |
| NFR-19 | Compatibility | The web client works in current browsers. | S | End-to-end tests pass in the latest versions of Chromium, Firefox and WebKit (Safari engine). | T |
| NFR-20 | Scalability | The system meets NFR-03 and NFR-12 with 1,000 registered users and 500 active pairs. | C | A load test with 1,000 registered users across 10 organisations and 500 active pairs meets the NFR-03 and NFR-12 thresholds. | L |

## 4. Summary by priority

| Priority | Functional | Non-functional | Total |
|---|---|---|---|
| M (must) | 31 (4 apply when AI is enabled, 3 when alerts are enabled) | 9 | 40 |
| S (should) | 11 | 9 | 20 |
| C (could) | 5 | 2 | 7 |
| Withdrawn | 1 | 0 | 1 |
| **Total** | **48** | **20** | **68** |

The tables in sections 2 and 3 are binding. Sections 5 and 6 only explain them.

## 5. Security and Maintainability

### 5.1 Security Updates

**Aligned with NFR-01**

Passwords must be hashed using Argon2id or bcrypt. The platform must enforce HTTPS, use short-lived access tokens with refresh-token rotation, and implement sign-in rate limiting.

### 5.2 API Documentation and Maintainability

**Aligned with NFR-17**

The API must be documented using an OpenAPI specification generated directly from the code. Automated test coverage of the business-logic layer must reach at least 70%. A linter must run in the CI pipeline with zero errors.

### 5.3 Portability and Deployment

**Aligned with NFR-18**

The platform must support repeatable environment setup through containerization, for example, using `docker compose up`. Configuration must be managed through environment variables, and no secrets may be stored in the repository.

## 6. Final Technology Selection: AI Integration

### 6.1 AI and Embedding Support

**Aligned with FR-35, FR-38, and FR-39**

If AI features, such as semantic ranking or LLM-based justifications, are enabled, the technology stack must support integration with external or self-hosted embedding and large language model (LLM) APIs.

The implementation must enforce the data-minimisation requirements defined in the functional requirements:

- Personal data of mentees under 18 must not be sent to external AI providers.
- Names, contact details, birth dates, documents, chat messages, and meeting notes must not be sent to external AI services.
- Only permitted pseudonymised interest and goal text may be transmitted to an external provider.
- If external AI services are unavailable, the system must fall back to the weighted baseline matching approach, as specified in FR-40.
