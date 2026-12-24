# HRMS - Human Resource Management System

Software Engineering Lab project - Palestine Polytechnic University (PPU)
Instructor: Hazem Amayreh

## Team
| Name | Student ID |
|------|-----------|
| Hosam Tarade | 231102 |
| Mohammed Tarade | 231101 |
| Bahaa Zahedah | 231114 |

## Description
A web-based HRMS for small and medium-sized enterprises. Main functions:
Authentication and RBAC, Employee and Department Management, Attendance Tracking,
Requests Workflow, Payroll (monthly payslips), and Dashboard.

## Tech Stack
NestJS, React, MySQL (TypeORM), Docker, JWT, Jest, Postman.

## Structure
- `backend/`  NestJS REST API
- `frontend/` React web application
- `docs/`     SRS document
  ([SRS_FINAL.md](docs/SRS_FINAL.md), [DESIGN_PATTERNS.md](docs/DESIGN_PATTERNS.md))
- `docker/`   Docker support files (MySQL init scripts)

## How to run
Requires Docker Desktop.

```bash
cp .env.example .env
docker compose up --build
```

| Service | Container | Host port | Container port |
|---------|-----------|-----------|----------------|
| Backend API | `backend_SE_LAB` | 3000 | 3000 |
| MySQL 8 | `db_SE_LAB` | 3307 (`DB_EXTERNAL_PORT`) | 3306 |

- Health check: http://localhost:3000/api/health
- MySQL is published on host port 3307 so it does not clash with a local MySQL (e.g. XAMPP).
  Inside the Docker network the backend connects to host `db`, port 3306.
- Databases: `hrms` (application) and `hrms_test` (integration tests).
- Timezone: the backend runs with `TZ=Asia/Hebron` (set in `docker-compose.yml`; change it with
  `TZ` in `.env`). Attendance dates and check-in and check-out times come from the server clock
  in this timezone, never from the browser.

Stop with `docker compose down` (add `-v` to also delete the database volume).

## Seed data and demo accounts
The seed adds the four departments and three accounts, whose e-mails and passwords come from the
`SEED_*` variables (see [.env.example](.env.example); set your own passwords anywhere but on a
development machine):

| Role | E-mail (default) |
|------|------------------|
| HR Admin | `admin@hrms.local` |
| Manager | `manager@hrms.local` |
| Employee | `employee@hrms.local` |

`RUN_SEED=true` runs the seed when the production backend container starts. For a
demonstration, `RUN_DEMO_SEED=true` (default `false`, needs `RUN_SEED=true`) also adds demo data
dated around today: 16 active employees, two weeks of attendance, requests, notifications and
payslips. Only the three accounts above can log in. See
[DEPLOYMENT.md](docs/DEPLOYMENT.md#demo-data).

## How to run tests
With the containers running:

```bash
docker compose exec backend npm test          # unit tests
docker compose exec backend npm run test:e2e  # integration tests (use hrms_test)
```

## Frontend
Requires Node.js 24. Start the backend first (see above), then:

```bash
cd frontend
npm install
npm run dev   # http://localhost:5173
npm test      # frontend tests
```

The dev server forwards requests to `/api` to the backend on http://localhost:3000.

On Windows, if `npm test` fails with "failed to find the current suite", the terminal opened the
folder with a lowercase drive letter. Run `cd` with a capital `C:\` path and try again.

## Git workflow
- Never commit directly to `main`.
- Branch name: `feature/HRMS-<number>-<short-name>` (e.g. `feature/HRMS-14-docker-setup`).
- Commit messages start with `HRMS-<number>: `.
- Every change goes through a Pull Request into `main`; the PR title starts with the ticket key,
  and all unit and integration tests must pass before it is merged.

## Jira
Add the public Jira board link here.
