import { LocalMoment } from '../../attendance/clock';
import { calculateWorkingHours } from '../../attendance/working-hours';
import { RequestStatus } from '../../common/enums/request-status.enum';
import { monthLabel } from '../../notifications/payslip.listener';
import { netSalaryOf } from '../../payroll/money';
import { PaymentStatus } from '../../payroll/payment-status.enum';
import {
  addDays,
  localDateTime,
  minutesOf,
  shiftWorkingDays,
  timeOf,
} from './demo-calendar';
import { randomFor } from './demo-random';
import {
  BASIC_SALARIES,
  DeciderKey,
  DemoPerson,
  DemoRequestScript,
} from './demo-roster';

// Pure functions that turn the roster and the request script into rows,
// relative to the moment the seed runs. They follow the same rules as the
// application: BR-06 to BR-08 for attendance, BR-10 and BR-11 for requests,
// BR-15 and BR-16 for payslips.

export const ATTENDANCE_HISTORY_DAYS = 14;
export const PAYROLL_MONTHS = 3;

const ABSENCE_CHANCE = 0.04;
const LATE_CHANCE = 0.1;
const EARLY_LEAVE_CHANCE = 0.07;
const BONUS_CHANCE = 0.2;
const DEDUCTION_CHANCE = 0.2;
const UNREAD_PAYSLIP_CHANCE = 0.6;

export interface PlannedAttendance {
  attendanceDate: string;
  checkInTime: string;
  checkOutTime: string | null;
  workingHours: number | null;
  createdAt: Date;
}

// Approved requests change the attendance of a day.
export interface AttendanceContext {
  // Days of approved leave: no attendance.
  leaveDays: ReadonlySet<string>;
  // Approved permissions by day.
  permissions: ReadonlyMap<string, { startTime: string; endTime: string }>;
  // The person forgot to check out on the last day they came in on or
  // before this day.
  missingCheckOutDay?: string;
  // No record today, so the person can check in during the demo.
  skipToday: boolean;
}

// One record per day at most (BR-06), a check-out only later than the
// check-in (BR-07) and working hours from the application's own function
// (BR-08). Today only shows what already happened at `now`.
export function planAttendance(
  personKey: string,
  days: readonly string[],
  now: LocalMoment,
  context: AttendanceContext,
): PlannedAttendance[] {
  const records: PlannedAttendance[] = [];
  for (const day of days) {
    const isToday = day === now.date;
    if (isToday && context.skipToday) {
      continue;
    }
    const random = randomFor('attendance', personKey, day);
    const absent = random.chance(ABSENCE_CHANCE);
    if (context.leaveDays.has(day) || absent) {
      continue;
    }

    let checkIn = random.chance(LATE_CHANCE)
      ? random.int(8 * 60 + 20, 9 * 60 + 10)
      : random.int(7 * 60 + 48, 8 * 60 + 8);
    let checkOut = random.chance(EARLY_LEAVE_CHANCE)
      ? random.int(14 * 60 + 30, 15 * 60 + 40)
      : random.int(16 * 60, 16 * 60 + 35);
    const permission = context.permissions.get(day);
    if (permission && minutesOf(permission.startTime) <= 9 * 60) {
      // A morning permission: the person arrives after it ends.
      checkIn = minutesOf(permission.endTime) + random.int(5, 20);
    } else if (permission && minutesOf(permission.endTime) >= 15 * 60) {
      // An afternoon permission: the person leaves when it starts.
      checkOut = minutesOf(permission.startTime) - random.int(0, 10);
    }
    const checkInTime = timeOf(checkIn, random.int(0, 59));
    let checkOutTime: string | null = timeOf(checkOut, random.int(0, 59));

    if (isToday && checkInTime >= now.time) {
      continue;
    }
    if (isToday && checkOutTime >= now.time) {
      checkOutTime = null;
    }
    records.push({
      attendanceDate: day,
      checkInTime,
      checkOutTime,
      workingHours: checkOutTime
        ? calculateWorkingHours(checkInTime, checkOutTime)
        : null,
      createdAt: localDateTime(day, checkInTime),
    });
  }
  const forgotten = context.missingCheckOutDay;
  if (forgotten) {
    const last = [...records]
      .reverse()
      .find(
        (record) =>
          record.attendanceDate <= forgotten &&
          record.attendanceDate < now.date,
      );
    if (last) {
      last.checkOutTime = null;
      last.workingHours = null;
    }
  }
  return records;
}

export interface PlannedDecision {
  status: RequestStatus.Approved | RequestStatus.Rejected;
  by: DeciderKey;
  decidedAt: Date;
  read: boolean;
}

interface PlannedRequestBase {
  personKey: string;
  reason: string;
  createdAt: Date;
  decision: PlannedDecision | null;
}

export interface PlannedLeave extends PlannedRequestBase {
  type: 'leave';
  leaveType: string;
  startDate: string;
  endDate: string;
}

export interface PlannedLoan extends PlannedRequestBase {
  type: 'loan';
  loanAmount: number;
}

export interface PlannedPermission extends PlannedRequestBase {
  type: 'permission';
  permissionDate: string;
  startTime: string;
  endTime: string;
}

export type PlannedRequest = PlannedLeave | PlannedLoan | PlannedPermission;

