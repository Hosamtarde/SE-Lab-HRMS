# Software Requirements Specification (final)

**HRMS - Human Resource Management System**

Palestine Polytechnic University (PPU) - Course: LAB SE (Software Engineering) - Instructor: Hazem Amayreh

| Name | Student ID |
|------|-----------|
| Hosam Tarade | 231102 |
| Mohammed Tarade | 231101 |
| Bahaa Zahedah | 231114 |

This is the final version of the SRS submitted in Phase 2 (`Phase 2_Lab_SE_HRMS.pdf` in the
repository root). It keeps the section structure and the requirement IDs (FR-01 to FR-13, BR-01 to
BR-13, NFR-01 to NFR-07, US-01 to US-13, UC-01 to UC-06) and describes the system as it is
implemented. What changed compared with Phase 2 is listed in section 6.

Related documents: [API.md](API.md) (API guide), [openapi.json](openapi.json) (exported OpenAPI
document), [TESTING.md](TESTING.md), [DOCKER.md](DOCKER.md), [DESIGN_PATTERNS.md](DESIGN_PATTERNS.md).

## 1. Introduction

### 1.1 Purpose

This document describes what the HRMS does. It is written for the team, the instructor, and anyone
who tests the system.

### 1.2 Product Description

The HRMS is a web-based Human Resource Management System for small and medium-sized enterprises
(SMEs). Enterprise HR systems such as Workday and SAP SuccessFactors are complex and cost $20-$100
per employee per month, and mid-level tools such as BambooHR, Zoho People, and OrangeHRM need paid
add-ons, a difficult setup, or technical support. Because of this, many SMEs still manage attendance
and requests manually, which causes data errors.

The HRMS gives SMEs one simple and affordable platform. Users log in with one of three roles:
Employee, Manager, or HR Admin. The HR Admin manages employees and links them to departments and
managers, employees check in and out every day, employees send leave, loan, and permission
requests, managers approve or reject them, the employee receives an in-app notification of the
decision, and every user sees a dashboard of today's attendance and requests, scoped by role.

## 2. Software Requirements Specification (SRS) Core Components

### 2.1 Scope & Business Rules

#### 2.1.1 In Scope

- Authentication and RBAC: secure JWT login with three roles (Employee, Manager, HR Admin).
- Employee and department management: the HR Admin adds, lists, views, updates, and deactivates
  employees and links them to departments and managers. Departments are listed from seed data.
- Attendance tracking: daily check-in/check-out at the server time, duplicate prevention, and
  automatic working-hour calculation.
- Requests workflow: employees submit leave, loan, or permission requests and list their own
  requests; managers list, approve or reject the Pending requests of their team; the employee is
  notified inside the system.
- Dashboard: role-based summary of today's attendance and of requests.

#### 2.1.2 Out of Scope

- Payroll, tasks, recruitment, performance evaluation, and reports.
- Creating or editing departments from the website (departments are added by seed data).
- Self sign-up (accounts are created by the HR Admin; the first HR Admin account is created by the
  seed script).
- Request types other than leave, loan, and permission.
- Notifications by email or SMS (notifications are shown inside the system).
- Biometric attendance devices and a native mobile app.
- Deleting employees, requests, attendance records, or notifications (no delete endpoint exists).

#### 2.1.3 Business Rules

The Phase 2 SRS defines thirteen business rules; all thirteen are kept. The "Implemented in" column
names the code that enforces each rule.

| ID | Rule | Implemented in |
|----|------|----------------|
| BR-01 | Only a user with an active account can log in. | `AuthService.login` checks `status`; `JwtStrategy.validate` also rejects the token of a user who became inactive (401). |
| BR-02 | Every user has exactly one role: Employee, Manager, or HR Admin. A Manager can do everything an Employee can do, and an HR Admin can do everything a Manager can do. | `users.role`; `backend/src/auth/role-hierarchy.ts` and `frontend/src/auth/roleHierarchy.ts` (Employee < Manager < HR Admin). |
| BR-03 | Only the HR Admin can add, update, and deactivate employees and link them to departments and managers. | `@Roles(Role.HRAdmin)` on `EmployeesController` and `DepartmentsController`. |
| BR-04 | Employees are never deleted. A deactivated employee cannot log in. | `EmployeesRepository.deactivateUser` sets `status = false`; there is no delete endpoint. |
| BR-05 | Every employee is linked to one department and one manager. | `employee_profiles.department_id` and `manager_id` are NOT NULL; `AssignEmployeeDto` and `CreateEmployeeDto` require both. |
| BR-06 | An employee can have only one check-in and one check-out per day. | Unique index on `attendance_records (user_id, attendance_date)`; `AttendanceService` answers 409. |
| BR-07 | A check-out is allowed only after a check-in on the same day, and its time must be later than the check-in time. | `AttendanceService.checkOut` (400). |
| BR-08 | Working hours are calculated by the system (check-out time minus check-in time). They cannot be typed in. | `calculateWorkingHours` in `backend/src/attendance/working-hours.ts`; no DTO accepts hours. |
| BR-09 | A request is one of three types: leave, loan, or permission. | Three tables and `RequestType` enum; `:type` accepts only these values (400 otherwise). |
| BR-10 | A new request always starts with the status Pending. | The `create` methods of the three request repositories always write `Pending` and no approver. |
| BR-11 | Only a manager can approve or reject a request, only for employees of his or her team, and only while it is Pending. A processed request cannot be changed. | `RequestsService.decide` and `updateStatusIfPending` (conditional update). The HR Admin may process requests of every team. Nobody processes their own request. |
| BR-12 | The employee is notified every time a request is approved or rejected. | `RequestDecidedEvent` and `RequestDecidedListener` (Observer, see [DESIGN_PATTERNS.md](DESIGN_PATTERNS.md)). |
| BR-13 | The dashboard shows own data to an Employee, team data to a Manager, and all data to an HR Admin. | `DashboardService.getDashboard`; the scope comes from the role in the token. |

### 2.2 System Actors & Interaction Specifications

| Actor | Description | How they log in |
|-------|-------------|-----------------|
| Employee | A person who works in the company and has an account. | Email and password on the login page (`/login`). |
| Manager | An employee who supervises a team (the employees whose `manager_id` is this user). Can do everything an Employee can do. | Same login page. |
| HR Admin | Manages the employees. Can do everything a Manager can do, for every team. The first account is created by the seed script. | Same login page. |

#### 2.2.1 Authentication and Authorization

The login uses JSON Web Tokens (JWT, `passport-jwt`). The user sends the email and password to
`POST /api/auth/login`. The system checks them with bcrypt and checks the account status, and
returns a token whose payload contains the user id (`sub`) and the role, together with the user's
id, first name, last name, email and role. The same message ("Invalid email or password") is
returned for a wrong password, an unknown email, and an inactive account. The token lifetime is set
with `JWT_EXPIRES_IN` (default `1h`).

