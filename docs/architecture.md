# MSAP-10: Component Diagram and Initial Architecture

## 1. Overview

The Mentoring and Social Adaptation Platform connects mentees, mentors, coordinators, orphanage and boarding school staff, guardianship officers, and administrators in one digital environment.

The system follows a **microservices architecture** with three independently deployable Python FastAPI services behind an API Gateway: **Identity & Vetting**, **Matching & Pairs**, and **Engagement & Safety**. Each service owns its database. A React web client is the single user interface.

Three services keep development, testing, and deployment manageable for a three-person team while separating identity and vetting, matching and pairs, and communication and safety.

## 2. Architecture Layers

| Layer        | Technology        | Responsibility |
|--------------|-------------------|----------------------------------------|
| Presentation | React, TypeScript | User interface and client interactions |
| Edge         | Traefik API Gateway | TLS, routing, and rate limiting |
| Application  | Python, FastAPI, Uvicorn, gRPC, Docker | Three services: business logic, API endpoints, authorization, and background jobs |
| Data         | PostgreSQL (pgvector only if AI matching is enabled), MinIO (S3-compatible) | One database per service and document storage |

External services include SMTP for email, an optional LLM and embedding API for mentor matching, and an external video service for meeting links.

## 3. Component Diagram

The component diagram illustrates the three services of the platform, the API Gateway, and their interactions.

![Component Diagram](../diagrams/components-microservices.png)

## 4. Initial Architecture

The application consists of four layers: presentation, edge, application, and data. The React client runs in its own web container. Each FastAPI service runs in its own Docker container, uses its own database credentials, and communicates with object storage and external services where needed.

![Microservices Architecture](../diagrams/achitecture-microservices.png)

## 5. Main Components

### Frontend

The React and TypeScript web client provides role-specific interfaces for mentees, mentors, coordinators, orphanage and boarding school staff, guardianship officers, and administrators. It supports applications, document uploads, chat, meeting schedules, goals, skill tracks, and coordinator dashboards.

### API Gateway

Traefik is the single public entry point. It terminates TLS, routes requests to the three services, and limits request rates. Each service still checks permissions for its own operations.

### Identity & Vetting (`identity-vetting/`)

This service manages registration, login, JWT tokens, role-based access control, organisations, consent records, mentor applications, document uploads, and coordinator approval or rejection of applications.

Mentors do not belong to an organisation, so any coordinator can review any mentor application. Minor mentees are registered only by orphanage or boarding school staff (FR-02). Graduates aged 18–23 register themselves with proof of their stay in an institution, and any coordinator can review the application.

### Matching & Pairs (`matching-pairs/`)

This service manages mentee and mentor profiles, matching, pairs, meetings, meeting notes, personal goals, skill tracks, and progress records (FR-06, FR-09, FR-10).

Matching filters approved mentors by availability and location or online format, and excludes mentors who already have an active pair, because one mentor works with one mentee at a time. It calculates weighted scores using criteria such as shared interests and schedule compatibility. Profile embeddings and an LLM reranker are optional; if they are switched off or unavailable, the weighted baseline ranking is used.

The service returns the top five recommendations with per-criterion scores for coordinator review (FR-05).

### Engagement & Safety (`engagement-safety/`)

This service supports real-time messaging within active mentoring pairs, complaint reporting, and moderation (FR-07, FR-08). It delivers email and in-app notifications, including reminders 24 hours before meetings, and provides engagement metrics such as last contact dates and alerts for pairs with no contact for 14 days (FR-11).

### Inter-Service Communication

- **REST over HTTPS:** requests from the web client through the API Gateway.
- **gRPC with Protocol Buffers:** synchronous calls between services, for example to check that a mentor is approved or a pair is active.
- **Transactional outbox over gRPC:** asynchronous events, for example that a pair was created or a complaint was submitted. A service saves the event in its own database in the same transaction as the change, and a worker then delivers it to the other service.
- **WebSockets:** real-time chat.

### Database and File Storage

Each service has its own PostgreSQL database and does not read another service's database directly. Together the databases store users, profiles, pairs, meetings, messages, complaints, goals, progress records, notifications, and audit logs. The pgvector extension is added to the matching database only if AI matching is enabled. Uploaded documents are stored in MinIO (S3-compatible storage), while the database stores their keys and metadata.

## 6. External Integrations

| Service               | Purpose |
|-----------------------|------------------|
|     SMTP              | Email notifications and reminders |
| LLM API (optional)    | Mentor recommendation reranking and explanations |
| Embedding API (optional) | Semantic vectors for profile matching |
| S3-compatible storage | Uploaded documents |
| External video service| Meeting links |

The platform should handle external service failures gracefully. In particular, mentor matching falls back to the weighted baseline score when the LLM service is unavailable.

## 7. Key Scenario: Forming a Mentoring Pair

1. The coordinator opens a mentee profile.
2. The frontend requests mentor recommendations through the API Gateway.
3. Matching & Pairs returns the top five candidates with scores.
4. The coordinator selects a mentor.
5. Matching & Pairs checks with Identity & Vetting that the mentor is approved, and checks that the mentor has no active pair.
6. Matching & Pairs stores the pair in its database.
7. If the mentee is a minor, the pair stays inactive until the consent of the child, the institution, and the guardianship body and the registered three-party agreement are recorded (FR-13). An adult mentee's pair does not need these steps.
8. When the pair becomes active, an event is sent to Engagement & Safety, which notifies the mentor and mentee and opens the chat.
9. The coordinator monitors meetings, goals, and progress through the dashboard.

## 8. Security and Non-Functional Requirements

The system uses HTTPS, JWT-based authentication, role-based access control, and server-side permission checks. Passwords are hashed using Argon2id.

The platform must restrict access to sensitive personal data and maintain an audit log of views of minors' profiles (NFR-02). The API performance target is under 500 ms for 95% of requests with 100 concurrent users (NFR-03).

## 9. Deployment and Maintainability

The React client, the API Gateway, and the three FastAPI services run in separate Docker containers started with Docker Compose. PostgreSQL and MinIO provide persistent data and file storage.

Microservices add complexity in deployment, data consistency, and communication. The team limits this by using only three services with clear data ownership, documented service contracts, and automated tests.

## 10. Conclusion

The proposed architecture combines React, TypeScript, three FastAPI microservices, PostgreSQL, and S3-compatible file storage, with optional AI matching. It provides a foundation for secure mentoring management, communication, and social adaptation tracking while keeping the system practical to develop and maintain.
