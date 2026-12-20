import * as bcrypt from 'bcrypt';
import { DataSource } from 'typeorm';
import { Role } from '../src/common/enums/role.enum';
import AppDataSource from '../src/database/data-source';
import seedCore from '../src/database/seeds/01-core.seed';
import { Department } from '../src/employees/entities/department.entity';
import { EmployeeProfile } from '../src/employees/entities/employee-profile.entity';
import { User } from '../src/employees/entities/user.entity';

const SEED_USERS = [
  {
    prefix: 'SEED_ADMIN',
    email: 'admin@hrms.local',
    password: 'Admin-test-1',
    role: Role.HRAdmin,
    department: 'Human Resources',
    managerEmail: 'admin@hrms.local',
  },
  {
    prefix: 'SEED_MANAGER',
    email: 'manager@hrms.local',
    password: 'Manager-test-1',
    role: Role.Manager,
    department: 'Information Technology',
    managerEmail: 'admin@hrms.local',
  },
  {
    prefix: 'SEED_EMPLOYEE',
    email: 'employee@hrms.local',
    password: 'Employee-test-1',
    role: Role.Employee,
    department: 'Information Technology',
    managerEmail: 'manager@hrms.local',
  },
];

describe('Core schema and seed (e2e)', () => {
  let dataSource: DataSource;

  beforeAll(async () => {
    for (const user of SEED_USERS) {
      process.env[`${user.prefix}_EMAIL`] = user.email;
      process.env[`${user.prefix}_PASSWORD`] = user.password;
    }

    // This suite empties the database, so refuse anything but a test database.
    const database = String(AppDataSource.options.database);
    if (!database.endsWith('_test')) {
      throw new Error(`Refusing to reset non-test database "${database}"`);
    }

    dataSource = await AppDataSource.initialize();
    await dataSource.dropDatabase();
    await dataSource.runMigrations();
    await seedCore(dataSource);
  }, 60000);

  afterAll(async () => {
    if (dataSource?.isInitialized) {
      await dataSource.destroy();
    }
  });

  it('creates the three core tables', async () => {
    const rows: { name: string }[] = await dataSource.query(
      'SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()',
    );
    expect(rows.map((row) => row.name)).toEqual(
      expect.arrayContaining(['users', 'departments', 'employee_profiles']),
    );
  });

  it('seeds the four departments', async () => {
    const departments = await dataSource.manager.find(Department);
    expect(departments.map((d) => d.departmentName).sort()).toEqual([
      'Finance',
      'Human Resources',
      'Information Technology',
      'Sales',
    ]);
  });

  it.each(SEED_USERS)(
    'seeds $email as an active $role with a hashed password',
    async ({ email, password, role }) => {
      const user = await dataSource.manager.findOneByOrFail(User, { email });
      expect(user.role).toBe(role);
      expect(user.status).toBe(true);
      expect(user.createdAt).toBeInstanceOf(Date);
      expect(user.password).not.toBe(password);
      expect(bcrypt.getRounds(user.password)).toBe(10);
      expect(await bcrypt.compare(password, user.password)).toBe(true);
    },
  );

  it.each(SEED_USERS)(
    'seeds the profile of $email with its department and manager',
    async ({ email, department, managerEmail }) => {
      const profile = await dataSource.manager.findOneOrFail(EmployeeProfile, {
        where: { user: { email } },
        relations: { department: true, manager: true },
      });
      expect(profile.department.departmentName).toBe(department);
      expect(profile.manager.email).toBe(managerEmail);
      expect(profile.position).toBeTruthy();
      expect(profile.hireDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    },
  );

  it('rejects a second user with the same email', async () => {
    await expect(
      dataSource.manager.insert(User, {
        firstName: 'Duplicate',
        lastName: 'User',
        email: SEED_USERS[0].email,
        password: 'not-a-real-hash',
        role: Role.Employee,
      }),
    ).rejects.toMatchObject({ code: 'ER_DUP_ENTRY' });
  });

  it('rejects a second profile for the same user', async () => {
    const [existing] = await dataSource.manager.find(EmployeeProfile, {
      take: 1,
    });
    await expect(
      dataSource.manager.insert(EmployeeProfile, {
        userId: existing.userId,
        departmentId: existing.departmentId,
        managerId: existing.managerId,
      }),
    ).rejects.toMatchObject({ code: 'ER_DUP_ENTRY' });
  });

  it('creates no duplicates when the seed runs twice', async () => {
    await seedCore(dataSource);
    expect(await dataSource.manager.count(Department)).toBe(4);
    expect(await dataSource.manager.count(User)).toBe(3);
    expect(await dataSource.manager.count(EmployeeProfile)).toBe(3);
  });
});