The website stores the token and sends it in the header `Authorization: Bearer <token>` with every
request. `JwtAuthGuard` checks the token and that the user still exists and is active;
`RolesGuard` checks the role. A missing, invalid, or expired token, or an inactive user, gives 401;
a role that is not allowed gives 403. In the browser, `ProtectedRoute` sends signed-out users to
`/login` and shows a 403 page for a role that may not open a page; the navigation shows only the
links of the user's role (`frontend/src/app/nav.ts`).

**Table 2: Access rules (RBAC)**

| Function | Employee | Manager | HR Admin |
|----------|:--------:|:-------:|:--------:|
| Log in, check in / check out, see today's attendance, submit and list own requests, view and mark own notifications, view dashboard | Yes | Yes | Yes |
| List Pending requests, approve or reject requests | No | Yes (own team) | Yes (every employee) |
| Add, list, view, update, deactivate employees, link them to departments and managers, list departments and managers | No | No | Yes |

### 2.3 Functional Requirements (FR)

| ID | Requirement | Actor |
|----|-------------|-------|
| FR-01 | The system shall let a user log in with email and password and shall return a JWT token. | Employee, Manager, HR Admin |
| FR-02 | The system shall allow every function only for the roles that may use it and shall reject all other requests. | All |
| FR-03 | The system shall let the HR Admin add a new employee. | HR Admin |
| FR-04 | The system shall let the HR Admin update the data of an employee. | HR Admin |
| FR-05 | The system shall let the HR Admin deactivate an employee. A deactivated employee shall not be able to log in. | HR Admin |
| FR-06 | The system shall let the HR Admin link each employee to a department and a manager. | HR Admin |
| FR-07 | The system shall let an employee check in and check out once per day. | Employee |
| FR-08 | The system shall prevent a second check-in or a second check-out for the same employee on the same day. | Employee |
| FR-09 | The system shall calculate the working hours automatically when the employee checks out. | Employee |
| FR-10 | The system shall let an employee submit a leave, loan, or permission request and shall save it with the status Pending. | Employee |
| FR-11 | The system shall let a manager approve or reject a Pending request of an employee of the team. | Manager |
| FR-12 | The system shall notify the employee when a request is approved or rejected, and the employee can see the notification. | Employee, Manager |
| FR-13 | The system shall show a dashboard with today's attendance and the pending requests, according to the role. | Employee, Manager, HR Admin |

Notes on the implemented behaviour:

- FR-03: the HR Admin enters first name, last name, email, an initial password (at least 8
  characters), role, position, hire date, department, and manager. The user row and the profile row
  are written in one transaction. The manager must be an active Manager or HR Admin. A used email
  answers 409.
- FR-04: first name, last name, email, role, position, and hire date can be changed; only the fields
  sent are written. Nobody can change their own role.
- FR-05: nobody can deactivate their own account; deactivating an inactive employee answers 409.
  The employee's rows stay in every table.
- FR-06: the department and manager are chosen when the employee is added, and can be changed later
  with a separate assignment action. An employee cannot be their own manager, except an HR Admin
  (the top of the hierarchy).
- FR-07: the date and times come from the server clock (timezone `TZ`, default `Asia/Hebron`), never
  from the browser. The user can see today's record.
- FR-10: the leave start date and the permission date cannot be in the past; the leave end date
  cannot be before the start date; the permission start time must be earlier than the end time; the
  loan amount is greater than 0 with at most 2 decimals; every request needs a reason (at most 500
  characters). The user can list their own requests of all three types, newest first.
- FR-11: the Manager sees and processes the Pending requests of the employees he or she manages; the
  HR Admin those of every employee. A user never sees or processes their own request (403). A
  request outside a Manager's team answers 404, so its existence is not revealed. A request that is
  no longer Pending answers 409, also when two reviewers decide at the same moment.
- FR-12: the notification is created in the system (no email or SMS) with a title such as "Leave
  request approved". The user can list their notifications, see the unread count next to the
  Notifications link, and mark a notification as read.
- FR-13: see section 3.3.3 for the dashboard contents per role.

### 2.4 Non-Functional Requirements (NFR)

The Status column states what was implemented and how it was verified. Nothing marked "Not
measured" was tested; no performance or availability figures are claimed.

| Category | ID | Requirement | Status |
|----------|----|-------------|--------|
| Performance | NFR-01 | The main pages load in under 4 seconds, and check-in and submitting a request respond in under 2 seconds under normal load. | Not measured. No load or response-time test exists. |
| Security | NFR-02 | Passwords are stored only in hashed form, never as plain text. | Implemented: bcrypt with 10 rounds (`EmployeesService.create`, seed). Verified by `backend/test/employees.e2e-spec.ts` (the stored value is a bcrypt hash of the password) and `backend/src/employees/repositories/employees.repository.spec.ts` (the hash is never selected). |
| Security | NFR-03 | Every protected endpoint needs a valid login (401), and only the allowed roles can use it (403). | Implemented and verified by `backend/test/rbac-matrix.e2e-spec.ts`, which reads every route from the controllers and checks it for the three roles, for no token and for an invalid token. |
| Responsiveness | NFR-04 | The website works on a computer, a tablet, and a phone screen. | Implemented with a responsive layout; `frontend/UI_GUIDE.md` requires every page to be checked at 1280px and 360px with no sideways scrolling. No automated test checks screen widths. |
| Usability | NFR-05 | A first-time user can check in or submit a request without training. | Not measured. No usability test with users was done. Every page has loading, empty, and error states (`frontend/UI_GUIDE.md`), checked by the page tests. |
| Availability | NFR-06 | The system is available at least 95% of the time, especially during working hours. | Not measured. `GET /api/health` and a Docker health check on the backend image exist; no uptime monitoring was set up. |
| Accuracy | NFR-07 | The working hours are correct to two decimal places, checked by unit tests. | Implemented: hours are calculated in whole hundredths and stored as `DECIMAL(5,2)`. Verified by `backend/src/attendance/working-hours.spec.ts` and `backend/test/attendance-working-hours.e2e-spec.ts`. |

### 2.5 User Stories & Acceptance Criteria

The user stories are those of Phase 2. Changed acceptance details are marked "Final:".

