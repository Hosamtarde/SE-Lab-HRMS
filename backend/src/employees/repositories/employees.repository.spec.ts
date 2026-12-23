import { EntityManager, In, Not, Repository } from 'typeorm';
import { Role } from '../../common/enums/role.enum';
import { Department } from '../entities/department.entity';
import { EmployeeProfile } from '../entities/employee-profile.entity';
import { User } from '../entities/user.entity';
import { DepartmentsRepository } from './departments.repository';
import { EmployeesRepository } from './employees.repository';

describe('EmployeesRepository', () => {
  const users = { existsBy: jest.fn(), find: jest.fn(), update: jest.fn() };
  const profiles = { find: jest.fn(), findOne: jest.fn(), update: jest.fn() };
  const repository = new EmployeesRepository(
    users as unknown as Repository<User>,
    profiles as unknown as Repository<EmployeeProfile>,
  );

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('checks an email against the other users only, so an employee keeps their own', async () => {
    users.existsBy.mockResolvedValue(false);

    await expect(
      repository.emailUsedByOther('sara@company.com', 12),
    ).resolves.toBe(false);
    expect(users.existsBy).toHaveBeenCalledWith({
      email: 'sara@company.com',
      userId: Not(12),
    });
  });

  it('accepts only an active Manager or HR Admin as a manager', async () => {
    users.existsBy.mockResolvedValue(true);

    await repository.isActiveManager(5);

    expect(users.existsBy).toHaveBeenCalledWith({
      userId: 5,
      status: true,
      role: In([Role.Manager, Role.HRAdmin]),
    });
  });

  it('lists the active managers without a password', async () => {
    users.find.mockResolvedValue([]);

    await repository.findActiveManagers();

    const [options] = users.find.mock.calls[0] as [
      { where: unknown; select: unknown },
    ];
    expect(options.where).toEqual({
      status: true,
      role: In([Role.Manager, Role.HRAdmin]),
    });
    expect(options.select).not.toHaveProperty('password');
  });

  it('never selects the password hash of a profile', async () => {
    profiles.findOne.mockResolvedValue(null);

    await expect(repository.findProfile(12)).resolves.toBeNull();

    const [options] = profiles.findOne.mock.calls[0] as [
      { where: unknown; select: { user: unknown } },
    ];
    expect(options.where).toEqual({ userId: 12 });
    expect(options.select.user).not.toHaveProperty('password');
  });

  describe('deactivateUser (BR-04)', () => {
    it('only changes the status of an active user', async () => {
      users.update.mockResolvedValue({ affected: 1 });

      await expect(repository.deactivateUser(12)).resolves.toBe(true);
      expect(users.update).toHaveBeenCalledWith(
        { userId: 12, status: true },
        { status: false },
      );
    });

    it.each([0, undefined])(
      'returns false when the user was already inactive (affected %s)',
      async (affected) => {
        users.update.mockResolvedValue({ affected });

        await expect(repository.deactivateUser(12)).resolves.toBe(false);
      },
    );
  });

  it('writes only the department and the manager of the profile', async () => {
    profiles.update.mockResolvedValue({ affected: 1 });

    await repository.updateAssignment(12, {
      departmentId: 3,
      managerId: 5,
      position: 'Ignored',
    } as never);

    expect(profiles.update).toHaveBeenCalledWith(
      { userId: 12 },
      { departmentId: 3, managerId: 5 },
    );
  });

  it('writes the user and the profile through the transaction of the caller', async () => {
    const transaction = {
      save: jest.fn().mockResolvedValue({ userId: 40 }),
      insert: jest.fn(),
      update: jest.fn(),
    };
    const manager = transaction as unknown as EntityManager;

    await repository.createUser(manager, { email: 'a@b.c' } as never);
    await repository.createProfile(manager, { userId: 40 } as never);
    await repository.updateUser(manager, 40, { firstName: 'Omar' });
    await repository.updateProfile(manager, 40, { position: 'Lead' });

    expect(transaction.save).toHaveBeenCalledWith(User, { email: 'a@b.c' });
    expect(transaction.insert).toHaveBeenCalledWith(EmployeeProfile, {
      userId: 40,
    });
    expect(transaction.update).toHaveBeenCalledWith(
      User,
      { userId: 40 },
      { firstName: 'Omar' },
    );
    expect(transaction.update).toHaveBeenCalledWith(
      EmployeeProfile,
      { userId: 40 },
      { position: 'Lead' },
    );
    expect(users.update).not.toHaveBeenCalled();
    expect(profiles.update).not.toHaveBeenCalled();
  });
});

describe('DepartmentsRepository', () => {
  const departments = { find: jest.fn(), existsBy: jest.fn() };
  const repository = new DepartmentsRepository(
    departments as unknown as Repository<Department>,
  );

  it('lists the departments by name', async () => {
    departments.find.mockResolvedValue([]);

    await repository.findAll();

    expect(departments.find).toHaveBeenCalledWith({
      order: { departmentName: 'ASC' },
    });
  });

  it.each([true, false])('answers %s for exists', async (exists) => {
    departments.existsBy.mockResolvedValue(exists);

    await expect(repository.exists(2)).resolves.toBe(exists);
    expect(departments.existsBy).toHaveBeenCalledWith({ departmentId: 2 });
  });
});
