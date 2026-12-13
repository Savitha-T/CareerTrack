# CareerTrack - Student Career & Placement Hub

CareerTrack is a full-stack MERN placement and career management application for connecting students with jobs, internships, interviews, announcements and placement activities. It provides separate authenticated experiences for students and administrators.

The repository contains a React frontend in `client/`, an Express and MongoDB backend in `server/`, and private server-side resume storage.

## 1. Project Overview

### Problem Statement

Students often need to track applications, resumes, interview schedules, profile readiness and placement opportunities across disconnected tools. Administrators also need a controlled way to publish opportunities, review applications, schedule interviews and identify students who require attention.

### Why the Application Is Needed

CareerTrack centralizes placement workflows into a role-based application:

- Students can maintain career information and apply for relevant opportunities.
- Administrators can publish opportunities and manage the placement lifecycle.
- Applications, status history, interview records, announcements and notifications remain in one database-backed system.
- Resume downloads are served through authenticated, ownership-checked backend routes instead of public file URLs.

### Objectives

- Provide secure student registration and login.
- Give students a dashboard summarizing profile completion, applications and interviews.
- Support structured profile, education, skill and certification management.
- Manage job and internship opportunities from draft through publication.
- Provide application submission, status review, review notes and bulk status updates.
- Support interview scheduling, rescheduling, cancellation and result recording.
- Keep resumes private and associate each download with the owning student.
- Provide a separate, protected administrative workspace.

### Target Users

- **Students:** register, complete their profile, browse published opportunities, apply, track applications and manage resumes.
- **Placement administrators:** provision and manage opportunities, applications, interviews, announcements and student accounts.

### Proposed Solution

CareerTrack uses React for the user interface, Axios for authenticated API communication, Express for REST endpoints and MongoDB/Mongoose for persistence. JWT authentication identifies users, role middleware restricts student and admin operations, and Express Validator/Mongoose validation validate API data.

---

## 2. Features and Functionalities

### Student Module

| Area | Implemented functionality |
|---|---|
| Authentication | Public student registration and login; secure session restoration; protected student routes; logout |
| Dashboard | Profile completion, application totals and statuses, placement progress, upcoming/recent interviews, recent notifications and resume summary |
| Profile | Create/update profile; headline, summary, phone, location and professional profile links |
| Academic information | Add, update and delete education records |
| Skills | Add, update and delete technical or soft skills with proficiency and experience |
| Certifications | Add, update and delete certifications |
| Opportunities | Browse published jobs and internships with search/filter/pagination support |
| Applications | Apply to published, currently open opportunities; submit an optional cover letter; track and view application details |
| Interviews | View interview lists and details, including schedule, format, location or meeting details |
| Announcements | View published announcements applicable to all students or students |
| Notifications | View notifications, unread count, mark one notification read or mark all as read |
| Resumes | Upload PDF resumes, replace resume files, update title, set primary resume, download owned resumes, retry cleanup and delete resumes |

### Admin Module

| Area | Implemented functionality |
|---|---|
| Authentication | Dedicated admin login; no public admin registration route |
| Dashboard | Application trends, recruitment totals and placement/student statistics |
| Opportunities | Create, edit, delete, publish and unpublish job and internship listings |
| Draft workflow | Save minimum job/internship information as drafts; keep publication-only fields optional until publishing |
| Application review | Search/filter applications, open application details and update application status |
| Bulk updates | Select applications and apply one valid status update with an optional note |
| Application notes | Add and view administrative review notes |
| Interviews | Schedule an interview for an eligible application, reschedule, cancel and record a passed/failed/no-show result |
| Announcements | Create, edit, publish, unpublish and delete announcements |
| Student directory | Search/filter students, view profile/resume/application/interview readiness details and activate/deactivate accounts |
| Resume access | Download a resume only when both the selected student and resume identifiers and ownership relationship are valid |

### Planned Enhancements

The following are not established as implemented features in the current source:

- Public deployment and hosted demo.
- Email/SMS delivery for notifications.
- Advanced resume parsing or AI-based job matching.
- Employer/organization accounts.
- Automated interview reminders.
- Calendar or video-provider integrations.
- Reporting exports and downloadable placement reports.
- Dedicated CI/CD and cloud deployment configuration.

---

## 3. Technology Stack

### Frontend

