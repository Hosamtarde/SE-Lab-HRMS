import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { LoginResponse } from '../src/auth/auth.types';
import { Role } from '../src/common/enums/role.enum';
import { EmployeeResponse } from '../src/employees/employees.service';
import { Department } from '../src/employees/entities/department.entity';
import { Notification } from '../src/notifications/entities/notification.entity';
import { Payroll } from '../src/payroll/entities/payroll.entity';
import { PayrollRunSummary, PayslipItem } from '../src/payroll/payroll.types';
import {
  createAuthTestApp,
  TEST_ADMIN,
  TEST_EMPLOYEE,
  TEST_MANAGER,
} from './utils/auth-test-app';
import { bodyOf, messageOf } from './utils/response-body';

const PASSWORD = 'Secret@123';
const FORBIDDEN = 'Your role does not have permission to perform this action';

interface Session {
  token: string;
  userId: number;
}

describe('Payroll (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let employee: Session;
  let manager: Session;
  let admin: Session;
  let sales: Department;
  let linaId: number;

  async function login(email: string, password: string): Promise<Session> {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password })
      .expect(200);
    const body = bodyOf<LoginResponse>(res);
    return { token: body.token, userId: body.user.userId };
  }

  const call = (
    session: Session | null,
    method: 'get' | 'post' | 'patch',
    path: string,
    body?: object,
  ) => {
    const req = request(app.getHttpServer())[method](`/api/payroll${path}`);
    if (session) {
      req.set('Authorization', `Bearer ${session.token}`);
    }
    return body ? req.send(body) : req;
  };

  async function issue(body: object): Promise<PayslipItem> {
    return bodyOf<PayslipItem>(await call(admin, 'post', '', body).expect(201));
  }

  const notificationsOf = (userId: number) =>
    dataSource.manager.find(Notification, { where: { userId } });

  beforeAll(async () => {
    app = await createAuthTestApp();
    dataSource = app.get(DataSource);
    employee = await login(TEST_EMPLOYEE.email, TEST_EMPLOYEE.password);
    manager = await login(TEST_MANAGER.email, TEST_MANAGER.password);
    admin = await login(TEST_ADMIN.email, TEST_ADMIN.password);
    sales = await dataSource.manager.findOneByOrFail(Department, {
      departmentName: 'Sales',
    });
    const res = await request(app.getHttpServer())
      .post('/api/employees')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        email: 'lina@company.com',
        password: PASSWORD,
        firstName: 'Lina',
        lastName: 'Test',
        role: Role.Employee,
        position: 'Sales Agent',
        hireDate: '2026-01-15',
        departmentId: sales.departmentId,
        managerId: admin.userId,
      })
      .expect(201);
    linaId = bodyOf<EmployeeResponse>(res).userId;
  }, 60000);

  beforeEach(async () => {
    await dataSource.manager.clear(Notification);
    await dataSource.query('DELETE FROM payrolls');
  });

  afterAll(async () => {
    await app?.close();
  });

  describe('access', () => {
    it.each([
      ['get', ''],
      ['post', ''],
      ['get', '/runs'],
      ['get', '/me'],
      ['get', '/1'],
      ['patch', '/1'],
      ['patch', '/1/pay'],
    ] as const)(
      'answers 401 to %s %s without a token',
      async (method, path) => {
        await call(null, method, path).expect(401);
      },
    );

    it.each([
      ['get', ''],
      ['post', ''],
      ['get', '/runs'],
      ['patch', '/1'],
      ['patch', '/1/pay'],
    ] as const)(
      'answers 403 to %s %s for Employee and Manager',
      async (method, path) => {
        for (const session of [employee, manager]) {
          const res = await call(session, method, path, {}).expect(403);
          expect(messageOf(res)).toBe(FORBIDDEN);
        }
      },
    );
  });

  describe('POST /api/payroll', () => {
    it('issues a payslip with the net calculated by the server', async () => {
      const payslip = await issue({
        userId: employee.userId,
        salaryMonth: '2026-11',
        basicSalary: 4500,
        bonuses: 250.1,
        deductions: 120.2,
        netSalary: 1,
      });

      expect(payslip).toMatchObject({
        userId: employee.userId,
        employeeName: 'Team Employee',
        position: 'Software Developer',
        departmentName: 'Information Technology',
        salaryMonth: '2026-11',
        basicSalary: 4500,
        bonuses: 250.1,
        deductions: 120.2,
        netSalary: 4629.9,
        paymentStatus: 'Unpaid',
        paidAt: null,
      });
      const row = await dataSource.query<{ net_salary: string }[]>(
        'SELECT net_salary FROM payrolls WHERE payroll_id = ?',
        [payslip.payrollId],
      );
      expect(row[0].net_salary).toBe('4629.90');
      expect(
        Math.abs(Date.parse(String(payslip.generatedAt)) - Date.now()),
      ).toBeLessThan(60_000);
    });

    it('notifies the employee through the Observer', async () => {
      await issue({
        userId: employee.userId,
        salaryMonth: '2026-11',
        basicSalary: 100,
      });

      expect(await notificationsOf(employee.userId)).toMatchObject([
        {
          title: 'Payslip issued',
          message: 'Your payslip for November 2026 was issued.',
          notificationType: 'payroll',
          isRead: false,
        },
      ]);
    });

    it('stores exact hundredths', async () => {
      const payslip = await issue({
        userId: employee.userId,
        salaryMonth: '2026-11',
        basicSalary: 0.1,
        bonuses: 0.2,
        deductions: 0,
      });

      expect(payslip.netSalary).toBe(0.3);
    });

    it('answers 409 for a second payslip of the same month', async () => {
      const body = {
        userId: employee.userId,
        salaryMonth: '2026-11',
        basicSalary: 100,
      };
      await issue(body);

      const res = await call(admin, 'post', '', body).expect(409);
      expect(messageOf(res)).toBe(
        'The employee already has a payslip for this month',
      );
      expect(await dataSource.manager.count(Payroll)).toBe(1);
      await issue({ ...body, salaryMonth: '2026-12' });
    });

    it('answers 404 for an unknown or deactivated employee', async () => {
      await call(admin, 'post', '', {
        userId: 99999,
        salaryMonth: '2026-11',
        basicSalary: 100,
      }).expect(404);
    });

    it('answers 400 when the net would be negative', async () => {
      const res = await call(admin, 'post', '', {
        userId: employee.userId,
        salaryMonth: '2026-11',
        basicSalary: 100,
        deductions: 100.01,
      }).expect(400);

      expect(messageOf(res)).toBe(
        'The deductions must not be greater than the basic salary plus the bonuses',
      );
    });

    it.each([
      [{ basicSalary: -1 }, 'basicSalary must not be negative'],
      [{ bonuses: 1.555 }, 'bonuses must be a number with at most 2 decimals'],
      [{ salaryMonth: '2026-13' }, 'salaryMonth must have the format YYYY-MM'],
      [{ userId: 'x' }, 'userId must be an integer'],
    ])('answers 400 for %j', async (change, message) => {
      const res = await call(admin, 'post', '', {
        userId: employee.userId,
        salaryMonth: '2026-11',
        basicSalary: 100,
        ...change,
      }).expect(400);

      expect(messageOf(res)).toContain(message);
    });
  });

  describe('lists', () => {
    beforeEach(async () => {
      await issue({
        userId: employee.userId,
        salaryMonth: '2026-10',
        basicSalary: 4000,
        bonuses: 0.1,
      });
      await issue({
        userId: employee.userId,
        salaryMonth: '2026-11',
        basicSalary: 4000,
      });
      await issue({
        userId: linaId,
        salaryMonth: '2026-11',
        basicSalary: 3000.2,
        deductions: 0.3,
      });
      await issue({
        userId: manager.userId,
        salaryMonth: '2026-11',
        basicSalary: 5000,
      });
    });

    it('lists every payslip for the HR Admin, newest month first', async () => {
      const rows = bodyOf<PayslipItem[]>(
        await call(admin, 'get', '').expect(200),
      );

      expect(rows.map((row) => [row.salaryMonth, row.employeeName])).toEqual([
        ['2026-11', 'Lina Test'],
        ['2026-11', 'Team Employee'],
        ['2026-11', 'Team Manager'],
        ['2026-10', 'Team Employee'],
      ]);
    });

    it('filters by month and department', async () => {
      const rows = bodyOf<PayslipItem[]>(
        await call(
          admin,
          'get',
          `?month=2026-11&departmentId=${sales.departmentId}`,
        ).expect(200),
      );

      expect(rows.map((row) => row.userId)).toEqual([linaId]);
    });

    it('answers 400 for invalid filters', async () => {
      await call(admin, 'get', '?month=11-2026').expect(400);
      await call(admin, 'get', '?departmentId=abc').expect(400);
    });

    it('sums each month exactly', async () => {
      const runs = bodyOf<PayrollRunSummary[]>(
        await call(admin, 'get', '/runs').expect(200),
      );

      expect(runs).toEqual([
        {
          salaryMonth: '2026-11',
          employees: 3,
          paid: 0,
          basicSalary: 12000.2,
          bonuses: 0,
          deductions: 0.3,
          netSalary: 11999.9,
        },
        {
          salaryMonth: '2026-10',
          employees: 1,
          paid: 0,
          basicSalary: 4000,
          bonuses: 0.1,
          deductions: 0,
          netSalary: 4000.1,
        },
      ]);
    });

    it('shows only the own payslips on /me, for every role', async () => {
      const mine = async (session: Session) =>
        bodyOf<PayslipItem[]>(await call(session, 'get', '/me').expect(200));

      expect((await mine(employee)).map((row) => row.salaryMonth)).toEqual([
        '2026-11',
        '2026-10',
      ]);
      expect((await mine(manager)).map((row) => row.userId)).toEqual([
        manager.userId,
      ]);
      expect(await mine(admin)).toEqual([]);
    });
  });

  describe('GET /api/payroll/:id', () => {
    let payslip: PayslipItem;

    beforeEach(async () => {
      payslip = await issue({
        userId: employee.userId,
        salaryMonth: '2026-11',
        basicSalary: 4000,
      });
    });

    it('opens the payslip for its owner and the HR Admin', async () => {
      for (const session of [employee, admin]) {
        const res = await call(session, 'get', `/${payslip.payrollId}`).expect(
          200,
        );
        expect(bodyOf<PayslipItem>(res).payrollId).toBe(payslip.payrollId);
      }
    });

    it("answers 404 for another user's payslip, even the manager's team", async () => {
      const res = await call(manager, 'get', `/${payslip.payrollId}`).expect(
        404,
      );

      expect(messageOf(res)).toBe('Payslip not found');
    });

    it('answers 404 for an unknown id and 400 for a non-number', async () => {
      await call(admin, 'get', '/99999').expect(404);
      await call(admin, 'get', '/abc').expect(400);
    });
  });

  describe('PATCH /api/payroll/:id and /pay', () => {
    let payslip: PayslipItem;

    beforeEach(async () => {
      payslip = await issue({
        userId: employee.userId,
        salaryMonth: '2026-11',
        basicSalary: 4000,
        bonuses: 100,
      });
      await dataSource.manager.clear(Notification);
    });

    it('changes the amounts of an unpaid payslip and calculates the net again', async () => {
      const res = await call(admin, 'patch', `/${payslip.payrollId}`, {
        deductions: 99.99,
      }).expect(200);

      expect(bodyOf<PayslipItem>(res)).toMatchObject({
        basicSalary: 4000,
        bonuses: 100,
        deductions: 99.99,
        netSalary: 4000.01,
      });
    });

    it('answers 400 for no amount, a negative amount or a negative net', async () => {
      await call(admin, 'patch', `/${payslip.payrollId}`, {}).expect(400);
      await call(admin, 'patch', `/${payslip.payrollId}`, {
        bonuses: -5,
      }).expect(400);
      await call(admin, 'patch', `/${payslip.payrollId}`, {
        deductions: 4100.01,
      }).expect(400);
    });

    it('pays the payslip once, notifies the employee and locks it', async () => {
      const res = await call(
        admin,
        'patch',
        `/${payslip.payrollId}/pay`,
      ).expect(200);
      const paid = bodyOf<PayslipItem>(res);
      expect(paid.paymentStatus).toBe('Paid');
      expect(typeof paid.paidAt).toBe('string');
      expect(await notificationsOf(employee.userId)).toMatchObject([
        {
          title: 'Payslip paid',
          message: 'Your payslip for November 2026 was paid.',
        },
      ]);

      const again = await call(
        admin,
        'patch',
        `/${payslip.payrollId}/pay`,
      ).expect(409);
      expect(messageOf(again)).toBe('The payslip is already paid');
      const edit = await call(admin, 'patch', `/${payslip.payrollId}`, {
        bonuses: 1,
      }).expect(409);
      expect(messageOf(edit)).toBe('A paid payslip cannot be changed');
      expect(await notificationsOf(employee.userId)).toHaveLength(1);
    });

    it('answers 404 for an unknown payslip', async () => {
      await call(admin, 'patch', '/99999', { bonuses: 1 }).expect(404);
      await call(admin, 'patch', '/99999/pay').expect(404);
    });
  });

  describe('database', () => {
    const readIndex = async () => {
      const rows = await dataSource.query<
        { unique: string; columns: string }[]
      >(
        `SELECT MIN(non_unique) = 0 AS \`unique\`,
                GROUP_CONCAT(column_name ORDER BY seq_in_index) AS columns
           FROM information_schema.statistics
          WHERE table_schema = DATABASE() AND table_name = 'payrolls'
            AND column_name IN ('user_id', 'salary_month')
          GROUP BY index_name
         HAVING COUNT(*) = 2`,
      );
      return rows.map((row) => ({
        unique: Number(row.unique) === 1,
        columns: row.columns,
      }));
    };

    it('has one unique index on the employee and the month (BR-16)', async () => {
      expect(await readIndex()).toEqual([
        { unique: true, columns: 'user_id,salary_month' },
      ]);
    });

    it('matches the entities, with no schema differences', async () => {
      const sql = await dataSource.driver.createSchemaBuilder().log();
      expect(sql.upQueries).toHaveLength(0);
    });

    it('reverts and runs the payroll migration again', async () => {
      await dataSource.undoLastMigration();
      const tables = await dataSource.query<unknown[]>(
        "SHOW TABLES LIKE 'payrolls'",
      );
      expect(tables).toHaveLength(0);

      const applied = await dataSource.runMigrations();
      expect(applied.map((migration) => migration.name)).toEqual([
        'CreatePayrollTable1798065060348',
      ]);
      expect(await readIndex()).toHaveLength(1);
    });
  });
});