| ID | User story | Acceptance (Given / When / Then) |
|----|-----------|----------------------------------|
| US-01 | As a user, I want to log in with my email and password, so that I can use the system according to my role. | Given I have an active account, when I enter the correct email and password, then I get a token and see the dashboard. Given I enter a wrong password or my account is inactive, when I log in, then I see an error and stay logged out. |
| US-02 | As an HR Admin, I want each function to be allowed only for the right roles, so that data is protected. | Given I am logged in as an Employee, when I call an HR Admin function, then the system rejects it (403). Given I have no token, when I call a protected function, then the system rejects it (401). |
| US-03 | As an HR Admin, I want to add an employee, so that the employee can use the system. | Given I am logged in as an HR Admin, when I enter all required data and save, then the employee and his or her account are saved. Given a field is missing or the email is used, when I save, then the system shows an error. |
| US-04 | As an HR Admin, I want to update an employee, so that the data stays correct. | Given an employee exists, when I change the data and save, then the record is updated. Given I enter invalid data, when I save, then the old data stays. |
| US-05 | As an HR Admin, I want to deactivate an employee, so that he or she cannot log in but the history stays. | Given an active employee, when I deactivate him or her, then the account becomes inactive and all records stay. Given a deactivated employee, when he or she logs in, then the login is rejected. |
| US-06 | As an HR Admin, I want to link an employee to a department and a manager, so that the company structure is correct. | Given I am adding an employee or changing an assignment, when I choose a department and a manager and save, then the employee is linked to them. Given no department or manager is chosen, when I save, then the system shows an error. |
| US-07 | As an employee, I want to check in and check out, so that my attendance is recorded. | Given I have not checked in today, when I press Check-in, then the check-in time is saved. Given I checked in today, when I press Check-out, then the check-out time is saved. Given I have not checked in, when I press Check-out, then the system rejects it. |
| US-08 | As an HR Admin, I want the system to block duplicate attendance, so that the data is accurate. | Given an employee already checked in today, when he or she presses Check-in again, then the system rejects it. Given an employee already checked out today, when he or she presses Check-out again, then the system rejects it. |
| US-09 | As an HR Admin, I want working hours to be calculated automatically, so that nobody calculates them by hand. | Given an employee checked in at 08:00, when he or she checks out at 16:30, then the working hours are 8.50. Given the check-out time is not later than the check-in time, when the employee checks out, then the system rejects it. |
| US-10 | As an employee, I want to submit a leave, loan, or permission request, so that I can ask for what I need without paper. | Given I am logged in, when I choose a type, enter valid details, and submit, then the request is saved as Pending. Given a required field is empty, when I submit, then the system shows an error. |
| US-11 | As a manager, I want to approve or reject the requests of my team, so that they are handled quickly. | Given a Pending request of my team, when I approve or reject it, then the status changes and I am saved as the approver. Given the request was already processed, when I try again, then the system rejects it. |
| US-12 | As an employee, I want to be notified about the decision on my request, so that I know the result. | Given my manager approves or rejects my request, when the status is saved, then I get a notification that I can see in my notifications list. Final: I also see the unread count and can mark a notification as read. |
| US-13 | As a user, I want a dashboard of today's attendance and pending requests, so that I see the important information at a glance. | Given I am an Employee, when I open the dashboard, then I see my attendance of today and my requests per status. Given I am a Manager, then I see today's attendance counts and the Pending requests per type for my team. Given I am an HR Admin, then I see the same for all active employees. |

### 2.6 Use Case Modeling & Specifications

#### 2.6.1 Use Case Diagram

The use cases are unchanged: Login, Manage Employees, Check In / Check Out, Submit Request,
Approve / Reject Request, View Dashboard. The Manager inherits the use cases of the Employee, and
the HR Admin inherits the use cases of the Manager.

#### 2.6.2 Use Case Specifications

Only the steps that differ from Phase 2 are given; the goals, actors, preconditions, triggers, and
postconditions are unchanged.

| Use case | Final main and alternative flows |
|----------|---------------------------------|
| UC-01 Login | As in Phase 2. 4a and 5a show the same error ("Invalid email or password"), so the page does not reveal whether the email exists or the account is inactive. After login the user lands on the dashboard (`/`). |
| UC-02 Manage Employees | 1. The HR Admin opens the employee list (`/employees`). 2. The HR Admin selects Add, Edit, Assignment, or Deactivate. 3. Add: name, email, initial password, role, position, hire date, department, manager. Edit: name, email, role, position, hire date. Assignment: department and manager. 4. Save. 5. The system validates and updates the database. 6. Deactivate asks for confirmation and sets the account to inactive. Alternatives: 5a missing or invalid data (400); 5b duplicate email (409); 5c unknown department or a manager who is not an active Manager or HR Admin (400); 6a own account or already inactive (400 / 409). |
| UC-03 Check In / Check Out | As in Phase 2; the times come from the server clock. 3a duplicate check-in (409). 6a no check-in today (400). 6b duplicate check-out (409). 7a check-out time not later than the check-in time (400). |
| UC-04 Submit Request | As in Phase 2. 5a missing or invalid data (400). 5b leave end date before the start date (400). 5c leave start date or permission date in the past (400). 5d permission start time not earlier than the end time (400). |
| UC-05 Approve / Reject Request | 1. The manager opens Pending Requests (`/requests/pending`). 2. Reviews the details. 3. Approves or rejects. 4. The system updates the status and saves the approver. 5. The system publishes a request-decided event and the listener creates the notification. 6. Confirmation. Alternatives: 3a already processed (409); 3b employee outside the team (404); 3c own request (403); 3d unknown request (404). |
| UC-06 View Dashboard | As in Phase 2. 3a no data for today: the counts are 0 and the attendance status is "not checked in". |

### 2.7 Requirements Traceability

The Phase 2 matrix (FR -> US -> UC -> Jira ticket -> TC) is replaced by the table below, which
links each requirement to the implemented endpoint(s), frontend page(s), and the test files that
cover it. Test paths are relative to the repository root. `backend/test/system-flow.e2e-spec.ts`
runs one working day through FR-01 to FR-13 end to end and is not repeated in every row.

#### 2.7.1 Functional requirements