| Technology | Declared dependency | Lockfile resolved version |
|---|---|---|
| React | `^19.3.1` | `19.3.1` |
| React DOM | `^19.3.1` | `19.3.1` |
| Vite | `^8.4.0` | `8.4.2` |
| Tailwind CSS | `^4.3.5` | `4.3.5` |
| Tailwind Vite plugin | `^4.3.5` | `4.3.5` |
| React Router | `^7.18.7` | `7.18.7` |
| Axios | `^1.22.0` | `1.22.0` |
| Recharts | `^3.11.3` | `3.11.3` |
| Lucide React | `^1.91.0` | `1.91.0` |
| TypeScript compiler | `~7.0.2` | `7.0.2` |
| Playwright Test | `^1.66.0` | `1.66.0` |

### Backend

| Technology | Declared dependency | Lockfile resolved version |
|---|---|---|
| Node.js | Development environment: v22.15.0; no `engines` field is declared | Individual dependencies may require a supported Node.js release |
| Express | `^5.3.0` | `5.3.0` |
| Mongoose | `^9.13.4` | `9.13.4` |
| MongoDB | Accessed through Mongoose | MongoDB instance or replica set |
| JSON Web Token | `^9.0.3` | `9.0.3` |
| bcryptjs | `^3.0.3` | `3.0.3` |
| Express Validator | `^7.3.2` | `7.3.2` |
| Express Rate Limit | `^8.7.6` | `8.7.6` |
| Multer | `^2.5.0` | `2.5.0` |
| CORS | `^2.8.6` | `2.8.6` |
| dotenv | `^18.0.10` | `18.0.10` |
| Nodemon | `^3.1.14` | `3.1.14` |

Backend tests use the built-in `node:test` runner. Frontend unit tests also use `node:test`. Browser tests use Playwright Test.

---

## 4. System Architecture

```mermaid
flowchart LR
    STU[Student] --> FE[React Frontend]
    ADM[Administrator] --> FE
    FE -->|Axios HTTP/JSON| API[Express REST API]
    API --> MW[Authentication and Authorization]
    MW --> VAL[Express Validation]
    VAL --> CTRL[Controllers]
    CTRL --> SVCS[Services]
    SVCS --> MODELS[Mongoose Models]
    MODELS --> DB[(MongoDB)]
    CTRL --> RESUME[Private Resume Storage]
```

### Frontend

- React route composition separates guest, student and admin routes.
- `ProtectedRoute` checks session state and role before rendering protected layouts.
- An application error boundary prevents a render crash from leaving no fallback UI.
- Axios attaches the bearer token to authenticated requests and normalizes backend errors.
- Session tokens are stored in `sessionStorage`, so the session is retained for the current browser tab/session and cleared when the session is removed.
- React Strict Mode is enabled in the frontend entry point.

### Backend

- Express mounts authentication at `/api/auth`, student APIs at `/api/student` and admin APIs at `/api/admin`.
- Authentication middleware verifies an HS256 JWT, looks up the user and rejects inactive or unsupported roles.
- Authorization middleware applies the `student` or `admin` role after authentication.
- Express Validator checks request bodies and query parameters; Mongoose also applies schema validation.
- Controllers translate service outcomes into HTTP responses and validation/not-found/conflict errors.
- Services implement ownership checks, application state transitions, notification outbox operations and transaction-sensitive workflows.

### Authentication and Authorization

- Passwords are hashed with bcryptjs before storage.
- Login and registration issue JWTs containing the user subject.
- Protected routes require `Authorization: Bearer <token>`.
- `/api/auth/me` is available to any authenticated valid user, while role-specific `/api/student/me` and `/api/admin/me` routes require their matching role.
- Authentication login attempts use an unsuccessful-request rate limiter.
- There is no public admin registration endpoint.

### Resume Storage

- Multer accepts one in-memory PDF upload.
- The backend validates MIME type and PDF signature/EOF markers.
- Files are stored outside public web directories in the configured private directory.
- The stored filename uses a random UUID and `.pdf` extension.
- Student downloads require ownership through the student's profile.
- Admin downloads require both the student identifier and resume identifier and re-check ownership.
- Resume responses use private, no-store headers and `X-Content-Type-Options: nosniff`.

### API Communication

- Frontend services call Axios-relative paths such as `/student/dashboard` under `VITE_API_BASE_URL`.
- The default API base URL is `http://localhost:5000/api`.
- JSON request bodies are limited to 20 KB by the Express app.
- Backend errors follow `{ success, message, data/errors }`-style JSON responses.

---

## 5. Project Folder Structure

