import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { DataSource, EntityManager, In } from 'typeorm';
import { toLocalMoment } from '../../attendance/clock';
import { AttendanceRecord } from '../../attendance/entities/attendance-record.entity';
import { RequestStatus } from '../../common/enums/request-status.enum';
import { Department } from '../../employees/entities/department.entity';
import { EmployeeProfile } from '../../employees/entities/employee-profile.entity';
import { User } from '../../employees/entities/user.entity';
import { Notification } from '../../notifications/entities/notification.entity';
import { PAYROLL_NOTIFICATION_TYPE } from '../../notifications/payslip.listener';
import { REQUEST_NOTIFICATION_TYPE } from '../../notifications/request-decided.listener';
import { Payroll } from '../../payroll/entities/payroll.entity';
import { LeaveRequest } from '../../requests/entities/leave-request.entity';
import { LoanRequest } from '../../requests/entities/loan-request.entity';
import { PermissionRequest } from '../../requests/entities/permission-request.entity';
import {
  attendanceDays,
  lastFullMonths,
  localDateTime,
  monthStartBefore,
  shiftWorkingDays,
} from '../demo/demo-calendar';
import {
  ApprovedRequests,
  ATTENDANCE_HISTORY_DAYS,
  attendanceContextOf,
  decisionNotice,
  PAYROLL_MONTHS,
  payslipNotices,
  planAttendance,
  planPayslip,
  planRequest,
  PlannedNotice,
  PlannedRequest,
} from '../demo/demo-plan';
import {
  DEMO_PEOPLE,
  DEMO_REQUESTS,
  demoEmailOf,
  DemoPerson,
} from '../demo/demo-roster';

const BCRYPT_ROUNDS = 10;

export const DEMO_SEED_FLAG = 'RUN_DEMO_SEED';

interface SeededPerson {
  person: DemoPerson;
  userId: number;
  managerId: number;
}

// Nobody knows this password: it is random, hashed at once, never printed and
// never stored in plain text, so nobody can log in as a demo employee.
function unknownPasswordHash(): Promise<string> {
  return bcrypt.hash(randomBytes(32).toString('base64url'), BCRYPT_ROUNDS);
}

async function departmentIdOf(
  manager: EntityManager,
  departmentName: string,
): Promise<number> {
  const existing = await manager.findOneBy(Department, { departmentName });
  if (existing) {
    return existing.departmentId;
  }
  const { identifiers } = await manager.insert(Department, { departmentName });
  return identifiers[0].departmentId as number;
}

async function userOf(
  manager: EntityManager,
  person: DemoPerson,
  today: string,
): Promise<User> {
  if (person.seedPrefix) {
    const email = process.env[`${person.seedPrefix}_EMAIL`];
    const user = email ? await manager.findOneBy(User, { email }) : null;
    if (!user) {
      throw new Error(
        `The demo seed needs the user ${person.seedPrefix}_EMAIL of the core seed; run it with RUN_SEED=true`,
      );
    }
    return user;
  }
  const email = demoEmailOf(person);
  const existing = await manager.findOneBy(User, { email });
  if (existing) {
    return existing;
  }
  const hireDate = monthStartBefore(today, person.hiredMonthsAgo);
  return manager.save(User, {
    firstName: person.firstName,
    lastName: person.lastName,
    email,
    password: await unknownPasswordHash(),
    role: person.role,
    status: person.active,
    createdAt: localDateTime(hireDate, '08:00:00'),
  });
}

// Users by email and profiles by user: existing ones are kept as they are.
async function seedPeople(
  manager: EntityManager,
  today: string,
): Promise<Map<string, SeededPerson>> {
  const seeded = new Map<string, SeededPerson>();
  for (const person of DEMO_PEOPLE) {
    const user = await userOf(manager, person, today);
    let profile = await manager.findOneBy(EmployeeProfile, {
      userId: user.userId,
    });
    if (!profile) {
      const managerId =
        person.managerKey === person.key
          ? user.userId
          : seeded.get(person.managerKey)!.userId;
      profile = await manager.save(EmployeeProfile, {
        userId: user.userId,
        departmentId: await departmentIdOf(manager, person.department),
        managerId,
        position: person.position,
        hireDate: monthStartBefore(today, person.hiredMonthsAgo),
      });
    }
    seeded.set(person.key, {
      person,
      userId: user.userId,
      managerId: profile.managerId,
    });
  }
  return seeded;
}

// The stored approved leaves and permissions of one user, so the attendance
// always matches the requests in the database.
async function approvedRequestsOf(
  manager: EntityManager,
  userId: number,
): Promise<ApprovedRequests> {
  const where = { userId, requestStatus: RequestStatus.Approved };
  const [leaves, permissions] = await Promise.all([
    manager.find(LeaveRequest, { where }),
    manager.find(PermissionRequest, { where }),
  ]);
  return { leaves, permissions };
}

// One record per user and day (BR-06): days that already have a record are
// skipped.
async function seedAttendance(
  manager: EntityManager,
  people: Map<string, SeededPerson>,
  now: Date,
): Promise<void> {
  const moment = toLocalMoment(now);
  const days = attendanceDays(moment.date, ATTENDANCE_HISTORY_DAYS);
  for (const { person, userId } of people.values()) {
    if (!person.active) {
      continue;
    }
    const planned = planAttendance(person.key, days, moment, {
      ...attendanceContextOf(await approvedRequestsOf(manager, userId)),
      missingCheckOutDay: person.missingCheckOutDaysAgo
        ? shiftWorkingDays(moment.date, -person.missingCheckOutDaysAgo)
        : undefined,
      skipToday: person.seedPrefix !== undefined,
    });
    const existing = await manager.find(AttendanceRecord, {
      select: { attendanceDate: true },
      where: { userId, attendanceDate: In(days) },
    });
    const taken = new Set(existing.map((record) => record.attendanceDate));
    const missing = planned.filter((day) => !taken.has(day.attendanceDate));
    if (missing.length > 0) {
      await manager.insert(
        AttendanceRecord,
        missing.map((record) => ({ ...record, userId })),
      );
    }
  }
}