| FR | US / UC | Endpoint(s) | Frontend page(s) | Test file(s) |
|----|---------|-------------|------------------|--------------|
| FR-01 | US-01 / UC-01 | `POST /api/auth/login` | `LoginPage` (`/login`) | `backend/src/auth/auth.service.spec.ts`, `backend/src/auth/dto/login.dto.spec.ts`, `backend/test/auth.e2e-spec.ts`, `frontend/src/pages/LoginPage.test.tsx`, `frontend/src/auth/AuthContext.test.tsx` |
| FR-02 | US-02 / UC-01 | every route except `GET /api/health` and `POST /api/auth/login` | `ProtectedRoute`, `ForbiddenPage`, navigation (`frontend/src/app/nav.ts`) | `backend/src/auth/roles.guard.spec.ts`, `backend/src/auth/jwt.strategy.spec.ts`, `backend/test/rbac.e2e-spec.ts`, `backend/test/rbac-matrix.e2e-spec.ts`, `frontend/src/auth/ProtectedRoute.test.tsx`, `frontend/src/app/routes.test.tsx`, `frontend/src/app/nav.test.ts`, `frontend/src/components/layout/Navigation.test.tsx` |
| FR-03 | US-03 / UC-02 | `POST /api/employees`, `GET /api/departments`, `GET /api/employees/managers` | `AddEmployeePage` (`/employees/new`) | `backend/src/employees/employees.service.spec.ts`, `backend/src/employees/dto/employee-dtos.spec.ts`, `backend/test/employees.e2e-spec.ts`, `frontend/src/pages/AddEmployeePage.test.tsx` |
| FR-04 | US-04 / UC-02 | `GET /api/employees`, `GET /api/employees/{id}`, `PATCH /api/employees/{id}` | `EmployeesPage` (`/employees`), `EditEmployeePage` (`/employees/:id/edit`) | `backend/src/employees/employees.service.spec.ts`, `backend/test/employees-update.e2e-spec.ts`, `frontend/src/pages/EmployeesPage.test.tsx`, `frontend/src/pages/EditEmployeePage.test.tsx` |
| FR-05 | US-05 / UC-02 | `PATCH /api/employees/{id}/deactivate` | `EmployeesPage` (with `ConfirmDialog`) | `backend/src/employees/employees.service.spec.ts`, `backend/src/employees/repositories/employees.repository.spec.ts`, `backend/test/employees-deactivate.e2e-spec.ts`, `backend/test/auth.e2e-spec.ts`, `frontend/src/pages/EmployeesPage.test.tsx`, `frontend/src/components/ui/ConfirmDialog.test.tsx` |
| FR-06 | US-06 / UC-02 | `PATCH /api/employees/{id}/assignment`, `POST /api/employees` | `EmployeeAssignmentPage` (`/employees/:id/assignment`), `AddEmployeePage` | `backend/src/employees/employees.service.spec.ts`, `backend/test/employees-assignment.e2e-spec.ts`, `frontend/src/pages/EmployeeAssignmentPage.test.tsx` |
| FR-07 | US-07 / UC-03 | `POST /api/attendance/check-in`, `POST /api/attendance/check-out`, `GET /api/attendance/today` | `AttendancePage` (`/attendance`) | `backend/src/attendance/attendance.service.spec.ts`, `backend/src/attendance/clock.spec.ts`, `backend/test/attendance-check-in-out.e2e-spec.ts`, `frontend/src/pages/AttendancePage.test.tsx` |
| FR-08 | US-08 / UC-03 | `POST /api/attendance/check-in`, `POST /api/attendance/check-out` | `AttendancePage` | `backend/src/attendance/attendance.service.spec.ts`, `backend/src/attendance/repositories/attendance.repository.spec.ts`, `backend/test/attendance-duplicates.e2e-spec.ts`, `backend/test/request-tables-schema.e2e-spec.ts` |
| FR-09 | US-09 / UC-03 | `POST /api/attendance/check-out` | `AttendancePage` | `backend/src/attendance/working-hours.spec.ts`, `backend/src/attendance/attendance.service.spec.ts`, `backend/test/attendance-working-hours.e2e-spec.ts` |
| FR-10 | US-10 / UC-04 | `POST /api/requests/leave`, `POST /api/requests/loan`, `POST /api/requests/permission`, `GET /api/requests/mine` | `RequestsPage` (`/requests`) | `backend/src/requests/requests.service.spec.ts`, `backend/src/requests/dto/request-dtos.spec.ts`, `backend/src/requests/repositories/request-repositories.spec.ts`, `backend/test/requests-submit.e2e-spec.ts`, `frontend/src/pages/RequestsPage.test.tsx`, `frontend/src/pages/requestFormRules.test.ts` |
| FR-11 | US-11 / UC-05 | `GET /api/requests/pending`, `PATCH /api/requests/{type}/{id}/approve`, `PATCH /api/requests/{type}/{id}/reject` | `PendingRequestsPage` (`/requests/pending`) | `backend/src/requests/requests.service.spec.ts`, `backend/src/requests/requests.controller.spec.ts`, `backend/src/requests/repositories/request-repositories.spec.ts`, `backend/test/requests-review.e2e-spec.ts`, `frontend/src/pages/PendingRequestsPage.test.tsx` |
| FR-12 | US-12 / UC-05 | `GET /api/notifications`, `GET /api/notifications/unread-count`, `PATCH /api/notifications/{id}/read` | `NotificationsPage` (`/notifications`), unread count in `Layout` | `backend/src/notifications/request-decided.listener.spec.ts`, `backend/src/notifications/notifications.service.spec.ts`, `backend/src/notifications/repositories/notifications.repository.spec.ts`, `backend/test/notifications.e2e-spec.ts`, `frontend/src/pages/NotificationsPage.test.tsx`, `frontend/src/hooks/useUnreadNotifications.test.tsx`, `frontend/src/components/Layout.test.tsx` |
| FR-13 | US-13 / UC-06 | `GET /api/dashboard` | `HomePage` (`/`) | `backend/src/dashboard/dashboard.service.spec.ts`, `backend/src/dashboard/repositories/dashboard.repository.spec.ts`, `backend/test/dashboard.e2e-spec.ts`, `frontend/src/pages/HomePage.test.tsx` |

#### 2.7.2 Business rules