```text
CareerTrack/
|-- README.md
|-- .gitignore
|-- doc/
|   `-- screenshot/
|-- client/
|   |-- e2e/
|   |   |-- auth.spec.js
|   |   |-- helpers.js
|   |   |-- opportunities.spec.js
|   |   |-- protected-routes.spec.js
|   |   `-- regressions.spec.js
|   |-- public/
|   |-- src/
|   |   |-- components/
|   |   |-- context/
|   |   |-- hooks/
|   |   |-- layouts/
|   |   |-- pages/
|   |   |   |-- admin/
|   |   |   `-- student/
|   |   |-- services/
|   |   |-- utils/
|   |   |-- App.jsx
|   |   |-- main.jsx
|   |   `-- style.css
|   |-- test/
|   |-- package.json
|   |-- package-lock.json
|   |-- playwright.config.js
|   `-- vite.config.js
`-- server/
    |-- scripts/
    |   |-- backfill-user-search-name.js
    |   `-- create-admin.js
    |-- src/
    |   |-- config/
    |   |-- controllers/
    |   |-- middleware/
    |   |-- models/
    |   |-- routes/
    |   |-- services/
    |   |-- validators/
    |   |-- workers/
    |   |-- app.js
    |   `-- server.js
    |-- test/
    |-- .env.example
    |-- package.json
    `-- package-lock.json
```

### Important Frontend Areas

- `src/App.jsx`: page route composition and role-protected route groups.
- `src/context/AuthContext.jsx`: login/register state, session restoration and logout.
- `src/services/api.js`: Axios configuration, bearer-token attachment and 401 handling.
- `src/services/auth.service.js`, `student.service.js`, `admin.service.js`: API request wrappers.
- `src/pages/student/`: student dashboard and career placement screens.
- `src/pages/admin/`: administration, opportunity, application and student screens.
- `src/layouts/` and `src/components/`: role layouts, navigation and reusable UI.
- `e2e/`: Playwright browser workflows.
- `test/`: Node.js frontend unit tests.

### Important Backend Areas

- `src/routes/`: endpoint registration and role middleware.
- `src/controllers/`: HTTP request/response handling.
- `src/services/`: business logic and database operations.
- `src/models/`: Mongoose schemas and indexes.
- `src/validators/`: body/query/parameter validation.
- `src/middleware/`: JWT authentication, role authorization, upload and rate limiting.
- `src/workers/`: notification outbox delivery.
- `src/config/`: database, JWT and private resume storage configuration.
- `test/`: Node.js unit and integration tests.

---

## 6. Installation and Setup

### Prerequisites

- Node.js v22.15.0 was used in the development environment.
- npm.
- MongoDB, either a local instance or a MongoDB deployment.
- Windows PowerShell.
- A MongoDB database for development and a separate test database for integration tests.

The project does not currently enforce Node.js v22.15.0 through a `package.json` `engines` field. Individual dependencies may have their own supported Node.js requirements.

For transaction-sensitive publication/interview workflows, use a MongoDB deployment that supports MongoDB transactions, such as a replica set or compatible managed deployment.

### Clone the Repository

```powershell
git clone https://github.com/Savitha-T/CareerTrack.git
cd CareerTrack
```

### Install Frontend Dependencies

```powershell
Set-Location client
npm install
Set-Location ..
```

### Install Backend Dependencies

```powershell
Set-Location server
npm install
Set-Location ..
```

### Configure Environment Variables

Copy the backend template and configure it locally:

```powershell
Set-Location server
if (-not (Test-Path .env)) {
  Copy-Item .env.example .env
}
Set-Location ..
```

Do not commit `.env`. The repository ignores `.env` and `.env.*` files except templates.

Configure the frontend when the API is not available at `http://localhost:5000/api`:

```powershell
Set-Location client
if (-not (Test-Path .env)) {
  Copy-Item .env.example .env
}
Set-Location ..
```

The current frontend template contains `VITE_API_BASE_URL=http://localhost:5000/api`.

### MongoDB Setup

For a local MongoDB instance, set `MONGODB_URI` to the intended database and `MONGODB_TEST_URI` to a separate test database. MongoDB test configuration may require a test database only when running integration suites.

Create a secure JWT secret using a secure random generator. Store the generated value in `JWT_SECRET`; do not reuse sample or public values. The backend requires at least 32 bytes/characters of secret content.

### Provision the Admin Securely

The application has no public admin registration. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `server/.env`, then run:

```powershell
Set-Location server
npm run create-admin
Set-Location ..
```

Use a strong, unique password and keep the values outside source control.

### Start the Backend

Development mode:

```powershell
Set-Location server
npm run dev
Set-Location ..
```

The backend reads `PORT`, defaults to port `5000`, and exposes health endpoints at `/api/health` and `/api/ready`.

Production-style process:

```powershell
Set-Location server
npm start
Set-Location ..
```

