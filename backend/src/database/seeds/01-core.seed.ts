import * as bcrypt from 'bcrypt';
import { DataSource, EntityManager } from 'typeorm';
import { Role } from '../../common/enums/role.enum';
import { Department } from '../../employees/entities/department.entity';
import { EmployeeProfile } from '../../employees/entities/employee-profile.entity';
import { User } from '../../employees/entities/user.entity';

const BCRYPT_ROUNDS = 10;

const DEPARTMENT_NAMES = [
  'Human Resources',
  'Information Technology',
  'Finance',
  'Sales',
];

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable ${name} (see .env.example)`);
  }
  return value;
}

async function seedDepartment(
  manager: EntityManager,
  departmentName: string,
): Promise<void> {
  const exists = await manager.existsBy(Department, { departmentName });
  if (!exists) {
    await manager.insert(Department, { departmentName });
  }
}

async function seedUser(
  manager: EntityManager,
  envPrefix: string,
  data: Pick<User, 'firstName' | 'lastName' | 'role'>,
): Promise<User> {
  const email = requireEnv(`${envPrefix}_EMAIL`);
  const plainPassword = requireEnv(`${envPrefix}_PASSWORD`);

  const existing = await manager.findOneBy(User, { email });
  if (existing) {
    return existing;
  }
  const password = await bcrypt.hash(plainPassword, BCRYPT_ROUNDS);
  return manager.save(User, { ...data, email, password });
}

async function seedProfile(
  manager: EntityManager,
  user: User,
  managerUser: User,
  departmentName: string,
  data: Pick<EmployeeProfile, 'position' | 'hireDate'>,
): Promise<void> {
  const exists = await manager.existsBy(EmployeeProfile, {
    userId: user.userId,
  });
  if (exists) {
    return;
  }
  const department = await manager.findOneByOrFail(Department, {
    departmentName,
  });
  await manager.insert(EmployeeProfile, {
    ...data,
    userId: user.userId,
    departmentId: department.departmentId,
    managerId: managerUser.userId,
  });
}

// Idempotent: existing rows are kept as they are, only missing rows are added.
export default async function seedCore(dataSource: DataSource): Promise<void> {
  await dataSource.transaction(async (manager) => {
    for (const name of DEPARTMENT_NAMES) {
      await seedDepartment(manager, name);
    }

    const admin = await seedUser(manager, 'SEED_ADMIN', {
      firstName: 'System',
      lastName: 'Admin',
      role: Role.HRAdmin,
    });
    const teamManager = await seedUser(manager, 'SEED_MANAGER', {
      firstName: 'Team',
      lastName: 'Manager',
      role: Role.Manager,
    });
    const employee = await seedUser(manager, 'SEED_EMPLOYEE', {
      firstName: 'Team',
      lastName: 'Employee',
      role: Role.Employee,
    });

    // The HR Admin is the top of the hierarchy, so they are their own manager.
    await seedProfile(manager, admin, admin, 'Human Resources', {
      position: 'HR Administrator',
      hireDate: '2024-01-01',
    });
    await seedProfile(manager, teamManager, admin, 'Information Technology', {
      position: 'IT Manager',
      hireDate: '2024-02-01',
    });
    await seedProfile(
      manager,
      employee,
      teamManager,
      'Information Technology',
      { position: 'Software Developer', hireDate: '2024-03-01' },
    );
  });
}