| BR | Endpoint(s) | Frontend page(s) | Test file(s) |
|----|-------------|------------------|--------------|
| BR-01 | `POST /api/auth/login`, every protected route (token of an inactive user) | `LoginPage` | `backend/src/auth/auth.service.spec.ts`, `backend/src/auth/jwt.strategy.spec.ts`, `backend/test/auth.e2e-spec.ts`, `backend/test/employees-deactivate.e2e-spec.ts` |
| BR-02 | every protected route | `ProtectedRoute`, navigation | `backend/src/auth/roles.guard.spec.ts`, `backend/test/rbac-matrix.e2e-spec.ts`, `frontend/src/app/nav.test.ts`, `frontend/src/auth/ProtectedRoute.test.tsx` |
| BR-03 | `/api/employees*`, `GET /api/departments` | `EmployeesPage`, `AddEmployeePage`, `EditEmployeePage`, `EmployeeAssignmentPage` (HR Admin only) | `backend/test/rbac-matrix.e2e-spec.ts`, `backend/test/rbac.e2e-spec.ts`, `frontend/src/app/routes.test.tsx` |
| BR-04 | `PATCH /api/employees/{id}/deactivate` (no delete route) | `EmployeesPage` | `backend/src/employees/repositories/employees.repository.spec.ts`, `backend/test/employees-deactivate.e2e-spec.ts` |
| BR-05 | `POST /api/employees`, `PATCH /api/employees/{id}/assignment` | `AddEmployeePage`, `EmployeeAssignmentPage` | `backend/src/employees/dto/employee-dtos.spec.ts`, `backend/test/employees-assignment.e2e-spec.ts`, `backend/test/core-schema.e2e-spec.ts` |
| BR-06 | `POST /api/attendance/check-in`, `POST /api/attendance/check-out` | `AttendancePage` | `backend/test/attendance-duplicates.e2e-spec.ts`, `backend/test/request-tables-schema.e2e-spec.ts`, `backend/src/attendance/attendance.service.spec.ts` |
| BR-07 | `POST /api/attendance/check-out` | `AttendancePage` | `backend/src/attendance/attendance.service.spec.ts`, `backend/test/attendance-check-in-out.e2e-spec.ts`, `backend/test/attendance-duplicates.e2e-spec.ts` |
| BR-08 | `POST /api/attendance/check-out` | `AttendancePage` | `backend/src/attendance/working-hours.spec.ts`, `backend/test/attendance-working-hours.e2e-spec.ts` |
| BR-09 | `POST /api/requests/{leave,loan,permission}`, `PATCH /api/requests/{type}/{id}/approve`, `/reject` | `RequestsPage`, `PendingRequestsPage` | `backend/src/requests/requests.controller.spec.ts`, `backend/test/requests-review.e2e-spec.ts` |
| BR-10 | `POST /api/requests/leave`, `/loan`, `/permission` | `RequestsPage` | `backend/src/requests/repositories/request-repositories.spec.ts`, `backend/test/requests-submit.e2e-spec.ts` |
| BR-11 | `GET /api/requests/pending`, `PATCH /api/requests/{type}/{id}/approve`, `/reject` | `PendingRequestsPage` | `backend/src/requests/requests.service.spec.ts`, `backend/src/requests/repositories/request-repositories.spec.ts`, `backend/test/requests-review.e2e-spec.ts` |
| BR-12 | `PATCH /api/requests/{type}/{id}/approve`, `/reject`, `GET /api/notifications` | `NotificationsPage` | `backend/src/requests/requests.service.spec.ts`, `backend/src/notifications/request-decided.listener.spec.ts`, `backend/test/notifications.e2e-spec.ts` |
| BR-13 | `GET /api/dashboard` | `HomePage` | `backend/src/dashboard/dashboard.service.spec.ts`, `backend/test/dashboard.e2e-spec.ts`, `frontend/src/pages/HomePage.test.tsx` |

## 3. Architecture, Database & APIs

### 3.1 Database

The database is MySQL 8, accessed with TypeORM. It has the eight tables of Phase 2 and follows
Third Normal Form (3NF). The schema is created only by the migrations in
`backend/src/database/migrations/` (`CreateCoreTables`, `CreateRequestTables`,
`UniqueAttendancePerDay`); the seed `backend/src/database/seeds/01-core.seed.ts` adds the four
departments (Human Resources, Information Technology, Finance, Sales) and three users (HR Admin,
Manager, Employee) from environment variables. The seed is idempotent.

#### 3.1.1 Entity Relationship Diagram

```mermaid
erDiagram
    users ||--|| employee_profiles : "has (user_id)"
    departments ||--o{ employee_profiles : "contains (department_id)"
    users ||--o{ employee_profiles : "manages (manager_id)"
    users ||--o{ attendance_records : "records (user_id)"
    users ||--o{ leave_requests : "submits (user_id)"
    users ||--o{ loan_requests : "submits (user_id)"
    users ||--o{ permission_requests : "submits (user_id)"
    users |o--o{ leave_requests : "approves (approved_by)"
    users |o--o{ loan_requests : "approves (approved_by)"
    users |o--o{ permission_requests : "approves (approved_by)"
    users ||--o{ notifications : "receives (user_id)"

    users {
        int user_id PK
        varchar first_name
        varchar last_name
        varchar email UK
        varchar password
        varchar role
        boolean status
        datetime created_at
    }
    employee_profiles {
        int profile_id PK
        int user_id FK,UK
        int department_id FK
        int manager_id FK
        varchar position
        date hire_date
    }
    departments {
        int department_id PK
        varchar department_name UK
    }
    attendance_records {
        int attendance_id PK
        int user_id FK
        date attendance_date
        time check_in_time
        time check_out_time
        decimal working_hours
        datetime created_at
    }
    leave_requests {
        int leave_request_id PK
        int user_id FK
        varchar leave_type
        date start_date
        date end_date
        text reason
        varchar request_status
        int approved_by FK
        datetime created_at
    }
    loan_requests {
        int loan_id PK
        int user_id FK
        decimal loan_amount
        text reason
        varchar request_status
        int approved_by FK
        datetime created_at
    }
    permission_requests {
        int permission_id PK
        int user_id FK
        date permission_date
        time start_time
        time end_time
        text reason
        varchar request_status
        int approved_by FK
        datetime created_at
    }
    notifications {
        int notification_id PK
        int user_id FK
        varchar title
        varchar message
        varchar notification_type
        boolean is_read
        datetime created_at
    }
```

#### 3.1.2 Tables

Types are those created by the migrations. "Null" means the column allows NULL in the database;
"API" notes where the API is stricter than the column.

**users**

| Field | Type | Null | Notes |
|-------|------|------|-------|
| user_id | INT, auto increment | No | Primary key. |
| first_name, last_name | VARCHAR(50) | No | Name. |
| email | VARCHAR(100) | No | Unique. |
| password | VARCHAR(255) | No | bcrypt hash. The plain password is never stored. |
| role | VARCHAR(20) | No | `Employee`, `Manager`, or `HR Admin`. |
| status | BOOLEAN (TINYINT) | No | Default TRUE (active). FALSE = deactivated. |
| created_at | DATETIME(6) | No | Set when the user is created. |

**employee_profiles**

| Field | Type | Null | Notes |
|-------|------|------|-------|
| profile_id | INT, auto increment | No | Primary key. |
| user_id | INT | No | Foreign key to users. Unique (one profile per user). |
| department_id | INT | No | Foreign key to departments. |
| manager_id | INT | No | Foreign key to users (the manager). An HR Admin is their own manager. |
| position | VARCHAR(50) | Yes | Job title. API: required when an employee is added. |
| hire_date | DATE | Yes | API: required when an employee is added. |

**departments**

| Field | Type | Null | Notes |
|-------|------|------|-------|
| department_id | INT, auto increment | No | Primary key. |
| department_name | VARCHAR(100) | No | Unique. Rows come from the seed only. |

