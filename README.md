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
Requests Workflow, and Dashboard.

## Tech Stack
NestJS, React, MySQL (TypeORM), Docker, JWT, Jest, Postman.

## Structure
- `backend/`  NestJS REST API
- `frontend/` React web application
- `docs/`     SRS document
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

Stop with `docker compose down` (add `-v` to also delete the database volume).

## How to run tests
With the containers running:

```bash
docker compose exec backend npm test          # unit tests
docker compose exec backend npm run test:e2e  # integration tests (use hrms_test)
```

## Git workflow
- Never commit directly to `main`.
- Branch name: `feature/HRMS-<number>-<short-name>` (e.g. `feature/HRMS-14-docker-setup`).
- Commit messages start with `HRMS-<number>: `.
- Every change goes through a Pull Request into `main`; the PR title starts with the ticket key,
  and all unit and integration tests must pass before it is merged.

## Jira
Add the public Jira board link here.