### Start the Frontend

```powershell
Set-Location client
npm run dev
Set-Location ..
```

Vite uses port `5173` and rejects a port change with strict port configuration.

Open `http://localhost:5173`.

### Frontend Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start the Vite development server |
| `npm run build` | Run the TypeScript check and create a production build |
| `npm test` | Run Node.js frontend tests |
| `npm run test:e2e` | Run the Playwright browser test suite |

The Playwright configuration starts/reuses the frontend and backend web servers.

### Backend Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start the backend with Nodemon |
| `npm start` | Start the backend process |
| `npm test` | Run the Node.js backend test suite |
| `npm run create-admin` | Provision one admin account from environment variables |

---

## 7. Environment Variables

### Backend: `server/.env.example`

| Variable | Purpose |
|---|---|
| `PORT` | Express listening port |
| `MONGODB_URI` | MongoDB connection string for the application database |
| `MONGODB_TEST_URI` | Optional separate MongoDB connection string used by integration tests |
| `JWT_SECRET` | Secret used to sign and verify JWTs; must contain at least 32 characters |
| `JWT_EXPIRES_IN` | JWT lifetime, such as `1h` |
| `CLIENT_URL` | Comma-separated allowed frontend origin(s) for CORS |
| `ADMIN_EMAIL` | Email used once to provision the initial admin account |
| `ADMIN_PASSWORD` | Password used once to provision the initial admin account |
| `RESUME_STORAGE_DIR` | Private filesystem directory for uploaded resumes |
| `RESUME_MAX_FILE_SIZE_BYTES` | Maximum resume upload size; the backend default/cap is 10 MB |

Generate `JWT_SECRET`, `ADMIN_PASSWORD` and any deployment credentials independently and keep them secret. Never commit populated `.env` files.

### Frontend

| Variable | Purpose |
|---|---|
| `VITE_API_BASE_URL` | Axios API base URL, normally `http://localhost:5000/api` locally |

---

## 8. API Documentation

The backend API uses the `/api` prefix. All protected endpoints require a valid bearer token. Role requirements are shown below.

### Authentication

| Method | Endpoint | Purpose | Required role |
|---|---|---|---|
| `POST` | `/api/auth/register` | Register a student | Public |
| `POST` | `/api/auth/login` | Authenticate a student | Public |
| `POST` | `/api/auth/admin/login` | Authenticate an existing admin | Public |
| `GET` | `/api/auth/me` | Return the current authenticated user | Authenticated |

### Student Profile

| Method | Endpoint | Purpose | Required role |
|---|---|---|---|
| `GET` | `/api/student/me` | Return current student identity | Student |
| `GET` | `/api/student/dashboard` | Get dashboard summary | Student |
| `GET` | `/api/student/profile/completion` | Get profile completion data | Student |
| `GET` | `/api/student/profile` | Get profile, skills and certifications | Student |
| `POST` | `/api/student/profile` | Create profile | Student |
| `PATCH` | `/api/student/profile` | Update profile | Student |
| `POST` | `/api/student/profile/education` | Add education | Student |
| `PATCH` | `/api/student/profile/education/:educationId` | Update education | Student |
| `DELETE` | `/api/student/profile/education/:educationId` | Delete education | Student |
| `POST` | `/api/student/profile/skills` | Add skill | Student |
| `PATCH` | `/api/student/profile/skills/:skillId` | Update skill | Student |
| `DELETE` | `/api/student/profile/skills/:skillId` | Delete skill | Student |
| `POST` | `/api/student/profile/certifications` | Add certification | Student |
| `PATCH` | `/api/student/profile/certifications/:certificationId` | Update certification | Student |
| `DELETE` | `/api/student/profile/certifications/:certificationId` | Delete certification | Student |

### Opportunities