**attendance_records**

| Field | Type | Null | Notes |
|-------|------|------|-------|
| attendance_id | INT, auto increment | No | Primary key. |
| user_id | INT | No | Foreign key to users. |
| attendance_date | DATE | No | Unique together with user_id (BR-06). |
| check_in_time | TIME | Yes | Set by check-in from the server clock. Every row written by the API has it. |
| check_out_time | TIME | Yes | Empty until check-out. |
| working_hours | DECIMAL(5,2) | Yes | Calculated by the system, written together with check_out_time. |
| created_at | DATETIME(6) | No | Set when the row is created. |

**leave_requests**

| Field | Type | Null | Notes |
|-------|------|------|-------|
| leave_request_id | INT, auto increment | No | Primary key. |
| user_id | INT | No | Foreign key to users (the employee). |
| leave_type | VARCHAR(30) | No | Type of leave (free text). |
| start_date, end_date | DATE | No | end_date is not before start_date; start_date is not in the past. |
| reason | TEXT | Yes | API: required, at most 500 characters. |
| request_status | VARCHAR(20) | No | `Pending` (default), `Approved`, or `Rejected`. |
| approved_by | INT | Yes | Foreign key to users (the reviewer). Empty until processed. |
| created_at | DATETIME(6) | No | Set when the request is created. |

**loan_requests**

| Field | Type | Null | Notes |
|-------|------|------|-------|
| loan_id | INT, auto increment | No | Primary key. |
| user_id | INT | No | Foreign key to users (the employee). |
| loan_amount | DECIMAL(10,2) | No | Greater than 0, at most 99999999.99. |
| reason | TEXT | Yes | API: required, at most 500 characters. |
| request_status | VARCHAR(20) | No | `Pending` (default), `Approved`, or `Rejected`. |
| approved_by | INT | Yes | Foreign key to users (the reviewer). |
| created_at | DATETIME(6) | No | Set when the request is created. |

**permission_requests**

| Field | Type | Null | Notes |
|-------|------|------|-------|
| permission_id | INT, auto increment | No | Primary key. |
| user_id | INT | No | Foreign key to users (the employee). |
| permission_date | DATE | No | Not in the past. |
| start_time, end_time | TIME | No | end_time is later than start_time. |
| reason | TEXT | Yes | API: required, at most 500 characters. |
| request_status | VARCHAR(20) | No | `Pending` (default), `Approved`, or `Rejected`. |
| approved_by | INT | Yes | Foreign key to users (the reviewer). |
| created_at | DATETIME(6) | No | Set when the request is created. |

**notifications**

| Field | Type | Null | Notes |
|-------|------|------|-------|
| notification_id | INT, auto increment | No | Primary key. |
| user_id | INT | No | Foreign key to users (the receiver). |
| title | VARCHAR(150) | No | For example "Leave request approved". |
| message | VARCHAR(255) | No | For example "Your leave request was approved." |
| notification_type | VARCHAR(30) | Yes | `request` for request decisions. |
| is_read | BOOLEAN (TINYINT) | No | Default FALSE. |
| created_at | DATETIME(6) | No | Set when the notification is created. |

#### 3.1.3 Page Actions and Data Access

| Page action | API call | Tables | Operation |
|-------------|----------|--------|-----------|
| Log in | `POST /api/auth/login` | users | Read |
| List employees (HR Admin) | `GET /api/employees` | users, employee_profiles, departments | Read |
| Add an employee (HR Admin) | `GET /api/departments`, `GET /api/employees/managers`, `POST /api/employees` | users, employee_profiles, departments | Read, Insert |
| Edit an employee (HR Admin) | `GET /api/employees/{id}`, `PATCH /api/employees/{id}` | users, employee_profiles | Read, Update |
| Change department and manager (HR Admin) | `PATCH /api/employees/{id}/assignment` | employee_profiles, departments, users | Read, Update |
| Deactivate an employee (HR Admin) | `PATCH /api/employees/{id}/deactivate` | users | Update |
| Open attendance | `GET /api/attendance/today` | attendance_records | Read |
| Check in | `POST /api/attendance/check-in` | attendance_records | Read, Insert |
| Check out | `POST /api/attendance/check-out` | attendance_records | Read, Update |
| Submit a leave / loan / permission request | `POST /api/requests/leave`, `/loan`, `/permission` | leave_requests, loan_requests, permission_requests | Insert |
| List own requests | `GET /api/requests/mine` | the three request tables | Read |
| See pending requests (Manager, HR Admin) | `GET /api/requests/pending` | request tables, users, employee_profiles | Read |
| Approve or reject (Manager, HR Admin) | `PATCH /api/requests/{type}/{id}/approve`, `/reject` | request tables, employee_profiles, notifications | Read, Update, Insert |
| See notifications | `GET /api/notifications`, `GET /api/notifications/unread-count` | notifications | Read |
| Mark a notification as read | `PATCH /api/notifications/{id}/read` | notifications | Read, Update |
| Open the dashboard | `GET /api/dashboard` | users, employee_profiles, attendance_records, request tables | Read |

### 3.2 Architecture

The system uses a client-server REST architecture: a React single-page application (the View) and a
NestJS backend with a layered, modular structure (Controller -> Service -> Repository). The backend
has one module per domain: `auth`, `employees`, `attendance`, `requests`, `notifications`,
`dashboard`. The patterns are described in [DESIGN_PATTERNS.md](DESIGN_PATTERNS.md).

```mermaid
flowchart TB
    B["React front end (View)<br/>Login, Dashboard, Attendance, Requests,<br/>Pending Requests, Employees, Notifications"]
    subgraph API["NestJS back end (one module per domain)"]
        C["Controller layer<br/>REST endpoints, JwtAuthGuard and RolesGuard, DTO validation"]
        S["Service layer<br/>business rules BR-01 to BR-13"]
        R["Repository layer<br/>repository classes over TypeORM entities"]
        E["EventEmitter2<br/>RequestDecidedEvent"]
        L["RequestDecidedListener<br/>creates the notification"]
    end
    DB[("MySQL 8<br/>hrms database")]
    B -- "HTTP REST / JSON, JWT in the Authorization header" --> C
    C --> S
    S --> R
    S -- "publishes" --> E
    E -- "notifies" --> L
    L --> S
    R --> DB
```

