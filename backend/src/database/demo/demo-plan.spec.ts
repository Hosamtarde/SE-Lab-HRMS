import { LocalMoment } from '../../attendance/clock';
import { calculateWorkingHours } from '../../attendance/working-hours';
import { RequestStatus } from '../../common/enums/request-status.enum';
import { Role } from '../../common/enums/role.enum';
import {
  PayslipEvent,
  PAYSLIP_ISSUED,
} from '../../common/events/payslip.event';
import { RequestDecidedEvent } from '../../common/events/request-decided.event';
import { NotificationsService } from '../../notifications/notifications.service';
import { PayslipListener } from '../../notifications/payslip.listener';
import { RequestDecidedListener } from '../../notifications/request-decided.listener';
import { toCents } from '../../payroll/money';
import { PaymentStatus } from '../../payroll/payment-status.enum';
import {
  attendanceDays,
  isWorkingDay,
  lastFullMonths,
  shiftWorkingDays,
} from './demo-calendar';
import {
  ATTENDANCE_HISTORY_DAYS,
  AttendanceContext,
  attendanceContextOf,
  basicSalaryOf,
  decisionNotice,
  payslipNotices,
  planAttendance,
  planPayslip,
  planRequest,
} from './demo-plan';
import {
  BASIC_SALARIES,
  DEMO_PEOPLE,
  DEMO_REQUESTS,
  demoEmailOf,
  DemoPerson,
} from './demo-roster';

const NOW: LocalMoment = { date: '2026-12-24', time: '11:30:00' };
const DAYS = attendanceDays(NOW.date, ATTENDANCE_HISTORY_DAYS);
const NO_CONTEXT: AttendanceContext = {
  leaveDays: new Set(),
  permissions: new Map(),
  skipToday: false,
};
const person = (key: string): DemoPerson =>
  DEMO_PEOPLE.find((candidate) => candidate.key === key)!;
const planAll = (today: string) =>
  DEMO_REQUESTS.map((script) => planRequest(script, today));

describe('demo roster', () => {
  const active = DEMO_PEOPLE.filter((p) => p.active);

  it('has 16 active people and one inactive, with the three seed users', () => {
    expect(active).toHaveLength(16);
    expect(DEMO_PEOPLE.filter((p) => !p.active).map((p) => p.key)).toEqual([
      'tariq',
    ]);
    expect(DEMO_PEOPLE.filter((p) => p.seedPrefix).map((p) => p.key)).toEqual([
      'admin',
      'manager',
      'employee',
    ]);
  });

  it('names every manager before the people they manage', () => {
    const seen = new Set<string>();
    for (const p of DEMO_PEOPLE) {
      expect(p.managerKey === p.key || seen.has(p.managerKey)).toBe(true);
      const manager = person(p.managerKey);
      expect([Role.Manager, Role.HRAdmin]).toContain(manager.role);
      seen.add(p.key);
    }
  });

  it('gives the demo manager a team of 5 that includes the demo employee', () => {
    const team = active.filter((p) => p.managerKey === 'manager');
    expect(team.map((p) => p.key)).toEqual([
      'employee',
      'omar',
      'sara',
      'james',
      'rania',
    ]);
    expect(
      DEMO_PEOPLE.filter((p) => p.role === Role.Manager).map((p) => p.key),
    ).toEqual(['manager', 'yousef', 'khaled']);
  });

  it('uses unique @hrms.local emails, short names and known positions', () => {
    const emails = DEMO_PEOPLE.filter((p) => !p.seedPrefix).map(demoEmailOf);
    expect(new Set(emails).size).toBe(emails.length);
    expect(emails).toContain('omar.khalil@hrms.local');
    for (const email of emails) {
      expect(email).toMatch(/^[a-z]+\.[a-z]+@hrms\.local$/);
    }
    for (const p of DEMO_PEOPLE) {
      expect(p.firstName.length).toBeLessThanOrEqual(50);
      expect(p.position.length).toBeLessThanOrEqual(50);
      expect(BASIC_SALARIES[p.position]).toBeGreaterThan(0);
    }
  });
});

