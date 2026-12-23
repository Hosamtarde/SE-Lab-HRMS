# Testing

The HRMS has four kinds of tests: backend unit tests (Jest), backend API integration and system
tests (Jest + supertest against a real MySQL test database), frontend tests (Vitest + Testing
Library), and a Postman collection that runs against the running stack with newman.

## Prerequisites

- Docker Desktop, with the stack running: `cp .env.example .env` once, then `docker compose up --build`.
- Node.js 24 for the frontend and for newman.

The backend tests run inside the `backend` container. The integration tests use the `hrms_test`
database (created by `docker/mysql-init`), never `hrms`. Each test file drops it, runs the
migrations and loads the seed data, so the files do not depend on each other.

## Commands

| What | Command | Where |
|------|---------|-------|
| Backend unit tests | `docker compose exec backend npm test` | repo root |
| Backend unit coverage | `docker compose exec backend npx jest --coverage` | repo root |
| Backend integration and system tests | `docker compose exec backend npm run test:e2e` | repo root |
| One integration file | `docker compose exec backend npx jest --config ./test/jest-e2e.json --runInBand test/system-flow` | repo root |
| Frontend tests | `npm test` | `frontend/` |
| Frontend coverage | `npx vitest run --coverage` | `frontend/` |
| Postman collection | `npx newman run docs/postman/HRMS.postman_collection.json -e docs/postman/HRMS.local.postman_environment.json` | repo root |
| Builds | `docker compose exec backend npm run build` and `npm run build` in `frontend/` | |

Coverage reports are written to `backend/coverage/` and `frontend/coverage/` (both ignored by git).

To see the frontend files that no test imports as well, run:

```bash
npx vitest run --coverage --coverage.include='src/**/*.{ts,tsx}' --coverage.exclude='src/**/*.test.{ts,tsx}' --coverage.exclude='src/test/**'
```

## What each kind of test covers

| Kind | Files | What it checks | Database / network |
|------|-------|----------------|--------------------|
| Backend unit | `backend/src/**/*.spec.ts` | Services (business rules BR-01 to BR-13), guards, the JWT strategy, DTO validation, the repositories' queries and edge cases, the global validation pipe, the request listener (Observer). Repositories and TypeORM are replaced by mocks. | None |
| API integration | `backend/test/*.e2e-spec.ts` | Every endpoint over HTTP: status codes (400/401/403/404/409), response bodies, database rows, the shared clock for dates and times. `rbac-matrix.e2e-spec.ts` reads every route from the controllers and checks each one for the three roles and for no token. | `hrms_test` |
| System | `backend/test/system-flow.e2e-spec.ts` | One working day end to end: the HR Admin adds a manager and an employee and links them, the employee checks in and out, a second check-in is rejected, three requests are submitted and decided, notifications are read, the three dashboards are checked at each step, and the deactivated employee can no longer log in. | `hrms_test` |
| Frontend | `frontend/src/**/*.test.ts(x)` | Pages with their loading, empty and error states, the API client, the route guard and the routes, the auth context, hooks, the navigation and the form rules. `fetch` is stubbed. | None |
| Postman / newman | `docs/postman/` | All endpoints against the running stack with the seeded demo users, in order, with status and field assertions. | `hrms` (development) |

## Postman collection

- `HRMS.postman_collection.json` (Collection v2.1) has one folder per module: Health, Auth,
  Departments, Employees, Attendance, Requests, Notifications, Dashboard. Run it top to bottom; later
  requests use the tokens and ids that earlier requests store in the environment.
- `HRMS.local.postman_environment.json` sets `baseUrl` to `http://localhost:3000` and holds the
  demo users of `.env.example`. If your `.env` uses other seed passwords, change them in the
  environment.
- The login requests store the JWT in `adminToken`, `managerToken`, `employeeToken` and
  `newEmployeeToken`.
- Each run creates two employees with unique emails (`postman.<time>@company.com`): one goes
  through attendance, requests, notifications and the dashboard, and the other is deactivated. A
  check-in is allowed once per day, so the run uses a new employee and can be repeated on the same
  day. The rows stay in the development database.
- `npx newman` downloads newman the first time; it is not a project dependency.

## Results

All tests pass. Counts after this change:

| Suite | Before | After |
|-------|--------|-------|
| Backend unit | 12 suites, 232 tests | 22 suites, 338 tests |
| Backend integration and system | 16 suites, 324 tests | 18 suites, 443 tests |
| Frontend | 17 files, 219 tests | 22 files, 282 tests |
| newman | (no collection) | 52 requests, 102 assertions, 0 failed |

### Backend unit coverage (`npx jest --coverage`)

| | Statements | Branches | Functions | Lines |
|-|-----------:|---------:|----------:|------:|
| Before | 56.86% | 76.08% | 39.13% | 56.21% |
| After | 71.42% | 89.13% | 70.53% | 71.44% |

These numbers count every file in `src`, including `main.ts`, the modules, the controllers, the
migrations and the seed. Those files are tested by the integration tests, which the unit coverage
does not measure. The services, repositories, guards, the JWT strategy and the DTOs are at or near
100%.

### Frontend coverage (`npx vitest run --coverage`, all files under `src`)

| | Statements | Branches | Functions | Lines |
|-|-----------:|---------:|----------:|------:|
| Before | 98.12% | 92.80% | 99.17% | 98.05% |
| After | 99.25% | 94.48% | 100% | 99.22% |

The only file with no coverage is `main.tsx`, which mounts the app in the browser.

### Gaps that were closed

- Backend: `jwt.strategy.ts`, `login.dto.ts`, `assign-employee.dto.ts` and `update-employee.dto.ts`,
  all repositories (0% of functions before), `review-queries.ts`, the `:type` pipe and the
  approve/reject mapping of `requests.controller.ts`, `app.setup.ts`, and the non-Error branch of
  the request listener.
- Frontend: `AuthContext` (broken stored session, 401 event, use outside the provider), `useApi`
  (non-Error failure, reload, late answer), `useUnreadNotifications`, `requestFormRules`, the route
  table (signed-out redirect, 403 page, 404 page) and closing the user menu by clicking outside it.
