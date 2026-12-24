# API documentation

The backend describes its REST API with OpenAPI 3 (Swagger). The document is generated from the
controllers and DTOs, so it always matches the running code.

| What | Local (dev stack) | Production |
|------|-------------------|------------|
| Interactive docs (Swagger UI) | http://localhost:3000/api/docs | `https://<public-url>/api/docs` |
| OpenAPI document (JSON) | http://localhost:3000/api/docs-json | `https://<public-url>/api/docs-json` |

Locally, start the stack first (`docker compose up --build`, see [DOCKER.md](DOCKER.md)). In
production, nginx forwards every `/api/` path to the backend, so the docs need no extra setup. Set
`SWAGGER_ENABLED=false` in `.env` to turn both pages off.

## Log in and call a protected route

1. In the **Auth** section open `POST /api/auth/login`, choose **Try it out** and send one of the
   demo users from `.env.example` (development only):

   | Role | Email | Password |
   |------|-------|----------|
   | HR Admin | `admin@hrms.local` | `Admin123!` |
   | Manager | `manager@hrms.local` | `Manager123!` |
   | Employee | `employee@hrms.local` | `Employee123!` |

2. Copy the `token` from the response.
3. Choose **Authorize** (top right), paste the token without the word `Bearer`, and confirm.
   Every protected route now sends `Authorization: Bearer <token>`. The token is kept when the page
   is reloaded; use **Logout** in the same dialog to remove it.

Every route lists the roles that may call it in its summary, and the status codes it can return.

## Roles

| Role | Can call |
|------|----------|
| Employee | Own attendance, own requests, own notifications, own dashboard, own payslips |
| Manager | Everything an Employee can, plus the Pending requests of their team (list, approve, reject), the attendance of their team and the team dashboard |
| HR Admin | Everything a Manager can, for every employee, plus employees, departments and payroll (issue, edit while unpaid, mark as paid) |

A higher role can always call the routes of a lower role (Employee < Manager < HR Admin).

## Errors

Every error has the body `{ "statusCode": 400, "message": "...", "error": "Bad Request" }`;
`message` is a list of the failed rules for invalid data.

| Status | Meaning |
|--------|---------|
| 400 | Invalid data, or a business rule that the data breaks |
| 401 | No token, an invalid or expired token, or an inactive account |
| 403 | The role is not allowed |
| 404 | Not found, or not visible to the user |
| 409 | Conflict with the current state (duplicate email, second check-in, request already processed, second payslip of a month, paid payslip) |

## Import into a client

- **OpenAPI file**: [openapi.json](openapi.json) is the document exported from the running app.
  Import it into Postman (**Import** > select the file), Insomnia or any OpenAPI tool. To export it
  again after a change, with the dev stack running:

  ```bash
  node -e "fetch('http://localhost:3000/api/docs-json').then((r) => r.json()).then((d) => require('fs').writeFileSync('docs/openapi.json', JSON.stringify(d, null, 2) + '\n'))"
  ```

- **Postman collection**: [postman/](postman/) has a ready collection with tests and a local
  environment; see [TESTING.md](TESTING.md#postman-collection).

## Modules

All routes are under `/api`.

| Tag | Routes | Roles |
|-----|--------|-------|
| Health | `GET /health` | Public |
| Auth | `POST /auth/login` | Public |
| Departments | `GET /departments` | HR Admin |
| Employees | `POST /employees`, `GET /employees`, `GET /employees/managers`, `GET /employees/{id}`, `PATCH /employees/{id}`, `PATCH /employees/{id}/deactivate`, `PATCH /employees/{id}/assignment` | HR Admin |
| Attendance | `POST /attendance/check-in`, `POST /attendance/check-out`, `GET /attendance/today` | All roles |
| Attendance | `GET /attendance` | Manager (own team), HR Admin (all employees) |
| Requests | `POST /requests/leave`, `POST /requests/loan`, `POST /requests/permission`, `GET /requests/mine` | All roles |
| Requests | `GET /requests/pending`, `PATCH /requests/{type}/{id}/approve`, `PATCH /requests/{type}/{id}/reject` | Manager, HR Admin |
| Notifications | `GET /notifications`, `GET /notifications/unread-count`, `PATCH /notifications/{id}/read` | All roles |
| Dashboard | `GET /dashboard` | All roles (scope by role) |
| Payroll | `POST /payroll`, `GET /payroll`, `GET /payroll/runs`, `PATCH /payroll/{id}`, `PATCH /payroll/{id}/pay` | HR Admin |
| Payroll | `GET /payroll/me`, `GET /payroll/{id}` | All roles (own payslips; HR Admin any payslip) |