| Part | What it does |
|------|--------------|
| Browser (React, Vite, TypeScript) | Runs the website. Calls the API under `/api` and sends the login token with every request. |
| NestJS API (Controller layer) | Receives the REST requests. Guards check the JWT and the role (RBAC). A global `ValidationPipe` checks the data. |
| Service layer | Contains the business rules (duplicate check-in, working hours, request status, team scope). Uses dependency injection. |
| Event emitter (Observer) | When a request is approved or rejected, `RequestsService` publishes `RequestDecidedEvent` and `RequestDecidedListener` creates the notification for the employee. |
| Repository layer (TypeORM) | Reads and writes the database. |
| MySQL | Stores the eight tables. |
| Docker | Runs the database and the backend in containers for development (`docker-compose.yml`), and the frontend (nginx), backend, and database for production (`docker-compose.prod.yml`). |

### 3.3 API Endpoints

Base path: `/api`. Protected routes need the header `Authorization: Bearer <token>`. Errors have the
body `{ "statusCode", "message", "error" }`: 400 invalid data or a broken business rule, 401 no
valid login, 403 role not allowed or own request, 404 not found or not visible to the user, 409
conflict (duplicate, or already processed).

The full, generated description is served by Swagger at `/api/docs` and exported to
[openapi.json](openapi.json). The table lists every operation of that document.

| Method | Path | Who | Result |
|--------|------|-----|--------|
| GET | `/health` | Anyone | 200 `{ status: "ok" }` |
| POST | `/auth/login` | Anyone | 200 `{ token, user }`; 400 invalid data; 401 wrong login or inactive |
| POST | `/employees` | HR Admin | 201 the new employee; 400 invalid data, unknown department or invalid manager; 409 email used |
| GET | `/employees` | HR Admin | 200 every employee, active and inactive, by name |
| GET | `/employees/managers` | HR Admin | 200 active Managers and HR Admins |
| GET | `/employees/{id}` | HR Admin | 200 one employee; 404 not found |
| PATCH | `/employees/{id}` | HR Admin | 200 the updated employee; 400 invalid data or own role; 404; 409 email used |
| PATCH | `/employees/{id}/deactivate` | HR Admin | 200 the inactive employee; 400 own account; 404; 409 already inactive |
| PATCH | `/employees/{id}/assignment` | HR Admin | 200 the employee; 400 unknown department, invalid manager or own manager; 404 |
| GET | `/departments` | HR Admin | 200 the departments by name |
| POST | `/attendance/check-in` | All roles | 201 the record; 409 already checked in |
| POST | `/attendance/check-out` | All roles | 200 the record with `workingHours`; 400 no check-in or time not later; 409 already checked out |
| GET | `/attendance/today` | All roles | 200 today's own record (empty times before check-in) |
| POST | `/requests/leave` | All roles | 201 the request (Pending); 400 invalid data |
| POST | `/requests/loan` | All roles | 201 the request (Pending); 400 invalid data |
| POST | `/requests/permission` | All roles | 201 the request (Pending); 400 invalid data |
| GET | `/requests/mine` | All roles | 200 own requests of all types, newest first |
| GET | `/requests/pending` | Manager, HR Admin | 200 Pending requests of the team (HR Admin: every employee), without the user's own |
| PATCH | `/requests/{type}/{id}/approve` | Manager, HR Admin | 200 the request with `approvedBy`; 400 bad type or id; 403 own request; 404 unknown or outside the team; 409 already processed |
| PATCH | `/requests/{type}/{id}/reject` | Manager, HR Admin | Same as approve |
| GET | `/notifications` | All roles | 200 own notifications, newest first |
| GET | `/notifications/unread-count` | All roles | 200 `{ count }` |
| PATCH | `/notifications/{id}/read` | All roles | 200 the notification; 400 bad id; 404 unknown or another user's |
| GET | `/dashboard` | All roles | 200 the dashboard, scoped by role (see 3.3.3) |

Every protected route can also answer 401, and the Manager and HR Admin routes 403, as listed in
[openapi.json](openapi.json).

#### 3.3.1 Example: Log in

```http
POST /api/auth/login
Content-Type: application/json

{ "email": "sara@company.com", "password": "Secret@123" }
```

Response 200:

```json
{ "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": { "userId": 12, "firstName": "Sara", "lastName": "Haddad",
            "email": "sara@company.com", "role": "Employee" } }
```

Wrong password -> 401 Unauthorized.

#### 3.3.2 Example: Submit a Leave Request and Approve It

```http
POST /api/requests/leave
Authorization: Bearer <token>

{ "leaveType": "Annual", "startDate": "2027-01-10", "endDate": "2027-01-14",
  "reason": "Family trip" }
```

Response 201:

```json
{ "requestId": 41, "type": "leave", "leaveType": "Annual", "startDate": "2027-01-10",
  "endDate": "2027-01-14", "reason": "Family trip", "requestStatus": "Pending",
  "createdAt": "2027-01-05T08:00:00.000Z" }
```

```http
PATCH /api/requests/leave/41/approve
Authorization: Bearer <Manager token>
```

Response 200: the same request with `"requestStatus": "Approved"` and `"approvedBy": 7`. The
employee now has the unread notification "Leave request approved".

The example values are sample data.

#### 3.3.3 Dashboard contents per role

`GET /api/dashboard` takes no parameters; the scope comes from the role in the token, and "today"
from the server clock. Only active employees are counted.

| Role | `scope` | `attendance` | `requests` |
|------|---------|--------------|------------|
| Employee | `self` | Own record of today: `status` (`NotCheckedIn`, `CheckedIn`, `CheckedOut`), `checkInTime`, `checkOutTime`, `workingHours` (null before check-out) | Own requests of the three types per status: `pending`, `approved`, `rejected` |
| Manager | `team` | For the employees he or she manages (without the manager): `totalEmployees`, `checkedIn` (not yet out), `checkedOut`, `notCheckedIn` | Pending requests of the team: `total`, `leave`, `loan`, `permission` |
| HR Admin | `company` | The same counts for every active employee | The same counts for every active employee |

The dashboard page (`HomePage`, `/`) shows these values in two cards: "Today's attendance" and
"My requests" for an Employee, and the team or company attendance and "Pending requests" for a
Manager or HR Admin.

### 3.4 Interfaces

- **User interface.** React pages: `LandingPage` (`/`, signed out), `LoginPage` (`/login`),
  `HomePage` dashboard (`/`), `AttendancePage` (`/attendance`), `RequestsPage` (`/requests`),
  `PendingRequestsPage` (`/requests/pending`, Manager and HR Admin), `EmployeesPage`
  (`/employees`), `AddEmployeePage` (`/employees/new`), `EditEmployeePage` (`/employees/:id/edit`),
  `EmployeeAssignmentPage` (`/employees/:id/assignment`) (the four employee pages for the HR Admin
  only), `NotificationsPage` (`/notifications`), a 403 page and a 404 page. Every page follows
  `frontend/UI_GUIDE.md` (shared UI components, design tokens, loading, empty and error states,
  visible focus, 360px width).