describe('planAttendance', () => {
  it('is the same on every run', () => {
    expect(planAttendance('omar', DAYS, NOW, NO_CONTEXT)).toEqual(
      planAttendance('omar', DAYS, NOW, NO_CONTEXT),
    );
  });

  it('follows BR-06 to BR-08 for every active person', () => {
    let records = 0;
    let late = 0;
    let early = 0;
    let absent = 0;
    for (const p of DEMO_PEOPLE.filter((candidate) => candidate.active)) {
      const planned = planAttendance(p.key, DAYS, NOW, NO_CONTEXT);
      const dates = planned.map((record) => record.attendanceDate);
      expect(new Set(dates).size).toBe(dates.length);
      absent += DAYS.length - planned.length;
      for (const record of planned) {
        records++;
        expect(isWorkingDay(record.attendanceDate)).toBe(true);
        expect(record.attendanceDate <= NOW.date).toBe(true);
        if (record.checkInTime > '08:15:00') late++;
        if (record.checkOutTime && record.checkOutTime < '16:00:00') early++;
        if (record.checkOutTime) {
          expect(record.checkOutTime > record.checkInTime).toBe(true);
          expect(record.workingHours).toBe(
            calculateWorkingHours(record.checkInTime, record.checkOutTime),
          );
        } else {
          expect(record.workingHours).toBeNull();
        }
      }
    }
    expect(records).toBeGreaterThan(200);
    expect(late).toBeGreaterThan(5);
    expect(early).toBeGreaterThan(3);
    expect(absent).toBeGreaterThan(0);
  });

  it('only shows what already happened today', () => {
    const early: LocalMoment = { date: NOW.date, time: '07:00:00' };
    const records = planAttendance('omar', DAYS, early, NO_CONTEXT);
    expect(records.some((r) => r.attendanceDate === NOW.date)).toBe(false);

    for (const p of DEMO_PEOPLE) {
      const today = planAttendance(p.key, DAYS, NOW, NO_CONTEXT).find(
        (r) => r.attendanceDate === NOW.date,
      );
      if (today) {
        expect(today.checkInTime < NOW.time).toBe(true);
        expect(today.checkOutTime).toBeNull();
      }
    }
    const evening: LocalMoment = { date: NOW.date, time: '23:00:00' };
    const done = planAttendance('omar', DAYS, evening, NO_CONTEXT).find(
      (r) => r.attendanceDate === NOW.date,
    );
    expect(done?.checkOutTime).not.toBeNull();
  });

  it('leaves today free when asked and skips approved leave days', () => {
    const days = planAttendance('omar', DAYS, NOW, {
      ...NO_CONTEXT,
      leaveDays: new Set([DAYS[0], DAYS[1]]),
      skipToday: true,
    }).map((r) => r.attendanceDate);
    expect(days).not.toContain(NOW.date);
    expect(days).not.toContain(DAYS[0]);
    expect(days).not.toContain(DAYS[1]);
  });

  it('moves the check-in or check-out around an approved permission', () => {
    const [morning, afternoon] = [DAYS[2], DAYS[3]];
    const records = planAttendance('omar', DAYS, NOW, {
      ...NO_CONTEXT,
      permissions: new Map([
        [morning, { startTime: '08:00:00', endTime: '10:00:00' }],
        [afternoon, { startTime: '14:00:00', endTime: '16:00:00' }],
      ]),
    });
    const of = (day: string) => records.find((r) => r.attendanceDate === day);
    expect(of(morning)!.checkInTime >= '10:05:00').toBe(true);
    expect(of(morning)!.checkInTime < '10:21:00').toBe(true);
    expect(of(afternoon)!.checkOutTime! <= '14:00:59').toBe(true);
    expect(of(afternoon)!.checkOutTime! >= '13:50:00').toBe(true);
  });

  it('keeps a check-in without check-out on the given old day', () => {
    const day = shiftWorkingDays(NOW.date, -9);
    const records = planAttendance('james', DAYS, NOW, {
      ...NO_CONTEXT,
      missingCheckOutDay: day,
    });
    const open = records.filter((r) => r.checkOutTime === null);
    expect(open.map((r) => r.attendanceDate)).toEqual([day, NOW.date]);
    expect(open[0]).toMatchObject({ workingHours: null });
    expect(open[0].checkInTime).toMatch(/^\d{2}:\d{2}:\d{2}$/);
  });

  it('moves the missing check-out to the last day the person came in', () => {
    const day = shiftWorkingDays(NOW.date, -9);
    const before = shiftWorkingDays(NOW.date, -10);
    const open = planAttendance('james', DAYS, NOW, {
      ...NO_CONTEXT,
      leaveDays: new Set([day]),
      missingCheckOutDay: day,
    }).filter((r) => r.checkOutTime === null && r.attendanceDate < NOW.date);
    expect(open.map((r) => r.attendanceDate)).toEqual([before]);
    // Never today, and nothing when there is no earlier day.
    expect(
      planAttendance('james', DAYS, NOW, {
        ...NO_CONTEXT,
        missingCheckOutDay: '2020-01-01',
      }).filter((r) => r.attendanceDate < NOW.date && !r.checkOutTime),
    ).toEqual([]);
  });
});

