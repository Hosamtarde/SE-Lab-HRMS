import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Not, Repository } from 'typeorm';
import { Role } from '../../common/enums/role.enum';
import { EmployeeProfile } from '../entities/employee-profile.entity';
import { User } from '../entities/user.entity';

const MANAGER_ROLES = [Role.Manager, Role.HRAdmin];

export type NewUser = Omit<User, 'userId' | 'createdAt'>;
export type NewProfile = Pick<
  EmployeeProfile,
  'userId' | 'departmentId' | 'managerId' | 'position' | 'hireDate'
>;
export type ManagerOption = Pick<
  User,
  'userId' | 'firstName' | 'lastName' | 'role'
>;
export type UserChanges = Partial<
  Pick<User, 'firstName' | 'lastName' | 'email' | 'role'>
>;
export type ProfileChanges = Partial<
  Pick<EmployeeProfile, 'position' | 'hireDate'>
>;
export type AssignmentChanges = Pick<
  EmployeeProfile,
  'departmentId' | 'managerId'
>;

// The profile with its user, department and manager, never a password.
const PROFILE_SELECT = {
  profileId: true,
  userId: true,
  departmentId: true,
  managerId: true,
  position: true,
  hireDate: true,
  user: {
    userId: true,
    firstName: true,
    lastName: true,
    email: true,
    role: true,
    status: true,
  },
  department: { departmentId: true, departmentName: true },
  manager: { userId: true, firstName: true, lastName: true },
};
const PROFILE_RELATIONS = { user: true, department: true, manager: true };

@Injectable()
export class EmployeesRepository {
  constructor(
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(EmployeeProfile)
    private readonly profiles: Repository<EmployeeProfile>,
  ) {}

  emailExists(email: string): Promise<boolean> {
    return this.users.existsBy({ email });
  }

  emailUsedByOther(email: string, userId: number): Promise<boolean> {
    return this.users.existsBy({ email, userId: Not(userId) });
  }

  // Every employee, sorted by name.
  findAllProfiles(): Promise<EmployeeProfile[]> {
    return this.profiles.find({
      select: PROFILE_SELECT,
      relations: PROFILE_RELATIONS,
      order: { user: { firstName: 'ASC', lastName: 'ASC', userId: 'ASC' } },
    });
  }

  findProfile(userId: number): Promise<EmployeeProfile | null> {
    return this.profiles.findOne({
      select: PROFILE_SELECT,
      relations: PROFILE_RELATIONS,
      where: { userId },
    });
  }

  // Active users who can lead a team.
  findActiveManagers(): Promise<ManagerOption[]> {
    return this.users.find({
      select: { userId: true, firstName: true, lastName: true, role: true },
      where: { status: true, role: In(MANAGER_ROLES) },
      order: { firstName: 'ASC', lastName: 'ASC', userId: 'ASC' },
    });
  }

  isActiveManager(userId: number): Promise<boolean> {
    return this.users.existsBy({
      userId,
      status: true,
      role: In(MANAGER_ROLES),
    });
  }

  // BR-04: the rows stay, only the status changes. Returns false when the
  // user was already inactive, so two calls at the same time cannot both succeed.
  async deactivateUser(userId: number): Promise<boolean> {
    const result = await this.users.update(
      { userId, status: true },
      { status: false },
    );
    return (result.affected ?? 0) > 0;
  }

  // Writes only department_id and manager_id of the profile row.
  async updateAssignment(
    userId: number,
    { departmentId, managerId }: AssignmentChanges,
  ): Promise<void> {
    await this.profiles.update({ userId }, { departmentId, managerId });
  }

  // The create and update methods take the manager of the caller's transaction.
  createUser(transaction: EntityManager, data: NewUser): Promise<User> {
    return transaction.save(User, data);
  }

  async createProfile(
    transaction: EntityManager,
    data: NewProfile,
  ): Promise<void> {
    await transaction.insert(EmployeeProfile, data);
  }

  async updateUser(
    transaction: EntityManager,
    userId: number,
    changes: UserChanges,
  ): Promise<void> {
    await transaction.update(User, { userId }, changes);
  }

  async updateProfile(
    transaction: EntityManager,
    userId: number,
    changes: ProfileChanges,
  ): Promise<void> {
    await transaction.update(EmployeeProfile, { userId }, changes);
  }
}