| Method | Endpoint | Purpose | Required role |
|---|---|---|---|
| `GET` | `/api/student/jobs` | List published, open jobs | Student |
| `GET` | `/api/student/jobs/:opportunityId` | Get a published job | Student |
| `GET` | `/api/student/internships` | List published, open internships | Student |
| `GET` | `/api/student/internships/:opportunityId` | Get a published internship | Student |
| `GET` | `/api/admin/jobs` | List all jobs for admin, including drafts | Admin |
| `POST` | `/api/admin/jobs` | Create a job draft | Admin |
| `GET` | `/api/admin/jobs/:opportunityId` | Get any job for admin | Admin |
| `PATCH` | `/api/admin/jobs/:opportunityId` | Edit a job | Admin |
| `DELETE` | `/api/admin/jobs/:opportunityId` | Delete a job when no applications reference it | Admin |
| `POST` | `/api/admin/jobs/:opportunityId/publish` | Publish a valid draft job | Admin |
| `POST` | `/api/admin/jobs/:opportunityId/unpublish` | Convert a published job back to draft | Admin |
| `GET` | `/api/admin/internships` | List all internships for admin, including drafts | Admin |
| `POST` | `/api/admin/internships` | Create an internship draft | Admin |
| `GET` | `/api/admin/internships/:opportunityId` | Get any internship for admin | Admin |
| `PATCH` | `/api/admin/internships/:opportunityId` | Edit an internship | Admin |
| `DELETE` | `/api/admin/internships/:opportunityId` | Delete an internship when no applications reference it | Admin |
| `POST` | `/api/admin/internships/:opportunityId/publish` | Publish a valid draft internship | Admin |
| `POST` | `/api/admin/internships/:opportunityId/unpublish` | Convert a published internship back to draft | Admin |

### Applications

| Method | Endpoint | Purpose | Required role |
|---|---|---|---|
| `POST` | `/api/student/jobs/:opportunityId/applications` | Apply to a job | Student |
| `POST` | `/api/student/internships/:opportunityId/applications` | Apply to an internship | Student |
| `GET` | `/api/student/applications` | List the current student's applications | Student |
| `GET` | `/api/student/applications/:applicationId` | Get one owned application | Student |
| `GET` | `/api/admin/applications` | Search/filter all applications | Admin |
| `GET` | `/api/admin/applications/:applicationId` | Get an application for review | Admin |
| `PATCH` | `/api/admin/applications/:applicationId/status` | Update application status | Admin |
| `POST` | `/api/admin/applications/bulk-status` | Apply status updates to selected applications | Admin |
| `GET` | `/api/admin/applications/:applicationId/review-notes` | List application review notes | Admin |
| `POST` | `/api/admin/applications/:applicationId/review-notes` | Add an application review note | Admin |

### Interviews

| Method | Endpoint | Purpose | Required role |
|---|---|---|---|
| `GET` | `/api/student/interviews` | List interviews associated with the student | Student |
| `GET` | `/api/student/interviews/:interviewId` | Get an owned interview | Student |
| `POST` | `/api/admin/applications/:applicationId/interviews` | Schedule an interview | Admin |
| `GET` | `/api/admin/applications/:applicationId/interviews` | List interviews for an application | Admin |
| `PATCH` | `/api/admin/interviews/:interviewId` | Reschedule/edit an interview | Admin |
| `POST` | `/api/admin/interviews/:interviewId/cancel` | Cancel an interview | Admin |
| `PATCH` | `/api/admin/interviews/:interviewId/result` | Record interview result and outcome | Admin |

### Announcements

| Method | Endpoint | Purpose | Required role |
|---|---|---|---|
| `GET` | `/api/student/announcements` | List published announcements visible to students | Student |
| `GET` | `/api/admin/announcements` | List admin announcements | Admin |
| `POST` | `/api/admin/announcements` | Create an announcement draft | Admin |
| `GET` | `/api/admin/announcements/:announcementId` | Get an announcement | Admin |
| `PATCH` | `/api/admin/announcements/:announcementId` | Edit an announcement | Admin |
| `POST` | `/api/admin/announcements/:announcementId/publish` | Publish an announcement | Admin |
| `POST` | `/api/admin/announcements/:announcementId/unpublish` | Move a published announcement back to draft | Admin |
| `DELETE` | `/api/admin/announcements/:announcementId` | Delete an announcement | Admin |

### Notifications

| Method | Endpoint | Purpose | Required role |
|---|---|---|---|
| `GET` | `/api/student/notifications` | List student notifications | Student |
| `GET` | `/api/student/notifications/unread-count` | Get unread notification count | Student |
| `PATCH` | `/api/student/notifications/:notificationId/read` | Mark one notification read | Student |
| `PATCH` | `/api/student/notifications/read-all` | Mark all notifications read | Student |

### Resumes

| Method | Endpoint | Purpose | Required role |
|---|---|---|---|
| `GET` | `/api/student/resumes` | List the student's resumes | Student |
| `POST` | `/api/student/resumes` | Upload a PDF resume | Student |
| `PATCH` | `/api/student/resumes/:resumeId/file` | Replace the resume file | Student |
| `PATCH` | `/api/student/resumes/:resumeId` | Update resume details | Student |
| `POST` | `/api/student/resumes/:resumeId/primary` | Set a primary resume | Student |
| `POST` | `/api/student/resumes/:resumeId/cleanup` | Retry pending private-file cleanup | Student |
| `GET` | `/api/student/resumes/:resumeId/file` | Download an owned resume | Student |
| `DELETE` | `/api/student/resumes/:resumeId` | Delete a resume and schedule/perform private-file cleanup | Student |
| `GET` | `/api/admin/students/:studentId/resumes/:resumeId/file` | Download a resume through an authorized student record | Admin |