describe('planRequest', () => {
  const todays = ['2026-12-24', '2026-12-26', '2027-03-01', '2027-06-15'];

  it('has 25 requests: 10 Pending, 11 Approved and 4 Rejected', () => {
    const statuses = planAll(NOW.date).map(
      (r) => r.decision?.status ?? RequestStatus.Pending,
    );
    expect(statuses.filter((s) => s === RequestStatus.Pending)).toHaveLength(
      10,
    );
    expect(statuses.filter((s) => s === RequestStatus.Approved)).toHaveLength(
      11,
    );
    expect(statuses.filter((s) => s === RequestStatus.Rejected)).toHaveLength(
      4,
    );
  });

  it.each(todays)(
    'could have been made through the application (today %s)',
    (today) => {
      const startOfToday = new Date(`${today}T00:00:00`);
      const reasons = new Set<string>();
      for (const request of planAll(today)) {
        const key = `${request.personKey}|${request.type}|${request.reason}`;
        expect(reasons.has(key)).toBe(false);
        reasons.add(key);
        expect(request.createdAt.getTime()).toBeLessThan(
          startOfToday.getTime(),
        );
        const createdDay = toDay(request.createdAt);
        if (request.type === 'leave') {
          expect(request.startDate >= createdDay).toBe(true);
          expect(request.endDate >= request.startDate).toBe(true);
          expect(isWorkingDay(request.startDate)).toBe(true);
        }
        if (request.type === 'permission') {
          expect(request.permissionDate >= createdDay).toBe(true);
          expect(request.startTime < request.endTime).toBe(true);
        }
        if (request.type === 'loan') {
          expect(request.loanAmount).toBeGreaterThan(0);
        }
        if (request.decision) {
          expect(request.decision.decidedAt.getTime()).toBeGreaterThan(
            request.createdAt.getTime(),
          );
          expect(request.decision.decidedAt.getTime()).toBeLessThan(
            startOfToday.getTime(),
          );
        } else {
          // A Pending leave or permission is still ahead.
          const ahead =
            request.type === 'leave'
              ? request.startDate
              : request.type === 'permission'
                ? request.permissionDate
                : today;
          expect(ahead >= today).toBe(true);
        }
      }
    },
  );

  it('places the dates relative to today', () => {
    const [leave] = planAll('2026-12-24');
    const [later] = planAll('2027-03-01');
    expect(leave).toMatchObject({
      type: 'leave',
      startDate: '2027-01-05',
      endDate: '2027-01-07',
    });
    expect(later).toMatchObject({
      startDate: '2027-03-11',
      endDate: '2027-03-15',
    });
  });

  it('turns approved leave and permissions into attendance context', () => {
    // A leave over a weekend lists the weekend days too; they have no
    // attendance anyway.
    const context = attendanceContextOf({
      leaves: [
        { startDate: '2026-12-24', endDate: '2026-12-27' },
        { startDate: '2026-12-10', endDate: '2026-12-10' },
      ],
      permissions: [
        {
          permissionDate: '2026-12-23',
          startTime: '14:00:00',
          endTime: '16:00:00',
        },
      ],
    });
    expect([...context.leaveDays]).toEqual([
      '2026-12-24',
      '2026-12-25',
      '2026-12-26',
      '2026-12-27',
      '2026-12-10',
    ]);
    expect([...context.permissions]).toEqual([
      ['2026-12-23', { startTime: '14:00:00', endTime: '16:00:00' }],
    ]);
    expect(attendanceContextOf({ leaves: [], permissions: [] })).toEqual({
      leaveDays: new Set(),
      permissions: new Map(),
    });
  });
});

