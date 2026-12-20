import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { DataSource, QueryFailedError } from 'typeorm';
import { Role } from '../common/enums/role.enum';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { EmployeesService } from './employees.service';
import { DepartmentsRepository } from './repositories/departments.repository';
import {
  EmployeesRepository,
  NewProfile,
  NewUser,
} from './repositories/employees.repository';

const DTO: CreateEmployeeDto = {
  firstName: 'Sara',
  lastName: 'Ahmad',
  email: 'sara@company.com',
  password: 'Secret@123',
  role: Role.Employee,
  position: 'Accountant',
  hireDate: '2026-01-15',
  departmentId: 3,
  managerId: 2,
};

// Rows written by one fake transaction, kept only when it commits.
interface Rows {
  users: NewUser[];
  profiles: NewProfile[];
}

function queryError(code: string): QueryFailedError {
  return new QueryFailedError(
    'INSERT',
    ['secret-hash'],
    Object.assign(new Error(code), { code }),
  );
}

describe('EmployeesService', () => {
  let saved: Rows;
  let service: EmployeesService;

  const employees = {
    emailExists: jest.fn(),
    findActiveManagers: jest.fn(),
    isActiveManager: jest.fn(),
    createUser: jest.fn(),
    createProfile: jest.fn(),
  };
  const departments = { findAll: jest.fn(), exists: jest.fn() };
  const dataSource = { transaction: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    saved = { users: [], profiles: [] };

    employees.emailExists.mockResolvedValue(false);
    employees.isActiveManager.mockResolvedValue(true);
    departments.exists.mockResolvedValue(true);
    employees.createUser.mockImplementation(async (tx: Rows, data: NewUser) => {
      tx.users.push(data);
      return { ...data, userId: 12, createdAt: new Date() };
    });
    employees.createProfile.mockImplementation(
      async (tx: Rows, data: NewProfile) => {
        tx.profiles.push(data);
      },
    );
    dataSource.transaction.mockImplementation(
      async (work: (tx: Rows) => Promise<unknown>) => {
        const tx: Rows = { users: [], profiles: [] };
        const result = await work(tx);
        saved = tx;
        return result;
      },
    );

    const moduleRef = await Test.createTestingModule({
      providers: [
        EmployeesService,
        { provide: DataSource, useValue: dataSource },
        { provide: EmployeesRepository, useValue: employees },
        { provide: DepartmentsRepository, useValue: departments },
      ],
    }).compile();
    service = moduleRef.get(EmployeesService);
  });

  async function expectRejected(type: unknown, message: string) {
    const error = await service.create(DTO).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(type);
    expect((error as Error).message).toBe(message);
    expect(saved).toEqual({ users: [], profiles: [] });
  }

  it('creates the user and the profile with department and manager', async () => {
    const result = await service.create(DTO);

    expect(departments.exists).toHaveBeenCalledWith(3);
    expect(employees.isActiveManager).toHaveBeenCalledWith(2);
    expect(saved.users).toEqual([
      {
        firstName: 'Sara',
        lastName: 'Ahmad',
        email: 'sara@company.com',
        password: expect.any(String),
        role: Role.Employee,
        status: true,
      },
    ]);
    expect(saved.profiles).toEqual([
      {
        userId: 12,
        position: 'Accountant',
        hireDate: '2026-01-15',
        departmentId: 3,
        managerId: 2,
      },
    ]);
    // Exact match, so neither the password nor its hash is returned.
    expect(result).toEqual({
      userId: 12,
      firstName: 'Sara',
      lastName: 'Ahmad',
      email: 'sara@company.com',
      role: Role.Employee,
      status: true,
      position: 'Accountant',
      hireDate: '2026-01-15',
      departmentId: 3,
      managerId: 2,
    });
  });

  it('stores a bcrypt hash with 10 rounds, not the plain password', async () => {
    await service.create(DTO);

    const stored = saved.users[0].password;
    expect(stored).not.toBe(DTO.password);
    expect(bcrypt.getRounds(stored)).toBe(10);
    expect(await bcrypt.compare(DTO.password, stored)).toBe(true);
  });

  it('rejects a duplicate email with 409', async () => {
    employees.emailExists.mockResolvedValue(true);

    await expectRejected(
      ConflictException,
      'An employee with this email already exists',
    );
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('answers 409 when the same email is inserted at the same time', async () => {
    employees.createUser.mockRejectedValue(queryError('ER_DUP_ENTRY'));

    await expectRejected(
      ConflictException,
      'An employee with this email already exists',
    );
  });

  it('rejects an unknown department with 400', async () => {
    departments.exists.mockResolvedValue(false);

    await expectRejected(
      BadRequestException,
      'The selected department does not exist',
    );
  });

  it('rejects an invalid manager with 400', async () => {
    employees.isActiveManager.mockResolvedValue(false);

    await expectRejected(
      BadRequestException,
      'The selected manager must be an active Manager or HR Admin',
    );
  });

  it('leaves no user when creating the profile fails', async () => {
    employees.createProfile.mockRejectedValue(new Error('profile failed'));

    await expectRejected(Error, 'profile failed');
    expect(employees.createUser).toHaveBeenCalledTimes(1);
  });

  it('does not expose or log the hash when the database fails', async () => {
    const log = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    employees.createProfile.mockRejectedValue(queryError('ER_LOCK_DEADLOCK'));

    await expectRejected(InternalServerErrorException, 'Internal Server Error');
    expect(log.mock.calls).toEqual([
      ['Creating an employee failed with database error ER_LOCK_DEADLOCK'],
    ]);
  });

  it('returns the departments and managers from the repositories', async () => {
    const departmentList = [{ departmentId: 3, departmentName: 'Finance' }];
    const managerList = [
      { userId: 2, firstName: 'Team', lastName: 'Manager', role: Role.Manager },
    ];
    departments.findAll.mockResolvedValue(departmentList);
    employees.findActiveManagers.mockResolvedValue(managerList);

    await expect(service.findDepartments()).resolves.toEqual(departmentList);
    await expect(service.findManagers()).resolves.toEqual(managerList);
  });
});
