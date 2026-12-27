# Mentoring and Social Adaptation Platform

A web-based platform designed to connect young people from residential care with screened mentors and support their transition to independent living.

**Academic institution:** Astana IT University (AITU)  
**Project supervisor:** Salkenov Aldiyar

## GitHub Repository

**Repository:** https://github.com/Moldirkab/mentoring-and-social-adaptation-platform

**YouTrack Project:** [https://mentorship-platform.youtrack.cloud](https://mentorship-platform.youtrack.cloud/)

## Project Overview

Young people living in residential care and graduates transitioning to independent living may face challenges related to social integration, education, employment, housing, and access to reliable guidance.

The Mentoring and Social Adaptation Platform aims to provide an integrated digital environment for mentor applications, coordinator-supervised matching, communication, meetings, life-skills goals, and progress monitoring.

## Problem Statement

Access to consistent mentorship and practical social adaptation support can be difficult to coordinate. Organisations need ways to manage mentor applications, identify suitable matches, monitor mentoring relationships, and respond to reported problems.

The project addresses these needs through a web-based platform that brings mentoring workflows and social adaptation resources together.

## Project Aim

To develop a web-based mentoring and social adaptation platform that facilitates mentor–mentee connections and supports young people transitioning toward independent living.

## Target Users

The platform has six user types:

- **Mentee (Child):** A resident of an orphanage or boarding school aged 10–17. The account is created by orphanage staff.
- **Graduate:** A graduate aged 18–23 transitioning to independent living. May self-register; activated by a coordinator.
- **Mentor:** A screened adult volunteer aged 18 or older who provides guidance and support. One mentor works with one mentee at a time.
- **Coordinator:** NGO staff who verify mentors, propose and approve pairs, handle reported problems, and monitor progress.
- **Orphanage staff:** Institution representatives who register children, record the consent of the child and the institution, and follow the child's pair.
- **Administrator:** A user responsible for managing platform accounts, organisations, roles, and settings.

A pair for a minor is activated only after the required consent is recorded. Mentors must be approved before they can be matched.

## Planned Features

- User authentication and role-based access control.
- Mentor applications, document verification, and coordinator approval.
- Rule-based mentor recommendations based on compatibility criteria, with optional AI-assisted ranking.
- Coordinator-controlled mentor–mentee matching.
- Supervised communication and problem reporting.
- Meeting scheduling, meeting notes, and feedback.
- Personalized life-skills goals and progress tracking.
- Notifications and coordinator monitoring, including inactivity alerts.

**Human oversight:** Recommendations, including any AI ranking, are advisory only. Coordinators retain final authority over matching decisions.

## Planned Architecture

The system is planned as three independently deployable microservices behind an API Gateway.

| Microservice            | Folder               | Responsibilities                                                                                                                                           |
| ----------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Identity & Vetting**  | `identity-vetting/`  | Registration and login, JWT, role-based access, roles, consent management, mentor applications, verification and approval or rejection, account management |
| **Matching & Pairs**    | `matching-pairs/`    | Mentee and mentor profiles, rule-based matching, optional AI recommendations, pair lifecycle (approve, pause, end), goals and progress, meetings           |
| **Engagement & Safety** | `engagement-safety/` | Chat and messaging, reminders and notifications, problem and incident reports, safety monitoring, engagement metrics                                       |

Each service has its own database (database per service).

### Inter-Service Communication

- **REST over HTTPS:** Frontend-to-backend requests through the API Gateway.
- **gRPC with Protocol Buffers:** Synchronous communication between internal services.
- **Transactional outbox over gRPC:** Asynchronous events between services (for example, a pair was created or a complaint was submitted).
- **WebSockets:** Real-time chat.

## Technology Stack

| Component                       | Planned technology                                   |
| ------------------------------- | ---------------------------------------------------- |
| Architecture                    | Microservices (3 services)                           |
| Backend                         | Python and FastAPI                                   |
| Frontend                        | React, TypeScript, and Vite                          |
| Database and vector search      | PostgreSQL (pgvector only if AI matching is enabled) |
| ORM and migrations              | SQLAlchemy 2 and Alembic                             |
| API Gateway                     | Traefik                                              |
| Real-time communication         | WebSockets                                           |
| File storage                    | MinIO                                                |
| Containerization and deployment | Docker and Docker Compose                            |
| Testing                         | pytest and frontend testing tools                    |
| Continuous integration          | GitHub Actions                                       |
| Version control                 | Git and GitHub                                       |

These technologies describe the planned architecture. Final implementation and testing will determine whether adjustments are needed.

## Project Documentation

- [Project Proposal and Scope](docs/project-proposal.md)
- [Requirements Specification](docs/Requirements.md)
- [Technology Comparison](docs/technology-comparison.md)
- [Architecture Diagrams](diagrams/)

Additional documentation will be added as the project progresses.

## Repository Structure

```text
mentoring-and-social-adaptation-platform/
├── .github/workflows/       # Automatic tests (CI)
├── services/
│   ├── identity-vetting/    # Identity & Vetting service
│   ├── matching-pairs/      # Matching & Pairs service
│   └── engagement-safety/   # Engagement & Safety service
├── frontend/                # Web client
├── docs/                    # Project documentation
├── diagrams/                # Architecture and design diagrams
├── tests/                   # Automated and supporting tests
├── prototype/               # Prototype
├── .gitignore
└── README.md
```

The structure will evolve as development progresses. Individual components will be added and documented as they are implemented.

## Development Workflow

The team uses GitHub for version control and YouTrack for task management.

- Work is organized into task-specific branches.
- Commits and pull requests reference their corresponding YouTrack task IDs.
- Changes are submitted through pull requests.
- Another team member reviews changes before they are merged into `main`.
- GitHub Actions runs all tests for every pull request into `main` and again after each merge ([ci.yml](.github/workflows/ci.yml)). A pull request is merged only when both jobs, "Backend tests" and "Frontend tests", are green.
- Requirements, design decisions, and implementation progress are documented throughout development.

## Team Members

- Assem Kadulbekova
- Moldir Kabdykarim
- Anel Kashym

**Project supervisor:** Salkenov Aldiyar

## Project Status

The project is in the requirements, architecture, and design stage. The proposed architecture, technology choices, functional requirements, and system diagrams are being documented before full implementation.

## License

This project is being developed for academic purposes as part of a diploma project at Astana IT University.
