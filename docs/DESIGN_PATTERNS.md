# Design patterns

This document describes the design patterns used in the HRMS backend and where to find them in
the code. Every class, file and test named here exists in the repository.

## Layered architecture

The backend is a NestJS application with one module per domain: `auth`, `employees`, `attendance`,
`requests`, `notifications`, `dashboard` and `payroll` (all under `backend/src/`, wired together in
`backend/src/app.module.ts`). Inside each module the code is split into three layers:

| Layer | Responsibility | Example |
|-------|----------------|---------|
| Controller | HTTP only: route, guards, DTO validation, status code. No business rules. | `backend/src/requests/requests.controller.ts` |
| Service | Business rules (BR-01 to BR-18) and the error to answer (400/403/404/409). | `backend/src/requests/requests.service.ts` |
| Repository | Database access with TypeORM. No HTTP and no business decisions. | `backend/src/requests/repositories/leave-requests.repository.ts` |

A request always flows Controller -> Service -> Repository -> MySQL. The reasons are:

- each layer can be tested on its own (services are unit tested with mocked repositories);
- business rules live in one place, so a rule such as "only while Pending" is not repeated in
  controllers or SQL scattered across the code;
- the controller code stays small and the same service can be reused by several routes (for
  example `approve` and `reject` both call `RequestsService.decide`).

## Repository pattern

### Where it is applied

Each repository class wraps one or more TypeORM `Repository<Entity>` objects (injected with
`@InjectRepository`) and exposes only the queries its service needs, with names from the domain.

| Repository class | File | Tables | Used by |
|------------------|------|--------|---------|
| `EmployeesRepository` | `backend/src/employees/repositories/employees.repository.ts` | `users`, `employee_profiles` | `EmployeesService` (`backend/src/employees/employees.service.ts`) |
| `DepartmentsRepository` | `backend/src/employees/repositories/departments.repository.ts` | `departments` | `EmployeesService` |
| `AttendanceRepository` | `backend/src/attendance/repositories/attendance.repository.ts` | `attendance_records`; `users`, `employee_profiles`, `departments` (read only, for the team attendance) | `AttendanceService` (`backend/src/attendance/attendance.service.ts`) |
| `LeaveRequestsRepository` | `backend/src/requests/repositories/leave-requests.repository.ts` | `leave_requests` | `RequestsService` (`backend/src/requests/requests.service.ts`) |
| `LoanRequestsRepository` | `backend/src/requests/repositories/loan-requests.repository.ts` | `loan_requests` | `RequestsService` |
| `PermissionRequestsRepository` | `backend/src/requests/repositories/permission-requests.repository.ts` | `permission_requests` | `RequestsService` |
| `NotificationsRepository` | `backend/src/notifications/repositories/notifications.repository.ts` | `notifications` | `NotificationsService` (`backend/src/notifications/notifications.service.ts`) |
| `DashboardRepository` | `backend/src/dashboard/repositories/dashboard.repository.ts` | `users`, `employee_profiles`, `attendance_records`, the three request tables (read only) | `DashboardService` (`backend/src/dashboard/dashboard.service.ts`) |
| `PayrollRepository` (contract) and `TypeOrmPayrollRepository` | `backend/src/payroll/repositories/payroll.repository.ts`, `backend/src/payroll/repositories/typeorm-payroll.repository.ts` | `payrolls`; `users`, `employee_profiles`, `departments` (read only) | `PayrollService` (`backend/src/payroll/payroll.service.ts`) |

Supporting details:

- The three request repositories share their review queries through
  `backend/src/requests/repositories/review-queries.ts` (`findPendingRequests`,
  `findRequestForReview`, `updateStatusIfPending`), because the three tables have the same
  `user_id`, `request_status` and `approved_by` columns and differ only in the id column.
- The three request repositories implement the interface `ReviewableRequests<T>`
  (`backend/src/requests/requests.types.ts`). `RequestsService.applyDecision` is written once
  against this interface and works for leave, loan and permission requests.
- `PayrollService` depends on the abstract class `PayrollRepository`, which lists the queries
  in domain words (`isActiveEmployee`, `create`, `findById`, `findMany`, `summarizeRuns`,
  `updateAmountsIfUnpaid`, `markPaidIfUnpaid`). `PayrollModule` binds it to the TypeORM implementation with
  `{ provide: PayrollRepository, useClass: TypeOrmPayrollRepository }`, so the service never sees
  TypeORM and its unit test passes a plain object with the same methods.
