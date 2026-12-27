# AI Use Log

**Project:** Guiding Star — Mentoring and Social Adaptation Platform (Capstone Project)  
**Tool:** Claude (Anthropic) — [claude.ai](https://claude.ai)  
**Used for:** PA1 Report — Problem Definition and Related Work

## How AI Was Used

- **Report preparation:** Structuring the PA1 report according to the assignment requirements.
- **Writing assistance:** Drafting, editing, shortening, and improving text and tables in Sections 1–6.
- **Literature review:** Brainstorming search terms, organising related work into themes, comparing baseline metrics, and improving the presentation of the literature review.
- **Review:** Checking the final report against the PA1 requirements and identifying inconsistencies or missing information.

## What AI Was NOT Used For

- **Interview data:** All three interviews (D1–D3) were conducted by the capstone project team.
- **Literature research:** Selecting and verifying sources, reading primary papers, checking the accuracy of findings, and deciding which literature to include.
- **Project data:** Generating contribution records, test results, or other project-specific data.
- **Final decisions:** Making final decisions about the capstone project's architecture, matching approach, and scope. These decisions were made by the team.

## Key Prompts

| Date        | Section                 | Prompt (Summary)                                                                                                                                                                                                                                                                                                      | What the Team Did with the Result                                                            |
| ----------- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| 20 Dec 2026 | 5. Technology, 6. Scope | Revise the architecture description and technology comparison table to reflect the planned three-microservice architecture. Clarify that Identity & Vetting and Matching are the focus of the current course MVP, that matching will use a rule-based approach, and that ML-based matching is planned as future work. | Reviewed and confirmed the architecture, matching approach, and MVP scope as team decisions. |
| 20 Dec 2026 | 2. Relevance            | Based on the three interview summaries provided by the team, prepare concise documentation of the interview findings.                                                                                                                                                                                                 | Reviewed the generated text and used the team's interview data to document findings F6–F9.   |
| 20 Dec 2026 | All sections            | Review the completed PA1 report against the assignment requirements, identify inconsistencies or missing information, and suggest corrections.                                                                                                                                                                        | Reviewed the suggestions and corrected the Git tag, findings table, and AI-use statement.    |

---

_AI was used as an assisting tool for writing, organisation, and review of the capstone project's PA1 documentation. The team remained responsible for conducting research, collecting project data, verifying sources, making technical decisions, and preparing the final report._

---

# PA2 Report — Project Plan, Requirements and Design

**Tool:** Claude (Anthropic) — [claude.ai](https://claude.ai)

## How AI Was Used

- **Report:** drafting, editing and shortening all sections.
- **Requirements:** checking the SRS against ISO/IEC/IEEE 29148, replacing vague wording, proposing FR-44 to FR-48.
- **Diagrams:** drafting the system context, use case, component, deployment, ER and sequence diagrams.
- **Architecture decisions:** drafting the text of ADR-1 to ADR-4.
- **Project plan and risks:** proposing the weekly plan, hours, costs, risks and responses.
- **Sources:** searching for papers, standards and laws.
- **Checks:** comparing the report with the repository and YouTrack, running the existing tests.

## What the Team Did

- Chose the scope, the division of work and the final 10-week plan.
- Decided to include safety alerts and to move goals out of this course.
- Reviewed and corrected the diagrams and the report.
- Ran the backend tests with Docker and the prototype tests on 27 December 2026.

## Key Prompts

| Date           | Section                       | Prompt (Summary)                                                                                                                                       |
| -------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 25–26 Dec 2026 | 8. Project plan               | Prepare a 10-week plan starting on 7 December. Moldir does mentor and coordinator registration, Assem does child registration, Anel does the frontend. |
| 25–26 Dec 2026 | 8. Project plan               | Finish the identity service and email first, then matching, meetings and notes. Add chat to the plan and remove goals.                                 |
| 25–26 Dec 2026 | 1. Requirements               | Evaluate the idea of detecting bullying, grooming and threats in chats in Kazakh, Russian and English, with human review.                              |
| 25–26 Dec 2026 | 3. Diagrams                   | Update the component diagram with UML elements and straight lines. Create sequence diagrams for a positive and a negative case.                        |
| 25–26 Dec 2026 | 3. Diagrams                   | Create an ER diagram in Crow's Foot notation from the repository and the SRS. Do not invent functionality.                                             |
| 26 Dec 2026    | 1. Requirements, 2. Standards | Correct the SRS, explain the order of the IDs and check if the standards are really applied to the requirements.                                       |
| 26 Dec 2026    | All sections                  | Review the entire PA2 report: requirements, standards, laws, architecture, tests, plan, risks and references. Do not invent facts.                     |
| 26 Dec 2026    | 8. Project plan               | Is the plan too ambitious? Give a new version with feasible deadlines. Moldir implements matching.                                                     |
| 27 Dec 2026    | 3. Diagrams                   | Create the deployment diagram and a shorter, simpler sequence diagram.                                                                                 |
| 27 Dec 2026    | 5. Proof of concept           | Explain the test results and the steps to run the tests and complete this section.                                                                     |
| 27 Dec 2026    | All sections                  | Check the changes on GitHub and update the report. Simplify weeks 4 and 5 of the plan.                                                                 |
| 27 Dec 2026    | 1. Requirements               | Make two separate tables for functional and non-functional requirements in sequential order.                                                           |

# MTR Progress Report

**Tool:** Claude (Anthropic)

## How AI Was Used

- **Report:** drafting and editing the text.
- **Data:** collecting numbers from the repository and YouTrack, calculating velocity, burndown and variance.
- **Checks:** running the tests and the demo scenario with fake data, taking the screenshots.
- **Risks:** proposing the new scores of R4 and R9.
- **Program code:** suggestions for API endpoints, validation, SQLAlchemy models and migrations, tests and debugging.

## Key Prompts

| Date        | Section      | Prompt (Summary)                                                                                                   |
| ----------- | ------------ | ------------------------------------------------------------------------------------------------------------------ |
| 27 Dec 2026 | All sections | Prepare the MTR report from the PA2 report and the teacher's requirements. Show the text before creating the file. |
| 27 Dec 2026 | 4. Progress  | Explain that work in weeks 1-2 was done locally and pushed later.                                                  |
| 27 Dec 2026 | All sections | Update the report after email verification and password reset were merged.                                         |
| 27 Dec 2026 | 4.3 Variance | Prepare the cost variance table.                                                                                   |
| 27 Dec      | Program code | [your real prompts for the code]                                                                                   |