### Admin and Dashboard

| Method | Endpoint | Purpose | Required role |
|---|---|---|---|
| `GET` | `/api/admin/me` | Return the current admin identity | Admin |
| `GET` | `/api/admin/dashboard` | Get admin analytics dashboard | Admin |
| `GET` | `/api/admin/students` | Search/filter the student directory | Admin |
| `GET` | `/api/admin/students/:studentId` | Get a student's profile, readiness and activity | Admin |
| `PATCH` | `/api/admin/students/:studentId/status` | Activate or deactivate a student | Admin |

### Health

| Method | Endpoint | Purpose | Required role |
|---|---|---|---|
| `GET` | `/api/health` | Report API availability | Public |
| `GET` | `/api/ready` | Report API and MongoDB readiness | Public |

---

## 9. Testing and Debugging

### Backend Tests

Backend tests are in `server/test/` and use `node:test`. The suite includes unit and integration tests for authentication, models, opportunities, applications, interviews, dashboards, profile management, announcements, notifications, admin student management and resume security.

Run:

```powershell
Set-Location server
npm test
Set-Location ..
```

Integration tests may require `MONGODB_TEST_URI` or a test database. Test setup may also start an isolated MongoDB memory server where supported.

### Frontend Tests

Frontend Node tests are in `client/test/` and cover application status transitions and date formatting utilities.

Run:

```powershell
Set-Location client
npm test
Set-Location ..
```

### Playwright End-to-End Tests

Browser specifications are in `client/e2e/`:

- `auth.spec.js`: student/admin login and dashboard rendering.
- `protected-routes.spec.js`: anonymous and cross-role route protection.
- `opportunities.spec.js`: admin draft creation and student draft privacy.
- `regressions.spec.js`: announcement editor and long opportunity title publishing.

Playwright requires the frontend, backend and an existing admin account. It reads admin credentials from environment variables or `server/.env`.

Run:

```powershell
Set-Location client
npm run test:e2e
Set-Location ..
```

The Playwright config starts/reuses `http://localhost:5000` and `http://localhost:5173`.

### Recorded Verification

The following values are historical results recorded during earlier verification. They were not rerun while this README was created:

| Check | Previously recorded result |
|---|---|
| Backend test suite | 92 passed, 0 failed, 0 skipped |
| Frontend test suite | 4 passed, 0 failed |
| Frontend production build | Passed |
| Playwright browser suite | 16 passed in an earlier run |

Current test discovery may differ as source tests change. Always rerun the suites before release.

### Important Regression Scenarios

Regression coverage or test evidence exists for:

- JWT authentication and inactive/invalid account rejection.
- Student dashboard and protected routes.
- Draft and published opportunity behavior.
- Future application deadline validation.
- Publication requirements for incomplete opportunities.
- Application status transitions and bulk updates.
- Interview scheduling and status/result constraints.
- Student resume ownership and replacement/deletion cleanup.
- Admin resume download ownership.
- Admin student directory and account activation/deactivation.
- Announcement and notification delivery behavior.

---

## 10. CodeZero AI Usage - Evaluation Activities

CodeZero and GitHub Copilot are documented separately. The `.code0/tasks/6b1e4da2a25f3964b64a3ece.md` file is a local CodeZero task record. It is excluded from GitHub by the repository `.gitignore` entry for `.code0/`, so it should not be described as a tracked GitHub task record.

### CodeZero Completed Activities

#### Activity 1 - Project Architecture and Codebase Inspection

- **Objective:** Understand the existing MERN project architecture.
- **CodeZero contribution:** Inspect the project structure and explain the frontend/backend organization, Axios API communication, Express routes, controllers and services, Mongoose models, MongoDB persistence, authentication and role-based student/admin workflows.
- **Independent verification:** The architecture was checked against the actual `client/` and `server/` folders, frontend route and service files, Express route registrations, authentication middleware, controllers, services and Mongoose models.
- **Final outcome:** The MERN architecture and role-separated workflow were understood and documented consistently with the existing project structure.
- **Status:** Completed

**Supporting evidence:** Direct repository file inspection and user-confirmed completion. The local task record identifies the planned project and authentication work, but it does not by itself provide execution or test-output evidence.