- `EmployeesService` uses TypeORM's `DataSource` only to open a transaction
  (`dataSource.transaction(...)`); the writes inside the transaction still go through
  `EmployeesRepository` (`createUser`, `createProfile`, `updateUser`, `updateProfile`), which take
  the transaction's `EntityManager` as a parameter.
- Exception: `AuthService` (`backend/src/auth/auth.service.ts`) injects TypeORM's own
  `Repository<User>` directly and calls `findOneBy`. It has two read queries only, so no separate
  repository class was written. TypeORM access still stays inside the service layer and never
  reaches a controller.

### What problem it solves here

- **Business rules stay out of SQL, and SQL stays out of business rules.** For example BR-10 ("a new
  request is Pending") is enforced in the repositories' `create` methods, which always write
  `requestStatus: Pending` and `approvedBy: null`; the service never builds an insert.
- **Race conditions are handled in one place.** `updateStatusIfPending` runs one conditional
  `UPDATE ... WHERE request_status = 'Pending'` and returns `false` when another reviewer was first;
  `AttendanceRepository.setCheckOut` writes only while `check_out_time IS NULL`;
  `EmployeesRepository.deactivateUser` changes only an active user;
  `PayrollRepository.updateAmountsIfUnpaid` and `markPaidIfUnpaid` write only while
  `payment_status = 'Unpaid'` (BR-17). The services turn a `false` into a 409.
- **Sensitive columns are never read by accident.** `EmployeesRepository` selects users through
  `PROFILE_SELECT`, which does not contain `password`.
- **Services can be unit tested without a database**, because a repository is a plain class that
  can be replaced by a mock object with the same methods.
- **The dashboard reads other modules' tables without calling their services.**
  `DashboardRepository` uses only the entities of the other modules and counts in SQL
  (`COUNT`, `SUM`), so no table is read into memory.

### Class diagram (requests example)

```mermaid
classDiagram
    direction LR
    class RequestsController {
        +approve(type, id, request) DecidedRequestItem
        +reject(type, id, request) DecidedRequestItem
    }
    class RequestsService {
        -leaveRequests: LeaveRequestsRepository
        -loanRequests: LoanRequestsRepository
        -permissionRequests: PermissionRequestsRepository
        -events: EventEmitter2
        +createLeave(userId, dto) LeaveRequestItem
        +listPending(user) PendingRequestItem[]
        +decide(user, type, id, decision) DecidedRequestItem
        -applyDecision(requests, toItem, user, id, decision) AppliedDecision
    }
    class ReviewableRequests~T~ {
        <<interface>>
        +findForReview(id) ReviewTarget~T~
        +updateStatusIfPending(id, status, approvedBy) boolean
    }
    class LeaveRequestsRepository {
        -requests: Repository~LeaveRequest~
        +create(userId, values) LeaveRequest
        +findByUser(userId) LeaveRequest[]
        +findPending(reviewerId, managerId) LeaveRequest[]
        +findForReview(id) ReviewTarget~LeaveRequest~
        +updateStatusIfPending(id, status, approvedBy) boolean
    }
    class TypeOrmRepository~LeaveRequest~ {
        <<TypeORM>>
        +insert()
        +find()
        +createQueryBuilder()
    }
    class LeaveRequest {
        <<entity leave_requests>>
        +leaveRequestId: number
        +userId: number
        +leaveType: string
        +startDate: string
        +endDate: string
        +reason: string
        +requestStatus: RequestStatus
        +approvedBy: number
        +createdAt: Date
    }
    RequestsController --> RequestsService : calls
    RequestsService --> LeaveRequestsRepository : uses
    LeaveRequestsRepository ..|> ReviewableRequests~T~ : implements
    LeaveRequestsRepository --> TypeOrmRepository~LeaveRequest~ : wraps
    TypeOrmRepository~LeaveRequest~ --> LeaveRequest : maps
```

`LoanRequestsRepository` and `PermissionRequestsRepository` have the same shape for their own
entities. `TypeOrmRepository` in the diagram stands for TypeORM's `Repository<LeaveRequest>` class.

### How it is tested

- **Services with mocked repositories (unit).** Each service spec builds the service with
  `Test.createTestingModule` and replaces the repository with `{ provide: XRepository, useValue: mock }`:
  `backend/src/requests/requests.service.spec.ts`, `backend/src/attendance/attendance.service.spec.ts`,
  `backend/src/employees/employees.service.spec.ts`, `backend/src/notifications/notifications.service.spec.ts`,
  `backend/src/dashboard/dashboard.service.spec.ts`, `backend/src/auth/auth.service.spec.ts`,
  `backend/src/payroll/payroll.service.spec.ts` (which builds the service with a mocked
  `PayrollRepository` object).
- **Repositories with a mocked TypeORM repository (unit).** These check the exact queries and the
  edge cases: `backend/src/requests/repositories/request-repositories.spec.ts` (including
  "changes the status only while it is still Pending" and "returns false when another reviewer was
  first"), `backend/src/attendance/repositories/attendance.repository.spec.ts`,
  `backend/src/employees/repositories/employees.repository.spec.ts` (also covers
  `DepartmentsRepository`), `backend/src/notifications/repositories/notifications.repository.spec.ts`,
  `backend/src/dashboard/repositories/dashboard.repository.spec.ts`,
  `backend/src/payroll/repositories/typeorm-payroll.repository.spec.ts`.
- **Against the real database (integration).** The `backend/test/*.e2e-spec.ts` files call the
  endpoints over HTTP against the `hrms_test` MySQL database and check the stored rows, for example
  `backend/test/requests-review.e2e-spec.ts` and `backend/test/attendance-duplicates.e2e-spec.ts`
  (two check-ins sent at the same time give one 201 and one 409).

## Observer pattern

### The flow

When a Manager or HR Admin approves or rejects a request, the employee must get an in-app
notification (BR-12). The requests module does not create the notification itself; it publishes an
event, and the notifications module observes it.

1. `RequestsService.decide` calls `applyDecisionOfType`, which runs the checks (404 unknown id,
   403 own request, 404 outside a Manager's team, 409 not Pending) and then the conditional update.
2. Only after the decision is saved, `decide` publishes the event:
   `this.events.emitAsync(REQUEST_DECIDED, new RequestDecidedEvent(type, id, employeeId, decision, user.userId))`.
   A 403, 404 or 409 throws before this line, so a failed decision publishes nothing.
3. `RequestDecidedListener.handle`, marked with `@OnEvent(REQUEST_DECIDED)`, receives the event and
   calls `NotificationsService.create` with the employee id, a title such as
   "Leave request approved", a message such as "Your leave request was approved." and
   `notificationType: 'request'`. The text names only the request type, never details such as a
   loan amount.
4. `NotificationsRepository.create` inserts the row as unread (`is_read = false`).
5. If creating the notification throws, the listener catches the error and logs it with NestJS
   `Logger` ("Could not create the notification for loan request 7"). It never rethrows, so the
   approve or reject answer is not affected: the decision is already saved.

`emitAsync` waits for the listener to finish, so in the normal case the notification exists before
the 200 response is sent. The employee then sees it through `GET /api/notifications` and the
unread count through `GET /api/notifications/unread-count`.

| Part | Class / constant | File |
|------|------------------|------|
| Event | `RequestDecidedEvent`, event name `REQUEST_DECIDED = 'request.decided'` | `backend/src/common/events/request-decided.event.ts` |
| Event bus | `EventEmitterModule.forRoot()` from `@nestjs/event-emitter` | `backend/src/app.module.ts` |
| Publisher (subject) | `RequestsService.decide`, using the injected `EventEmitter2` | `backend/src/requests/requests.service.ts` |
| Observer (listener) | `RequestDecidedListener.handle` with `@OnEvent(REQUEST_DECIDED)` | `backend/src/notifications/request-decided.listener.ts` |
| Registration | `RequestDecidedListener` in the `providers` of `NotificationsModule` | `backend/src/notifications/notifications.module.ts` |

### Sequence diagram: a manager approves a request, the employee gets a notification

```mermaid
sequenceDiagram
    autonumber
    actor M as Manager (browser)
    participant RC as RequestsController
    participant RS as RequestsService
    participant LR as LeaveRequestsRepository
    participant EE as EventEmitter2
    participant L as RequestDecidedListener
    participant NS as NotificationsService
    participant NR as NotificationsRepository
    participant DB as MySQL
    actor E as Employee (browser)

    M->>RC: PATCH /api/requests/leave/41/approve (Bearer token)
    Note over RC: JwtAuthGuard and RolesGuard (Manager or higher)
    RC->>RS: decide(user, leave, 41, Approved)
    RS->>LR: findForReview(41)
    LR->>DB: SELECT request with profile.manager_id
    DB-->>LR: request and managerId
    LR-->>RS: ReviewTarget
    Note over RS: checks: exists, not own, in team, still Pending
    RS->>LR: updateStatusIfPending(41, Approved, managerId)
    LR->>DB: UPDATE leave_requests SET request_status, approved_by WHERE Pending
    DB-->>LR: affected = 1
    LR-->>RS: true
    RS->>EE: emitAsync(request.decided, RequestDecidedEvent)
    EE->>L: handle(event)
    L->>NS: create(userId, title, message, type request)
    NS->>NR: create(values)
    NR->>DB: INSERT INTO notifications (is_read = false)
    alt insert succeeds
        DB-->>NR: new row
        NR-->>NS: Notification
        NS-->>L: NotificationItem
    else insert fails
        NR-->>L: error
        Note over L: Logger.error, the error is not rethrown
    end
    L-->>EE: done
    EE-->>RS: done
    RS-->>RC: DecidedRequestItem (Approved, approvedBy)
    RC-->>M: 200 OK
    E->>NS: GET /api/notifications (through NotificationsController)
    NS-->>E: [Leave request approved, unread]
```

### Why this decouples the modules

- `RequestsService` does not import anything from `backend/src/notifications/`; it only knows the
  event class in `backend/src/common/events/`. `NotificationsModule` does not import
  `RequestsModule` either. Neither module depends on the other; both depend only on `common`.
- The requests module does not know who listens or what they do. A new reaction (another listener)
  can be added without changing `RequestsService`.
- A failure in the notification does not undo or fail a saved decision, because the listener owns
  its own error handling.
- Each side is tested alone: the service spec checks that the event is published, the listener
  spec checks what the listener does with an event.

### How it is tested

- `backend/src/requests/requests.service.spec.ts` replaces `EventEmitter2` with
  `{ emitAsync: jest.fn() }` and checks, for each request type, that one `RequestDecidedEvent` is
  published "after the approval/rejection is saved" (the mock of `updateStatusIfPending` asserts that
  nothing was emitted yet), that it names the HR Admin when the HR Admin decides, and that nothing is
  published for a 404, 403 or 409.
- `backend/src/notifications/request-decided.listener.spec.ts` calls `handle` directly with a mocked
  `NotificationsService`: one notification with the right title and message for each of the six
  type/decision pairs, "logs a failed notification and does not throw", and "logs a failure that is
  not an Error as text".
- `backend/test/notifications.e2e-spec.ts` runs the whole chain against MySQL: each of the six
  approve/reject cases creates exactly one stored notification for the employee, the HR Admin's
  decision also notifies, no other user sees it, and a 409, 404 or 403 creates no notification.
- `backend/test/system-flow.e2e-spec.ts` step 10: the employee receives the two notifications of the
  decisions in step 9 and marks one as read.

The "listener fails but the decision still succeeds" case is covered by the listener unit test; no
integration test forces a database failure.

### Payslip notifications

Payroll uses the same mechanism. After a payslip is saved, `PayrollService.create` publishes
`PAYSLIP_ISSUED` and `PayrollService.pay` publishes `PAYSLIP_PAID`, both with a `PayslipEvent`
(`payrollId`, `employeeId`, `salaryMonth`), through `emitAsync`. `PayslipListener` creates the
notification "Payslip issued" or "Payslip paid" with `notificationType: 'payroll'`; the message
names only the month, never an amount. Like `RequestDecidedListener`, it logs a failure and never
rethrows. A 400, 404 or 409 throws before the event is published.

| Part | Class / constant | File |
|------|------------------|------|
| Event | `PayslipEvent`, event names `PAYSLIP_ISSUED = 'payslip.issued'` and `PAYSLIP_PAID = 'payslip.paid'` | `backend/src/common/events/payslip.event.ts` |
| Publisher (subject) | `PayrollService.create` and `PayrollService.pay` | `backend/src/payroll/payroll.service.ts` |
| Observer (listener) | `PayslipListener.handleIssued` and `handlePaid` with `@OnEvent` | `backend/src/notifications/payslip.listener.ts` |
| Registration | `PayslipListener` in the `providers` of `NotificationsModule` | `backend/src/notifications/notifications.module.ts` |

Tests: `backend/src/payroll/payroll.service.spec.ts` checks that each event is published with the
payslip on success and never on an error; `backend/src/notifications/payslip.listener.spec.ts` checks
the texts and the logged failure; `backend/test/payroll.e2e-spec.ts` checks that issuing and paying
each store one notification for the employee and that paying or editing a Paid payslip again
stores no further notification.

## Other patterns in the code

**Dependency injection.** Every service, repository, guard and listener is an `@Injectable()`
class that receives its collaborators through the constructor, and each module lists them in
`providers` (for example `backend/src/requests/requests.module.ts`). The `Clock` class
(`backend/src/attendance/clock.ts`) is the one place that reads the current date and time; it is
provided by `AttendanceModule` and injected into `AttendanceService`, `RequestsService` and
`DashboardService`, so tests replace it with a fixed time. This is what makes the mocks in the unit
tests possible.

**Guards and a decorator for RBAC.** `JwtAuthGuard` (`backend/src/auth/jwt-auth.guard.ts`) checks
the token through `JwtStrategy` (`backend/src/auth/jwt.strategy.ts`), which also rejects users that
became inactive. `@Roles(...)` (`backend/src/auth/roles.decorator.ts`) stores the lowest role
allowed on a controller or route as metadata, and `RolesGuard` (`backend/src/auth/roles.guard.ts`)
reads it with `Reflector` and compares it with `hasRequiredRole` (`backend/src/auth/role-hierarchy.ts`,
Employee < Manager < HR Admin). Controllers declare access with
`@UseGuards(JwtAuthGuard, RolesGuard)` and `@Roles(...)` and contain no role checks of their own.

**DTO validation pipe.** `configureApp` (`backend/src/app.setup.ts`) installs one global
`ValidationPipe({ whitelist: true, transform: true })`. Every request body is a DTO class with
`class-validator` decorators (for example `backend/src/requests/dto/create-loan-request.dto.ts`);
unknown fields are stripped and invalid data answers 400 before a service runs. Shared rules are
composed with `applyDecorators` in `backend/src/requests/dto/request-rules.ts` (`IsReason`, `IsDay`,
`IsTimeOfDay`). Route parameters use the built-in `ParseIntPipe` and a `ParseEnumPipe` for `:type`
(`backend/src/requests/requests.controller.ts`).

## Questions you may be asked

**1. What is the Repository pattern in this project, in one sentence?**
A repository class (for example `AttendanceRepository`) is the only code that talks to TypeORM for its
tables; services call methods with domain names such as `findOfDay` or `updateStatusIfPending` and
never write queries themselves.

**2. Where is the Observer pattern, and who is the subject and who is the observer?**
The subject is `RequestsService.decide` (`backend/src/requests/requests.service.ts`), which publishes
`RequestDecidedEvent` through `EventEmitter2`. The observer is `RequestDecidedListener`
(`backend/src/notifications/request-decided.listener.ts`), subscribed with
`@OnEvent(REQUEST_DECIDED)`. The event class is in `backend/src/common/events/request-decided.event.ts`.

**3. Why use an event instead of calling `NotificationsService` from `RequestsService`?**
So the requests module does not depend on the notifications module, a failing notification cannot
break a saved decision (the listener catches and logs it), and more reactions can be added later
without touching the requests code.

**4. How are the two patterns tested?**
Services are unit tested with mocked repositories and a mocked `EventEmitter2`
(`requests.service.spec.ts` checks the event is published once, only after the save, and never on
403/404/409). The listener is unit tested with a mocked `NotificationsService`
(`request-decided.listener.spec.ts`, including the failure case). Repositories are unit tested with
mocked TypeORM repositories, and `backend/test/notifications.e2e-spec.ts` checks the full chain
against MySQL.

**5. What would change without these patterns?**
Without repositories, TypeORM calls and query builders would be inside the services, so the service
unit tests would need a database or deep TypeORM mocks, and the conditional updates that prevent
double decisions would be repeated in several places. Without the observer, `RequestsService` would
import and call the notifications code directly, the two modules would be coupled, and an error while
saving a notification would turn a successful approval into a 500 answer unless every caller handled
it.

**6. How do I add a new listener or a new repository?**
Listener: create an `@Injectable()` class with a method marked `@OnEvent(REQUEST_DECIDED)` that
receives a `RequestDecidedEvent`, catch its own errors, and add it to the `providers` of its module;
`RequestsService` does not change. Repository: create an `@Injectable()` class that injects
`@InjectRepository(Entity) Repository<Entity>`, register the entity with
`TypeOrmModule.forFeature([...])` and the class in `providers` of the module, inject it into the
service, and write a spec that mocks the TypeORM repository plus a service spec that mocks the new
class.