function toDay(moment: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`;
}

describe('planPayslip', () => {
  const months = lastFullMonths(NOW.date, 3);

  it('computes the net in whole hundredths with the application rule', () => {
    let withBonus = 0;
    let withDeduction = 0;
    for (const p of DEMO_PEOPLE.filter((candidate) => candidate.active)) {
      for (const month of months) {
        const payslip = planPayslip(p, month, month === months[2]);
        expect(toCents(payslip.netSalary)).toBe(
          toCents(payslip.basicSalary) +
            toCents(payslip.bonuses) -
            toCents(payslip.deductions),
        );
        expect(Number(payslip.netSalary.toFixed(2))).toBe(payslip.netSalary);
        expect(payslip.basicSalary).toBe(BASIC_SALARIES[p.position]);
        if (payslip.bonuses > 0) withBonus++;
        if (payslip.deductions > 0) withDeduction++;
      }
    }
    expect(withBonus).toBeGreaterThan(0);
    expect(withDeduction).toBeGreaterThan(0);
  });

  it('pays the older months and the last one only when planned', () => {
    const older = planPayslip(person('sara'), months[0], false);
    expect(older).toMatchObject({
      salaryMonth: '2026-09-01',
      paymentStatus: PaymentStatus.Paid,
    });
    expect(older.generatedAt.getDate()).toBe(25);
    expect(older.paidAt!.getDate()).toBe(28);
    expect(planPayslip(person('sara'), months[2], true).paymentStatus).toBe(
      PaymentStatus.Paid,
    );
    expect(planPayslip(person('james'), months[2], true)).toMatchObject({
      paymentStatus: PaymentStatus.Unpaid,
      paidAt: null,
    });
  });

  it('is the same on every run and rejects an unknown position', () => {
    expect(planPayslip(person('omar'), months[1], false)).toEqual(
      planPayslip(person('omar'), months[1], false),
    );
    expect(() => basicSalaryOf('Astronaut')).toThrow('Astronaut');
  });
});

describe('demo notifications', () => {
  async function listenerText(
    run: (service: NotificationsService) => Promise<void>,
  ): Promise<{ title: string; message: string }> {
    const create = jest.fn().mockResolvedValue(undefined);
    await run({ create } as unknown as NotificationsService);
    const [[values]] = create.mock.calls as [
      [{ title: string; message: string }],
    ];
    return { title: values.title, message: values.message };
  }

  it.each([
    ['leave', RequestStatus.Approved],
    ['loan', RequestStatus.Rejected],
    ['permission', RequestStatus.Approved],
  ] as const)(
    'writes the same text as RequestDecidedListener (%s %s)',
    async (type, status) => {
      const notice = decisionNotice(type, {
        status,
        by: 'manager',
        decidedAt: new Date(2026, 11, 20),
        read: false,
      });
      const expected = await listenerText((service) =>
        new RequestDecidedListener(service).handle(
          new RequestDecidedEvent(type, 1, 2, status, 3),
        ),
      );
      expect(notice).toMatchObject({ ...expected, isRead: false });
    },
  );

  it('writes the same text as PayslipListener and reads the older months', async () => {
    const payslip = planPayslip(person('sara'), '2026-10-01', false);
    const notices = payslipNotices('sara', payslip, false);
    const issued = await listenerText((service) =>
      new PayslipListener(service).handleIssued(
        new PayslipEvent(1, 2, '2026-10'),
      ),
    );
    const paid = await listenerText((service) =>
      new PayslipListener(service).handlePaid(
        new PayslipEvent(1, 2, '2026-10'),
      ),
    );
    expect(notices).toEqual([
      { ...issued, createdAt: payslip.generatedAt, isRead: true },
      { ...paid, createdAt: payslip.paidAt, isRead: true },
    ]);
    expect(PAYSLIP_ISSUED).toBe('payslip.issued');
  });

  it('leaves the newest notification of the last month unread for some people', () => {
    const unread = DEMO_PEOPLE.filter((p) => p.active).map((p) => {
      const payslip = planPayslip(p, '2026-11-01', true);
      const notices = payslipNotices(p.key, payslip, true);
      // Only the newest one can be unread.
      expect(notices.slice(0, -1).every((n) => n.isRead)).toBe(true);
      return !notices[notices.length - 1].isRead;
    });
    expect(unread).toContain(true);
    expect(unread).toContain(false);

    const unpaid = payslipNotices(
      'x',
      {
        salaryMonth: '2026-11-01',
        paymentStatus: PaymentStatus.Paid,
        generatedAt: new Date(2026, 10, 25),
        paidAt: null,
      },
      false,
    );
    expect(unpaid[1].createdAt).toEqual(new Date(2026, 10, 25));
  });
});
