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
| Backend unit | `backend/src/**/*.spec.ts` | Services (business rules BR-01 to BR-18), guards, the JWT strategy, DTO validation, the repositories' queries and edge cases, the money helpers (amounts in whole hundredths), the global validation pipe, the request and payslip listeners (Observer), the payroll seed, and the demo seed with its helpers (relative dates, working days, the fixed pseudo-random generator, payslip amounts in whole hundredths). Repositories and TypeORM are replaced by mocks. | None |
| API integration | `backend/test/*.e2e-spec.ts` | Every endpoint over HTTP: status codes (400/401/403/404/409), response bodies, database rows, the shared clock for dates and times, the team scope of the team attendance, the payroll money rules, the unique payslip per month, the locked Paid payslip, the payroll migration (revert and run again), the idempotent payroll seed, and the demo seed (`demo-seed.e2e-spec.ts`: nothing without `RUN_DEMO_SEED=true`, the expected rows once, no duplicates on a second run, valid attendance, payslips and decisions, the three demo logins, locked demo employees, and the Manager team scope). `rbac-matrix.e2e-spec.ts` reads every route from the controllers and checks each one for the three roles and for no token. | `hrms_test` |
| System | `backend/test/system-flow.e2e-spec.ts` | One working day end to end: the HR Admin adds a manager and an employee and links them, the employee checks in and out, a second check-in is rejected, three requests are submitted and decided, notifications are read, the three dashboards are checked at each step, and the deactivated employee can no longer log in. | `hrms_test` |
| Frontend | `frontend/src/**/*.test.ts(x)` | Pages with their loading, empty and error states, the shared UI components, the API client, the route guard and the routes, the auth context, hooks, the top bar (role-based links, notification bell, account menu, mobile menu), the dashboard cards and where they lead, the team attendance panel, the payroll pages, and the form rules. `fetch` is stubbed. | None |
| Postman / newman | `docs/postman/` | All endpoints against the running stack with the seeded demo users, in order, with status and field assertions. | `hrms` (development) |

## Postman collection

- `HRMS.postman_collection.json` (Collection v2.1) has one folder per module: Health, Auth,
  Departments, Employees, Attendance, Requests, Notifications, Dashboard, Payroll. Run it top to
  bottom; later requests use the tokens and ids that earlier requests store in the environment.
- The Attendance folder ends with the team attendance (`GET /api/attendance`): the Manager's team,
  one employee as HR Admin, an employee outside the team (404), an invalid date (400), the Employee
  (403) and no token (401). The Payroll folder issues a payslip for the new employee, then checks a
  second payslip for the same month (409), invalid amounts (400), the Manager (403), no token (401),
  the list, the totals per month, a change, the employee's own payslips, another user's payslip
  (404), paying it, paying it again and changing it after payment (409), and the two notifications.
- `HRMS.local.postman_environment.json` sets `baseUrl` to `http://localhost:3000` and holds the
  demo users of `.env.example`. If your `.env` uses other seed passwords, change them in the
  environment.
- The login requests store the JWT in `adminToken`, `managerToken`, `employeeToken` and
  `newEmployeeToken`.
- Each run creates two employees with unique emails (`postman.<time>@company.com`): one goes
  through attendance, requests, notifications, the dashboard and payroll, and the other is
  deactivated. A
  check-in is allowed once per day, so the run uses a new employee and can be repeated on the same
  day. The rows stay in the development database.
- `npx newman` downloads newman the first time; it is not a project dependency.

## Results

All tests pass. Counts before and after the redesign, the team attendance and payroll, and after
the demo data:

| Suite | Before | After payroll | After demo data |
|-------|--------|---------------|-----------------|
| Backend unit | 22 suites, 338 tests | 29 suites, 417 tests | 33 suites, 462 tests |
| Backend integration and system | 19 suites, 448 tests | 22 suites, 533 tests | 23 suites, 542 tests |
| Frontend | 22 files, 282 tests | 38 files, 504 tests | 38 files, 504 tests |
| newman | 52 requests, 102 assertions, 0 failed | 74 requests, 143 assertions, 0 failed | 74 requests, 143 assertions, 0 failed |

### Backend unit coverage (`npx jest --coverage`)

| | Statements | Branches | Functions | Lines |
|-|-----------:|---------:|----------:|------:|
| Before | 68.62% | 88.48% | 70.42% | 68.41% |
| After payroll | 69.81% | 92.41% | 72.05% | 69.66% |
| After demo data | 74.60% | 94.48% | 76.39% | 74.63% |

These numbers count every file in `src`, including `main.ts`, the modules, the controllers, the
migrations and the seed. Those files are tested by the integration tests, which the unit coverage
does not measure. The services, repositories, guards, the JWT strategy and the DTOs are at or near
100%.

### Frontend coverage (`npx vitest run --coverage`, all files under `src`)

| | Statements | Branches | Functions | Lines |
|-|-----------:|---------:|----------:|------:|
| Before | 99.37% | 94.53% | 100% | 99.35% |
| After | 99.61% | 96.50% | 100% | 99.59% |

The only file with no coverage is `main.tsx`, which mounts the app in the browser.

### Tests added

- Backend unit: `money.spec.ts`, `payroll-dtos.spec.ts`, `payroll.service.spec.ts`,
  `typeorm-payroll.repository.spec.ts`, `payslip.listener.spec.ts`, `02-payroll.seed.spec.ts`,
  `team-attendance-query.dto.spec.ts`, and the team cases of `attendance.service.spec.ts` and
  `attendance.repository.spec.ts`.
- Backend integration: `attendance-team.e2e-spec.ts`, `payroll.e2e-spec.ts` (including the
  unique index, an empty schema difference, and reverting and running the migration again),
  `payroll-seed.e2e-spec.ts` (the seed twice adds nothing and keeps an existing row), and the new
  routes in `rbac-matrix.e2e-spec.ts`.
- Frontend: the shared UI components (`Cards`, `Kit`, `Menu`, `DataTable` with row links and sorting,
  `Pagination`, `ConfirmDialog`, `Detail`), the top bar (`Navigation.test.tsx`, `Layout.test.tsx`,
  `nav.test.ts`, `routes.test.tsx`), `TeamAttendancePanel.test.tsx`, the six payroll pages, and the
  dashboard cards and their links in `HomePage.test.tsx`.
- Demo data: `demo-random.spec.ts`, `demo-calendar.spec.ts`, `demo-plan.spec.ts` and
  `demo.seed.spec.ts` (backend unit, in `backend/src/database/demo/`), and
  `demo-seed.e2e-spec.ts` (backend integration).