#### Activity 2 - Student Authentication Testing

- **Objective:** Verify student authentication functionality.
- **CodeZero contribution:** Execute and analyze the existing authentication unit and integration test coverage for password handling, JWT authentication, protected routes and role authorization.
- **Independent verification:** Test execution and authentication behavior were checked by reviewing the authentication test files and confirming the relevant test results separately from the source implementation.
- **Final outcome:** Student authentication behavior was examined through the existing test suites, including the authentication middleware and database-backed authentication flow.
- **Status:** Completed

**Supporting evidence:** The existing `server/test/auth.test.js` and `server/test/auth.integration.test.js` files cover password handling, JWT authentication, protected routes and database-backed authentication behavior. User-confirmed completion and the available test sources support this activity; exact pass counts and execution output are not documented.

#### Activity 3 - Student Registration and Login HTTP Verification

- **Objective:** Verify student registration and login through HTTP requests.
- **CodeZero contribution:** Assist with executing API requests and analyzing registration/login responses, returned user data and authentication token behavior.
- **Independent verification:** HTTP behavior was checked against the authentication routes and controllers, as well as the available integration-test evidence, to confirm that registration and login results matched the implemented API flow.
- **Final outcome:** The student registration and login HTTP workflows were verified at the API level and analyzed through the resulting authentication behavior.
- **Status:** Completed

**Supporting evidence:** The `/api/auth/register`, `/api/auth/login` and `/api/auth/me` route implementations and authentication integration tests provide supporting evidence. User-confirmed completion supports the activity; exact HTTP status codes or pass rates are not claimed without a separately recorded execution result.

### GitHub Copilot Implementation and Review Evidence

The following work is attributed to GitHub Copilot from the implementation and review conversation history. It is not presented as CodeZero work.

#### 1. Student Authentication and Dashboard Runtime

- **Objective:** Correct the blank dashboard and invalid-session behavior.
- **AI assistance:** Trace Axios auth handling, protected routing, session restoration and the missing dashboard icon import.
- **Independent verification:** Source review, frontend/backend test evidence and the production build were used to verify the fixes.
- **Outcome:** The dashboard rendering and session handling fixes were implemented.
- **Status:** Completed in source; browser verification remains dependent on the target environment.

#### 2. Admin Resume Download

- **Objective:** Fix the failing admin resume download integration test.
- **AI assistance:** Trace the route, controller, private storage path and dot-directory download behavior.
- **Independent verification:** The focused integration test and complete backend suite were rerun and recorded as passing.
- **Outcome:** Admin resume downloads were corrected without removing ownership or authentication checks.
- **Status:** Completed with recorded test evidence.

#### 3. Job and Internship Draft Saving

- **Objective:** Allow draft records while retaining publishing validation.
- **AI assistance:** Inspect form submission, opportunity services, validators and Mongoose schemas.
- **Independent verification:** Opportunity unit/integration tests and Playwright opportunity specifications cover the workflow.
- **Outcome:** Draft creation, draft persistence and publication validation were implemented.
- **Status:** Completed in source; browser confirmation should be repeated in the target environment.

#### 4. Resume and Admin Student Management

- **Objective:** Implement private resume operations and authorized admin student access.
- **AI assistance:** Inspect ownership checks, private storage, controllers and admin student services.
- **Independent verification:** Resume and admin-student integration/unit tests were reviewed.
- **Outcome:** Resume management and protected admin student views were implemented.
- **Status:** Completed with test evidence; live browser download behavior requires separate verification.

#### 5. Read-Only Quality and Security Review

- **Objective:** Audit authentication, role authorization, data privacy, validation and deployment risks.
- **AI assistance:** GitHub Copilot reviewed routes, middleware, services, models and deployment configuration without modifying source.
- **Independent verification:** Findings were checked against repository files and clearly separated from reported test evidence.
- **Outcome:** Security prerequisites and source-level limitations were identified for this README.
- **Status:** Completed as a read-only source-level audit.

---

## 11. Security and Limitations

### Implemented Security Measures

- JWT bearer authentication restricted to the HS256 algorithm.
- Active-user lookup and role validation on every protected request.
- Separate student and admin authorization middleware.
- bcryptjs password hashing.
- Login/register validation and unsuccessful-login rate limiting.
- Express request JSON-size limits.
- Express Validator and Mongoose schema validation.
- Body/query field allowlists in many routes.
- Student application and interview lookups scoped to the authenticated student.
- Notifications scoped to the authenticated student's recipient identifier.
- Private resume storage outside public directories.
- MIME, filename, file signature and private path validation for resumes.
- Admin resume downloads re-check student/resume ownership.
- Protected route behavior in the React application, with backend authorization remaining the security boundary.
- Private, no-store resume download headers.