// The request script with real dates: the script counts working days from
// today, so the requests always sit around the day the seed runs.
export function planRequest(
  script: DemoRequestScript,
  today: string,
): PlannedRequest {
  const dayOf = (offset: number) => shiftWorkingDays(today, offset);
  const base: PlannedRequestBase = {
    personKey: script.personKey,
    reason: script.reason,
    createdAt: localDateTime(dayOf(script.createdDay), script.createdTime),
    decision: script.decision
      ? {
          status: script.decision.status,
          by: script.decision.by,
          decidedAt: localDateTime(
            dayOf(script.decision.day),
            script.decision.time,
          ),
          read: script.decision.read,
        }
      : null,
  };
  switch (script.type) {
    case 'leave':
      return {
        ...base,
        type: 'leave',
        leaveType: script.leaveType,
        startDate: dayOf(script.startDay),
        endDate: dayOf(script.endDay),
      };
    case 'loan':
      return { ...base, type: 'loan', loanAmount: script.loanAmount };
    case 'permission':
      return {
        ...base,
        type: 'permission',
        permissionDate: dayOf(script.day),
        startTime: script.startTime,
        endTime: script.endTime,
      };
  }
}

export interface ApprovedRequests {
  leaves: readonly { startDate: string; endDate: string }[];
  permissions: readonly {
    permissionDate: string;
    startTime: string;
    endTime: string;
  }[];
}

// The days of the approved leaves, and the approved permissions, of one
// person: they explain absences, late check-ins and early check-outs.
export function attendanceContextOf(
  approved: ApprovedRequests,
): Pick<AttendanceContext, 'leaveDays' | 'permissions'> {
  const leaveDays = new Set<string>();
  for (const leave of approved.leaves) {
    for (
      let day = leave.startDate;
      day <= leave.endDate;
      day = addDays(day, 1)
    ) {
      leaveDays.add(day);
    }
  }
  const permissions = new Map(
    approved.permissions.map(({ permissionDate, startTime, endTime }) => [
      permissionDate,
      { startTime, endTime },
    ]),
  );
  return { leaveDays, permissions };
}

export interface PlannedPayslip {
  salaryMonth: string;
  basicSalary: number;
  bonuses: number;
  deductions: number;
  netSalary: number;
  paymentStatus: PaymentStatus;
  generatedAt: Date;
  paidAt: Date | null;
}

export function basicSalaryOf(position: string): number {
  const salary = BASIC_SALARIES[position];
  if (salary === undefined) {
    throw new Error(`No basic salary for the position "${position}"`);
  }
  return salary;
}

// One payslip of a person for a month (YYYY-MM-01), issued on the 25th and
// paid on the 28th. The net is calculated with the application's own
// function, in whole hundredths (BR-15).
export function planPayslip(
  person: DemoPerson,
  salaryMonth: string,
  isLastMonth: boolean,
): PlannedPayslip {
  const random = randomFor('payslip', person.key, salaryMonth);
  const basicSalary = basicSalaryOf(person.position);
  const bonuses = random.chance(BONUS_CHANCE) ? random.int(3, 12) * 50 : 0;
  const deductions = random.chance(DEDUCTION_CHANCE)
    ? random.int(2500, 18000) / 100
    : 0;
  const paid = !isLastMonth || person.lastMonthPaid;
  const yearMonth = salaryMonth.slice(0, 7);
  return {
    salaryMonth,
    basicSalary,
    bonuses,
    deductions,
    netSalary: netSalaryOf(basicSalary, bonuses, deductions),
    paymentStatus: paid ? PaymentStatus.Paid : PaymentStatus.Unpaid,
    generatedAt: localDateTime(`${yearMonth}-25`, '09:30:00'),
    paidAt: paid ? localDateTime(`${yearMonth}-28`, '10:15:00') : null,
  };
}

export interface PlannedNotice {
  title: string;
  message: string;
  createdAt: Date;
  isRead: boolean;
}

const REQUEST_LABELS: Record<PlannedRequest['type'], string> = {
  leave: 'Leave',
  loan: 'Loan',
  permission: 'Permission',
};

// The same text as RequestDecidedListener writes.
export function decisionNotice(
  type: PlannedRequest['type'],
  decision: PlannedDecision,
): PlannedNotice {
  const label = REQUEST_LABELS[type];
  const word = decision.status.toLowerCase();
  return {
    title: `${label} request ${word}`,
    message: `Your ${label.toLowerCase()} request was ${word}.`,
    createdAt: decision.decidedAt,
    isRead: decision.read,
  };
}

// The notifications PayslipListener writes for one stored payslip: "Payslip
// issued", and "Payslip paid" when it is paid. Older months are read; for the
// last month, the newest notification is still unread for some people.
export function payslipNotices(
  personKey: string,
  payslip: Pick<
    PlannedPayslip,
    'salaryMonth' | 'paymentStatus' | 'generatedAt' | 'paidAt'
  >,
  isLastMonth: boolean,
): PlannedNotice[] {
  const month = monthLabel(payslip.salaryMonth);
  const paid = payslip.paymentStatus === PaymentStatus.Paid;
  const newestUnread =
    isLastMonth &&
    randomFor('notice', personKey, payslip.salaryMonth).chance(
      UNREAD_PAYSLIP_CHANCE,
    );
  const notices: PlannedNotice[] = [
    {
      title: 'Payslip issued',
      message: `Your payslip for ${month} was issued.`,
      createdAt: payslip.generatedAt,
      isRead: paid || !newestUnread,
    },
  ];
  if (paid) {
    notices.push({
      title: 'Payslip paid',
      message: `Your payslip for ${month} was paid.`,
      createdAt: payslip.paidAt ?? payslip.generatedAt,
      isRead: !newestUnread,
    });
  }
  return notices;
}