async function addNotice(
  manager: EntityManager,
  userId: number,
  notificationType: string,
  notice: PlannedNotice,
): Promise<void> {
  await manager.insert(Notification, {
    userId,
    notificationType,
    title: notice.title,
    message: notice.message,
    isRead: notice.isRead,
    createdAt: notice.createdAt,
  });
}

// A request is identified by its person, type and reason. A new request is
// Pending (BR-10); a decided one names the employee's manager or the HR Admin
// (BR-11) and gets the notification RequestDecidedListener would write.
interface RequestColumns {
  userId: number;
  reason: string;
  requestStatus: RequestStatus;
  approvedBy: number | null;
  createdAt: Date;
}

// Adds the request unless the person already has one of its type with the
// same reason. Returns whether it was added.
async function addRequestIfMissing(
  manager: EntityManager,
  request: PlannedRequest,
  columns: RequestColumns,
): Promise<boolean> {
  const key = { userId: columns.userId, reason: columns.reason };
  switch (request.type) {
    case 'leave':
      if (await manager.existsBy(LeaveRequest, key)) {
        return false;
      }
      await manager.insert(LeaveRequest, {
        ...columns,
        leaveType: request.leaveType,
        startDate: request.startDate,
        endDate: request.endDate,
      });
      return true;
    case 'loan':
      if (await manager.existsBy(LoanRequest, key)) {
        return false;
      }
      await manager.insert(LoanRequest, {
        ...columns,
        loanAmount: request.loanAmount.toFixed(2),
      });
      return true;
    case 'permission':
      if (await manager.existsBy(PermissionRequest, key)) {
        return false;
      }
      await manager.insert(PermissionRequest, {
        ...columns,
        permissionDate: request.permissionDate,
        startTime: request.startTime,
        endTime: request.endTime,
      });
      return true;
  }
}

async function seedRequests(
  manager: EntityManager,
  people: Map<string, SeededPerson>,
  requests: readonly PlannedRequest[],
): Promise<void> {
  const adminId = people.get('admin')!.userId;
  for (const request of requests) {
    const { userId, managerId } = people.get(request.personKey)!;
    const decision = request.decision;
    let approvedBy: number | null = null;
    if (decision) {
      approvedBy = decision.by === 'admin' ? adminId : managerId;
    }
    const inserted = await addRequestIfMissing(manager, request, {
      userId,
      reason: request.reason,
      requestStatus: decision?.status ?? RequestStatus.Pending,
      approvedBy,
      createdAt: request.createdAt,
    });
    if (inserted && decision) {
      await addNotice(
        manager,
        userId,
        REQUEST_NOTIFICATION_TYPE,
        decisionNotice(request.type, decision),
      );
    }
  }
}

// One payslip per person and month (BR-16), for the last full months only.
// Every stored payslip of those months, also one of the payroll seed, gets the
// notifications PayslipListener would write, unless they already exist.
async function seedPayroll(
  manager: EntityManager,
  people: Map<string, SeededPerson>,
  today: string,
): Promise<void> {
  const months = lastFullMonths(today, PAYROLL_MONTHS);
  const lastMonth = months[months.length - 1];
  for (const { person, userId } of people.values()) {
    if (!person.active) {
      continue;
    }
    for (const month of months) {
      const exists = await manager.existsBy(Payroll, {
        userId,
        salaryMonth: month,
      });
      if (!exists) {
        const payslip = planPayslip(person, month, month === lastMonth);
        await manager.insert(Payroll, { ...payslip, userId });
      }
    }
    const stored = await manager.find(Payroll, {
      where: { userId, salaryMonth: In(months) },
    });
    for (const payslip of stored) {
      const notices = payslipNotices(
        person.key,
        payslip,
        payslip.salaryMonth === lastMonth,
      );
      for (const notice of notices) {
        const exists = await manager.existsBy(Notification, {
          userId,
          title: notice.title,
          message: notice.message,
        });
        if (!exists) {
          await addNotice(manager, userId, PAYROLL_NOTIFICATION_TYPE, notice);
        }
      }
    }
  }
}

// The demo data relative to `now`. Idempotent: it only adds missing rows and
// never changes an existing one. One transaction, so a failure adds nothing.
export async function seedDemoData(
  dataSource: DataSource,
  now: Date,
): Promise<void> {
  const today = toLocalMoment(now).date;
  const requests = DEMO_REQUESTS.map((script) => planRequest(script, today));
  await dataSource.transaction(async (manager) => {
    const people = await seedPeople(manager, today);
    await seedRequests(manager, people, requests);
    await seedAttendance(manager, people, now);
    await seedPayroll(manager, people, today);
  });
}

// Runs only when RUN_DEMO_SEED=true (default false), after the core and
// payroll seeds.
export default async function seedDemo(dataSource: DataSource): Promise<void> {
  if ((process.env[DEMO_SEED_FLAG] ?? 'false') !== 'true') {
    console.log(`${DEMO_SEED_FLAG} is not true, the demo data is skipped.`);
    return;
  }
  await seedDemoData(dataSource, new Date());
}
