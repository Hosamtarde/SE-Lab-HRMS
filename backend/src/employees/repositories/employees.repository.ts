import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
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

@Injectable()
export class EmployeesRepository {
  constructor(
    @InjectRepository(User)
    private readonly users: Repository<User>,
  ) {}

  emailExists(email: string): Promise<boolean> {
    return this.users.existsBy({ email });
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

  // The two create methods take the manager of the caller's transaction.
  createUser(transaction: EntityManager, data: NewUser): Promise<User> {
    return transaction.save(User, data);
  }

  async createProfile(
    transaction: EntityManager,
    data: NewProfile,
  ): Promise<void> {
    await transaction.insert(EmployeeProfile, data);
  }
}