### Deployment Prerequisites and Limitations

- Set `JWT_SECRET` securely and use a sufficiently strong secret.
- Set `CLIENT_URL` to exact trusted frontend origins in production.
- Use HTTPS for browser and API communication.
- Use a MongoDB deployment with replica-set/transaction support for publication and transaction-sensitive workflows.
- Place private resume storage on persistent, backed-up storage shared by all application instances.
- Do not use a local ephemeral filesystem for resumes in a serverless or multi-instance deployment.
- Configure database authentication, network restrictions and least-privilege database credentials.
- Configure security headers and CSP at the reverse proxy or application layer for production.
- Apply upload concurrency and API rate-limit controls appropriate to deployment capacity.
- The notification outbox worker runs inside the application process and should be monitored/restarted with the backend.
- There is no evidence of a production CI/CD workflow in the inspected repository.
- The project should not be described as production-ready until deployment prerequisites and browser verification are completed.

---

## 12. Screenshots and Demo

The repository contains the following project screenshots under `doc/screenshot/`.

<div align="center">
  <img src="doc/screenshot/01_CareerTrack_Landing_Page.png"
       alt="CareerTrack landing page"
       width="900">
  <p><em>CareerTrack landing page.</em></p>
</div>

<div align="center">
  <img src="doc/screenshot/02_Student_Registration.png"
       alt="Student registration page"
       width="900">
  <p><em>Student registration interface.</em></p>
</div>

<div align="center">
  <img src="doc/screenshot/03_Student_Dashboard.png"
       alt="Student dashboard"
       width="900">
  <p><em>Student dashboard with application and placement overview.</em></p>
</div>

<div align="center">
  <img src="doc/screenshot/04_Application_Tracker.png"
       alt="Student application tracker"
       width="900">
  <p><em>Student application tracking and status view.</em></p>
</div>

<div align="center">
  <img src="doc/screenshot/05_Student_Profile.png"
       alt="Student profile management"
       width="900">
  <p><em>Student profile and profile-completion management.</em></p>
</div>

<div align="center">
  <img src="doc/screenshot/06_Resume_Management.png"
       alt="Student resume management"
       width="900">
  <p><em>Private resume upload and management interface.</em></p>
</div>

<div align="center">
  <img src="doc/screenshot/07_Admin_Login.png"
       alt="Admin login page"
       width="900">
  <p><em>Protected administrator login interface.</em></p>
</div>

<div align="center">
  <img src="doc/screenshot/08_Admin_Dashboard.png"
       alt="Admin dashboard"
       width="900">
  <p><em>Administrator dashboard with placement and application metrics.</em></p>
</div>

<div align="center">
  <img src="doc/screenshot/09_Admin_Job_Management.png"
       alt="Admin job management"
       width="900">
  <p><em>Admin job opportunity management and publication controls.</em></p>
</div>

<div align="center">
  <img src="doc/screenshot/10_Admin_Internship_Management.png"
       alt="Admin internship management"
       width="900">
  <p><em>Admin internship opportunity management and publication controls.</em></p>
</div>

<div align="center">
  <img src="doc/screenshot/11_Admin_Application_Management.png"
       alt="Admin application management"
       width="900">
  <p><em>Administrator application filtering and review interface.</em></p>
</div>

### Demo Video

Watch the CareerTrack application demonstration:

[**▶ Watch CareerTrack – Student Career & Placement Hub Demo**](https://youtu.be/pgHEF3OAQzc)

The video demonstrates the student and admin workflows, application features, and overall functionality of CareerTrack.

---

## 13. Future Enhancements

- Add automated CI for backend tests, frontend tests and Playwright.
- Add production Docker and reverse-proxy configuration.
- Store resumes in a private object store or shared persistent volume.
- Add real-time or email/SMS notification delivery.
- Add calendar export and video meeting-provider integration.
- Add advanced resume parsing and skill-gap analysis.
- Add employer accounts and external application workflows.
- Add placement analytics exports and scheduled reports.
- Add audit logs for administrative status changes and account deactivation.
- Add account recovery and token revocation capabilities.
- Add dependency and container vulnerability scanning.

These items are proposals and are not claimed as implemented functionality.

---

## 14. Author and Repository

**Project:** CareerTrack - Student Career & Placement Hub  
**Author:** Savitha T.  
**Repository:** [https://github.com/Savitha-T/CareerTrack](https://github.com/Savitha-T/CareerTrack)
