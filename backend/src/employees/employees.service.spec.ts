import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { DataSource, QueryFailedError } from 'typeorm';
import { Role } from '../common/enums/role.enum';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import { EmployeesService } from './employees.service';
import { EmployeeProfile } from './entities/employee-profile.entity';
import { DepartmentsRepository } from './repositories/departments.repository';
import {
  EmployeesRepository,
  NewProfile,
  NewUser,
  ProfileChanges,
  UserChanges,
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

const ADMIN = { userId: 1, role: Role.HRAdmin };

// A profile as the repository loads it, with its user, department and manager.
function profile(userId: number, role: Role): EmployeeProfile {
  return {
    profileId: userId,
    userId,
    departmentId: 3,
    managerId: 2,
    position: 'Accountant',
    hireDate: '2026-01-15',
    user: {
      userId,
      firstName: 'Sara',
      lastName: 'Ahmad',
      email: 'sara@company.com',
      role,
      status: true,
    },
    department: { departmentId: 3, departmentName: 'Finance' },
    manager: { userId: 2, firstName: 'Team', lastName: 'Manager' },
  } as EmployeeProfile;
}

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
    emailUsedByOther: jest.fn(),
    findAllProfiles: jest.fn(),
    findProfile: jest.fn(),
    updateUser: jest.fn(),
    updateProfile: jest.fn(),
    deactivateUser: jest.fn(),
    updateAssignment: jest.fn(),
  };
  const departments = { findAll: jest.fn(), exists: jest.fn() };
  const dataSource = { transaction: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    saved = { users: [], profiles: [] };

    employees.emailExists.mockResolvedValue(false);
    employees.isActiveManager.mockResolvedValue(true);
    departments.exists.mockResolvedValue(true);
    employees.createUser.mockImplementation((tx: Rows, data: NewUser) => {
      tx.users.push(data);
      return Promise.resolve({ ...data, userId: 12, createdAt: new Date() });
    });
    employees.createProfile.mockImplementation((tx: Rows, data: NewProfile) => {
      tx.profiles.push(data);
      return Promise.resolve();
    });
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
        password: expect.any(String) as string,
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

  describe('findAll and findOne', () => {
    it('lists the employees with department and manager names', async () => {
      employees.findAllProfiles.mockResolvedValue([profile(12, Role.Employee)]);

      await expect(service.findAll()).resolves.toEqual([
        {
          userId: 12,
          firstName: 'Sara',
          lastName: 'Ahmad',
          email: 'sara@company.com',
          role: Role.Employee,
          status: true,
          position: 'Accountant',
          hireDate: '2026-01-15',
          departmentName: 'Finance',
          managerName: 'Team Manager',
        },
      ]);
    });

    it('returns one employee with the department and manager ids', async () => {
      employees.findProfile.mockResolvedValue(profile(12, Role.Employee));

      await expect(service.findOne(12)).resolves.toMatchObject({
        userId: 12,
        departmentId: 3,
        departmentName: 'Finance',
        managerId: 2,
        managerName: 'Team Manager',
      });
      expect(employees.findProfile).toHaveBeenCalledWith(12);
    });

    it('answers 404 for an unknown employee', async () => {
      employees.findProfile.mockResolvedValue(null);

      await expect(service.findOne(999)).rejects.toThrow(
        new NotFoundException('Employee not found'),
      );
    });
  });

  describe('update', () => {
    // Changes written by one fake transaction, kept only when it commits.
    interface Updates {
      users: UserChanges[];
      profiles: ProfileChanges[];
    }
    let updated: Updates;

    beforeEach(() => {
      updated = { users: [], profiles: [] };
      employees.findProfile.mockResolvedValue(profile(12, Role.Employee));
      employees.emailUsedByOther.mockResolvedValue(false);
      employees.updateUser.mockImplementation(
        (tx: Updates, _id: number, changes: UserChanges) => {
          tx.users.push(changes);
          return Promise.resolve();
        },
      );
      employees.updateProfile.mockImplementation(
        (tx: Updates, _id: number, changes: ProfileChanges) => {
          tx.profiles.push(changes);
          return Promise.resolve();
        },
      );
      dataSource.transaction.mockImplementation(
        async (work: (tx: Updates) => Promise<unknown>) => {
          const tx: Updates = { users: [], profiles: [] };
          const result = await work(tx);
          updated = tx;
          return result;
        },
      );
    });

    async function expectUpdateRejected(
      dto: UpdateEmployeeDto,
      type: unknown,
      message: string,
      userId = 12,
    ) {
      const error = await service
        .update(userId, dto, ADMIN)
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(type);
      expect((error as Error).message).toBe(message);
      expect(updated).toEqual({ users: [], profiles: [] });
    }

    it('updates the user and the profile in one transaction', async () => {
      const result = await service.update(
        12,
        {
          firstName: 'Sarah',
          email: 'sarah@company.com',
          role: Role.Manager,
          position: 'Senior Accountant',
          hireDate: '2026-02-01',
        },
        ADMIN,
      );

      expect(dataSource.transaction).toHaveBeenCalledTimes(1);
      expect(employees.updateUser).toHaveBeenCalledWith(
        expect.anything(),
        12,
        expect.anything(),
      );
      expect(updated).toEqual({
        users: [
          {
            firstName: 'Sarah',
            email: 'sarah@company.com',
            role: Role.Manager,
          },
        ],
        profiles: [{ position: 'Senior Accountant', hireDate: '2026-02-01' }],
      });
      expect(employees.emailUsedByOther).toHaveBeenCalledWith(
        'sarah@company.com',
        12,
      );
      // The employee is read again after the update and has no password.
      expect(employees.findProfile).toHaveBeenCalledTimes(2);
      expect(result).not.toHaveProperty('password');
      expect(result.userId).toBe(12);
    });

    it('writes only the profile when only profile fields are sent', async () => {
      await service.update(12, { position: 'Auditor' }, ADMIN);

      expect(employees.updateUser).not.toHaveBeenCalled();
      expect(updated.profiles).toEqual([{ position: 'Auditor' }]);
    });

    it('answers 404 for an unknown employee', async () => {
      employees.findProfile.mockResolvedValue(null);

      await expectUpdateRejected(
        { firstName: 'Sarah' },
        NotFoundException,
        'Employee not found',
      );
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });

    it('answers 409 when the email belongs to another user', async () => {
      employees.emailUsedByOther.mockResolvedValue(true);

      await expectUpdateRejected(
        { email: 'employee@hrms.local' },
        ConflictException,
        'An employee with this email already exists',
      );
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });

    it('answers 409 when another user takes the email at the same time', async () => {
      employees.updateUser.mockRejectedValue(queryError('ER_DUP_ENTRY'));

      await expectUpdateRejected(
        { email: 'new@company.com' },
        ConflictException,
        'An employee with this email already exists',
      );
    });

    it('keeps the own email of the employee', async () => {
      await service.update(
        12,
        { email: 'sara@company.com', lastName: 'Saleh' },
        ADMIN,
      );

      expect(employees.emailUsedByOther).toHaveBeenCalledWith(
        'sara@company.com',
        12,
      );
      expect(updated.users).toEqual([
        { email: 'sara@company.com', lastName: 'Saleh' },
      ]);
    });

    it('answers 400 when the HR Admin changes their own role', async () => {
      employees.findProfile.mockResolvedValue(profile(1, Role.HRAdmin));

      await expectUpdateRejected(
        { role: Role.Employee },
        BadRequestException,
        'You cannot change your own role',
        1,
      );
    });

    it('lets the HR Admin edit their own data and send their own role', async () => {
      employees.findProfile.mockResolvedValue(profile(1, Role.HRAdmin));

      await service.update(1, { role: Role.HRAdmin, position: 'Head' }, ADMIN);

      expect(updated.users).toEqual([{ role: Role.HRAdmin }]);
      expect(updated.profiles).toEqual([{ position: 'Head' }]);
    });

    it.each([
      ['an empty body', {}],
      ['only undefined fields', { firstName: undefined, role: undefined }],
    ])('answers 400 for %s', async (_case, dto) => {
      await expectUpdateRejected(
        dto,
        BadRequestException,
        'Send at least one field to update',
      );
      expect(employees.findProfile).not.toHaveBeenCalled();
    });

    it('does not expose or log query data when the database fails', async () => {
      const log = jest.spyOn(Logger.prototype, 'error').mockImplementation();
      employees.updateProfile.mockRejectedValue(queryError('ER_LOCK_DEADLOCK'));

      await expectUpdateRejected(
        { firstName: 'Sarah', position: 'Auditor' },
        InternalServerErrorException,
        'Internal Server Error',
      );
      expect(log.mock.calls).toEqual([
        ['Updating an employee failed with database error ER_LOCK_DEADLOCK'],
      ]);
    });
  });

  describe('assign', () => {
    const ASSIGNMENT = { departmentId: 4, managerId: 7 };

    // The profile after the update, with the new department and manager.
    function assigned(userId: number, role: Role): EmployeeProfile {
      const result = profile(userId, role);
      result.departmentId = 4;
      result.department = { departmentId: 4, departmentName: 'Sales' };
      result.managerId = 7;
      result.manager = {
        userId: 7,
        firstName: 'Omar',
        lastName: 'Khalil',
      } as EmployeeProfile['manager'];
      return result;
    }

    async function expectAssignRejected(
      userId: number,
      dto: typeof ASSIGNMENT,
      type: unknown,
      message: string,
    ) {
      const error = await service.assign(userId, dto).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(type);
      expect((error as Error).message).toBe(message);
      expect(employees.updateAssignment).not.toHaveBeenCalled();
    }

    beforeEach(() => {
      employees.findProfile
        .mockResolvedValueOnce(profile(12, Role.Employee))
        .mockResolvedValueOnce(assigned(12, Role.Employee));
    });

    it('updates only the department and the manager and returns the employee', async () => {
      const result = await service.assign(12, ASSIGNMENT);

      expect(departments.exists).toHaveBeenCalledWith(4);
      expect(employees.isActiveManager).toHaveBeenCalledWith(7);
      expect(employees.updateAssignment).toHaveBeenCalledTimes(1);
      expect(employees.updateAssignment).toHaveBeenCalledWith(12, ASSIGNMENT);
      expect(employees.updateUser).not.toHaveBeenCalled();
      expect(employees.updateProfile).not.toHaveBeenCalled();
      expect(dataSource.transaction).not.toHaveBeenCalled();
      // Same shape as GET /api/employees/:id, without a password.
      expect(result).toEqual({
        userId: 12,
        firstName: 'Sara',
        lastName: 'Ahmad',
        email: 'sara@company.com',
        role: Role.Employee,
        status: true,
        position: 'Accountant',
        hireDate: '2026-01-15',
        departmentId: 4,
        departmentName: 'Sales',
        managerId: 7,
        managerName: 'Omar Khalil',
      });
    });

    it('answers 404 for an unknown employee', async () => {
      employees.findProfile.mockReset();
      employees.findProfile.mockResolvedValue(null);

      await expectAssignRejected(
        999,
        ASSIGNMENT,
        NotFoundException,
        'Employee not found',
      );
      expect(departments.exists).not.toHaveBeenCalled();
    });

    it('answers 400 for an unknown department', async () => {
      departments.exists.mockResolvedValue(false);

      await expectAssignRejected(
        12,
        ASSIGNMENT,
        BadRequestException,
        'Department not found',
      );
    });

    // isActiveManager is false for an unknown user, an inactive user and a
    // user with the Employee role.
    it.each(['not found', 'inactive', 'an Employee'])(
      'answers 400 when the manager is %s',
      async () => {
        employees.isActiveManager.mockResolvedValue(false);

        await expectAssignRejected(
          12,
          ASSIGNMENT,
          BadRequestException,
          'The selected manager must be an active Manager or HR Admin',
        );
        expect(employees.isActiveManager).toHaveBeenCalledWith(7);
      },
    );

    it.each([Role.Employee, Role.Manager])(
      'answers 400 when a %s is their own manager',
      async (role) => {
        employees.findProfile.mockReset();
        employees.findProfile.mockResolvedValue(profile(12, role));

        await expectAssignRejected(
          12,
          { departmentId: 4, managerId: 12 },
          BadRequestException,
          'An employee cannot be their own manager',
        );
      },
    );

    it('lets an HR Admin be their own manager', async () => {
      employees.findProfile.mockReset();
      employees.findProfile
        .mockResolvedValueOnce(profile(1, Role.HRAdmin))
        .mockResolvedValueOnce(profile(1, Role.HRAdmin));

      await service.assign(1, { departmentId: 4, managerId: 1 });

      expect(employees.isActiveManager).toHaveBeenCalledWith(1);
      expect(employees.updateAssignment).toHaveBeenCalledWith(1, {
        departmentId: 4,
        managerId: 1,
      });
    });

    it('does not expose or log query data when the database fails', async () => {
      const log = jest.spyOn(Logger.prototype, 'error').mockImplementation();
      employees.updateAssignment.mockRejectedValue(
        queryError('ER_LOCK_DEADLOCK'),
      );

      const error = await service
        .assign(12, ASSIGNMENT)
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(InternalServerErrorException);
      expect(log.mock.calls).toEqual([
        ['Updating an employee failed with database error ER_LOCK_DEADLOCK'],
      ]);
    });
  });

  describe('deactivate', () => {
    function inactive(userId: number): EmployeeProfile {
      const result = profile(userId, Role.Employee);
      result.user.status = false;
      return result;
    }

    async function expectDeactivateRejected(
      userId: number,
      type: unknown,
      message: string,
    ) {
      const error = await service
        .deactivate(userId, ADMIN)
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(type);
      expect((error as Error).message).toBe(message);
    }

    it('sets the status to inactive and returns the employee', async () => {
      employees.findProfile
        .mockResolvedValueOnce(profile(12, Role.Employee))
        .mockResolvedValueOnce(inactive(12));
      employees.deactivateUser.mockResolvedValue(true);

      const result = await service.deactivate(12, ADMIN);

      expect(employees.deactivateUser).toHaveBeenCalledWith(12);
      // Same shape as GET /api/employees/:id, without a password.
      expect(result).toEqual({
        userId: 12,
        firstName: 'Sara',
        lastName: 'Ahmad',
        email: 'sara@company.com',
        role: Role.Employee,
        status: false,
        position: 'Accountant',
        hireDate: '2026-01-15',
        departmentId: 3,
        departmentName: 'Finance',
        managerId: 2,
        managerName: 'Team Manager',
      });
    });

    it('answers 404 for an unknown employee', async () => {
      employees.findProfile.mockResolvedValue(null);

      await expectDeactivateRejected(
        999,
        NotFoundException,
        'Employee not found',
      );
      expect(employees.deactivateUser).not.toHaveBeenCalled();
    });

    it('answers 400 when the HR Admin deactivates their own account', async () => {
      employees.findProfile.mockResolvedValue(profile(1, Role.HRAdmin));

      await expectDeactivateRejected(
        1,
        BadRequestException,
        'You cannot deactivate your own account',
      );
      expect(employees.deactivateUser).not.toHaveBeenCalled();
    });

    it('answers 409 when the employee is already inactive', async () => {
      employees.findProfile.mockResolvedValue(inactive(12));

      await expectDeactivateRejected(
        12,
        ConflictException,
        'Employee is already deactivated',
      );
      expect(employees.deactivateUser).not.toHaveBeenCalled();
    });

    it('answers 409 when another request deactivated the employee first', async () => {
      employees.findProfile.mockResolvedValue(profile(12, Role.Employee));
      employees.deactivateUser.mockResolvedValue(false);

      await expectDeactivateRejected(
        12,
        ConflictException,
        'Employee is already deactivated',
      );
    });
  });
});