- **Software interface.** REST/JSON over HTTP, described by OpenAPI 3. Swagger UI is served at
  `/api/docs` and the document at `/api/docs-json` (`SWAGGER_ENABLED=false` turns both off). The
  exported document is [openapi.json](openapi.json); a Postman collection is in
  [postman/](postman/).
- **Database interface.** TypeORM over the MySQL driver; schema changes only through migrations.

### 3.5 Constraints

- Stack: NestJS (TypeScript), TypeORM, MySQL 8, JWT (passport-jwt), bcrypt, class-validator, Jest
  and supertest; React with Vite and TypeScript; Docker Compose.
- Server time: attendance dates and times and the "today" of requests and the dashboard come from
  the server clock in the timezone `TZ` (default `Asia/Hebron`).
- Departments exist only through the seed; the first HR Admin is created by the seed from
  environment variables.
- Secrets (`DB_PASSWORD`, `JWT_SECRET`, seed passwords) are passed at run time through `.env` or the
  host's settings and are not part of the images.
- Git workflow: feature branches `feature/HRMS-<number>-<short-name>`, pull requests into `main`,
  commit messages starting with `HRMS-<number>: `.

## 4. Testing, Docker and CI

- **Tests.** Backend unit tests (`backend/src/**/*.spec.ts`, Jest, services with mocked
  repositories), backend integration and system tests (`backend/test/*.e2e-spec.ts`, Jest and
  supertest against the `hrms_test` MySQL database), frontend tests (`frontend/src/**/*.test.ts(x)`,
  Vitest and Testing Library), and a Postman collection run with newman. Commands, coverage and the
  recorded results are in [TESTING.md](TESTING.md).
- **Docker.** Development: `docker-compose.yml` (MySQL 8 and the backend). Production:
  `backend/Dockerfile.prod`, `frontend/Dockerfile.prod` (nginx), and `docker-compose.prod.yml`; the
  backend container waits for the database, runs the migrations, and optionally the seed. See
  [DOCKER.md](DOCKER.md).
- **CI.** `.github/workflows/ci.yml` runs on pull requests and pushes to `main`: backend lint, unit
  tests, build and integration tests against a MySQL 8 service; frontend lint, tests and build; and
  a build of both production images (not pushed).

## 5. Jira Board

The backlog, sprints, and story points are those of the Phase 2 SRS (section 4 of the PDF). Later
tickets added beyond that backlog (for example the API documentation, HRMS-22) followed the same
branch and commit rules.

## 6. Changes since Phase 2

This section lists every difference found between the Phase 2 SRS and the implemented system. They
are design decisions made during implementation.

**Endpoints**

1. Updating an employee is `PATCH /api/employees/{id}` (partial update), not `PUT`.
2. Approve and reject are two routes, `PATCH /api/requests/{type}/{id}/approve` and `/reject`,
   without a body, instead of one `PATCH /api/requests/{type}/{id}/decision` with
   `{ "decision" }`.
3. Linking an employee to a department and a manager has its own route,
   `PATCH /api/employees/{id}/assignment`, and its own page. The department and manager are still
   chosen when an employee is added; they are not part of the edit form.
4. Endpoints added that the Phase 2 table did not list: `GET /api/health`, `GET /api/employees`,
   `GET /api/employees/{id}`, `GET /api/employees/managers`, `GET /api/departments`,
   `GET /api/attendance/today`, `GET /api/requests/mine`, `GET /api/notifications/unread-count`,
   `PATCH /api/notifications/{id}/read`, and the Swagger pages `/api/docs` and `/api/docs-json`.
5. Departments come from seed data only. There is a read-only `GET /api/departments` and no
   endpoint to create, edit, or delete a department (as already stated in the Phase 2 out-of-scope
   list).

**Status codes and rules**

6. A check-out without a check-in today answers 400, not 409. A check-out time that is not later
   than the check-in answers 400.
7. A decision on a request of an employee outside the Manager's team answers 404 (Phase 2: 403), so
   the request's existence is not revealed.
8. Nobody can approve or reject their own request (403), and the Pending list never shows the
   user's own requests. As a result an HR Admin's own request can only be processed by another
   HR Admin.
9. The HR Admin can list and process the Pending requests of every employee, not only of a team.
10. A user's token stops working (401) as soon as the user is deactivated, not only at the next
    login.
11. Additional validation rules: leave start date and permission date cannot be in the past; the
    permission start time must be earlier than the end time; the loan amount is at most
    99999999.99 with at most 2 decimals; nobody can change their own role or deactivate their own
    account; deactivating an inactive employee answers 409; the manager of an employee must be an
    active Manager or HR Admin.
12. The reason is required for all three request types (at most 500 characters), and position and
    hire date are required when an employee is added. In the database these columns still allow
    NULL, as in Phase 2.
13. Login failures always give the same message, also for an inactive account (UC-01 5a no longer
    names the reason).

**Notifications**

14. The in-app notification feature is complete: a notification is created through the Observer
    pattern (`RequestDecidedEvent` and `RequestDecidedListener`) for every approval and rejection,
    including those by the HR Admin. Users can also see an unread count and mark notifications as
    read. A failure to create the notification is logged and does not fail the decision.

**Dashboard**

15. The Employee dashboard shows the own requests as counts per status (pending, approved,
    rejected), not a list of pending requests. The Manager and HR Admin dashboards show counts
    (attendance today and Pending requests per type), not lists; the list of Pending requests is on
    the Pending Requests page. Only active employees are counted, and a Manager's team does not
    include the Manager.

**Database**

16. `attendance_records` has an extra `created_at` column, and `check_in_time` allows NULL in the
    database (every row written by the API has a check-in time).
17. `leave_requests.leave_type` is VARCHAR(30) (Phase 2: VARCHAR(20)).
18. `notifications.message` is VARCHAR(255) (Phase 2: TEXT); the messages are short fixed sentences.
19. Timestamps (`created_at`) are DATETIME(6). The one-record-per-day rule is a unique index on
    `(user_id, attendance_date)`, added by its own migration.
20. The HR Admin's profile names the HR Admin as their own manager, because `manager_id` is
    required (BR-05) and the HR Admin is the top of the hierarchy.

**Documentation, tests, and delivery**

21. The API is documented with Swagger/OpenAPI, and the document is exported to `docs/openapi.json`.
22. API testing uses Jest and supertest integration tests against a real MySQL test database, in
    addition to the Postman collection (run with newman). A role matrix test checks every route for
    every role.
23. A public landing page is shown at `/` to signed-out visitors.
24. Production Docker images and a GitHub Actions CI workflow were added.

**Not verified**

25. NFR-01 (response times), NFR-05 (usability), and NFR-06 (availability) were not measured; see
    section 2.4.
