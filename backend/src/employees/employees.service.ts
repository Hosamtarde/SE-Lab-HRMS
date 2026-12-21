import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { DataSource, QueryFailedError } from 'typeorm';
import { AuthenticatedUser } from '../auth/auth.types';
import { Role } from '../common/enums/role.enum';
import { AssignEmployeeDto } from './dto/assign-employee.dto';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import { Department } from './entities/department.entity';
import { EmployeeProfile } from './entities/employee-profile.entity';
import { DepartmentsRepository } from './repositories/departments.repository';
import {
  EmployeesRepository,
  ManagerOption,
  ProfileChanges,
  UserChanges,
} from './repositories/employees.repository';

const BCRYPT_ROUNDS = 10;
const DUPLICATE_EMAIL = 'An employee with this email already exists';
const NOT_FOUND = 'Employee not found';
const NO_CHANGES = 'Send at least one field to update';
const OWN_ROLE = 'You cannot change your own role';
const OWN_ACCOUNT = 'You cannot deactivate your own account';
const ALREADY_INACTIVE = 'Employee is already deactivated';
const DEPARTMENT_NOT_FOUND = 'Department not found';
const INVALID_MANAGER =
  'The selected manager must be an active Manager or HR Admin';
const OWN_MANAGER = 'An employee cannot be their own manager';

export interface EmployeeResponse {
  userId: number;
  firstName: string;
  lastName: string;
  email: string;
  role: Role;
  status: boolean;
  position: string;
  hireDate: string;
  departmentId: number;
  managerId: number;
}

export interface EmployeeListItem {
  userId: number;
  firstName: string;
  lastName: string;
  email: string;
  role: Role;
  status: boolean;
  position: string | null;
  hireDate: string | null;
  departmentName: string;
  managerName: string;
}

export interface EmployeeDetails extends EmployeeListItem {
  departmentId: number;
  managerId: number;
}

function toListItem({
  user,
  department,
  manager,
  position,
  hireDate,
}: EmployeeProfile): EmployeeListItem {
  return {
    userId: user.userId,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    role: user.role,
    status: user.status,
    position,
    hireDate,
    departmentName: department.departmentName,
    managerName: `${manager.firstName} ${manager.lastName}`,
  };
}

function toDetails(profile: EmployeeProfile): EmployeeDetails {
  return {
    ...toListItem(profile),
    departmentId: profile.departmentId,
    managerId: profile.managerId,
  };
}

@Injectable()
export class EmployeesService {
  private readonly logger = new Logger(EmployeesService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly employees: EmployeesRepository,
    private readonly departments: DepartmentsRepository,
  ) {}

  findDepartments(): Promise<Department[]> {
    return this.departments.findAll();
  }

  findManagers(): Promise<ManagerOption[]> {
    return this.employees.findActiveManagers();
  }

  async findAll(): Promise<EmployeeListItem[]> {
    const profiles = await this.employees.findAllProfiles();
    return profiles.map(toListItem);
  }

  async findOne(userId: number): Promise<EmployeeDetails> {
    const profile = await this.employees.findProfile(userId);
    if (!profile) {
      throw new NotFoundException(NOT_FOUND);
    }
    return toDetails(profile);
  }

  // BR-03: the HR Admin updates the users row and the profile row together.
  async update(
    userId: number,
    dto: UpdateEmployeeDto,
    currentUser: AuthenticatedUser,
  ): Promise<EmployeeDetails> {
    const { firstName, lastName, email, role, position, hireDate } = dto;
    const userChanges = definedOnly<UserChanges>({
      firstName,
      lastName,
      email,
      role,
    });
    const profileChanges = definedOnly<ProfileChanges>({ position, hireDate });
    const hasUserChanges = Object.keys(userChanges).length > 0;
    const hasProfileChanges = Object.keys(profileChanges).length > 0;
    if (!hasUserChanges && !hasProfileChanges) {
      throw new BadRequestException(NO_CHANGES);
    }

    const current = await this.findOne(userId);
    // Keeps at least one HR Admin: nobody can lower their own role.
    if (
      userId === currentUser.userId &&
      role !== undefined &&
      role !== current.role
    ) {
      throw new BadRequestException(OWN_ROLE);
    }
    if (
      email !== undefined &&
      (await this.employees.emailUsedByOther(email, userId))
    ) {
      throw new ConflictException(DUPLICATE_EMAIL);
    }

    try {
      // One transaction: both rows change, or neither.
      await this.dataSource.transaction(async (transaction) => {
        if (hasUserChanges) {
          await this.employees.updateUser(transaction, userId, userChanges);
        }
        if (hasProfileChanges) {
          await this.employees.updateProfile(
            transaction,
            userId,
            profileChanges,
          );
        }
      });
    } catch (error) {
      throw this.toSafeError(error, 'Updating');
    }
    return this.findOne(userId);
  }

  // BR-04: an employee is never deleted, only deactivated.
  async deactivate(
    userId: number,
    currentUser: AuthenticatedUser,
  ): Promise<EmployeeDetails> {
    const current = await this.findOne(userId);
    // Keeps at least one active HR Admin: nobody can deactivate themselves.
    if (userId === currentUser.userId) {
      throw new BadRequestException(OWN_ACCOUNT);
    }
    if (!current.status || !(await this.employees.deactivateUser(userId))) {
      throw new ConflictException(ALREADY_INACTIVE);
    }
    return this.findOne(userId);
  }

  // BR-03 and BR-05: the HR Admin links an employee to a department and a
  // manager. Only the profile row changes.
  async assign(
    userId: number,
    { departmentId, managerId }: AssignEmployeeDto,
  ): Promise<EmployeeDetails> {
    const current = await this.findOne(userId);
    if (!(await this.departments.exists(departmentId))) {
      throw new BadRequestException(DEPARTMENT_NOT_FOUND);
    }
    // The HR Admin is the top of the hierarchy, so they are their own manager.
    if (managerId === userId && current.role !== Role.HRAdmin) {
      throw new BadRequestException(OWN_MANAGER);
    }
    if (!(await this.employees.isActiveManager(managerId))) {
      throw new BadRequestException(INVALID_MANAGER);
    }

    try {
      await this.employees.updateAssignment(userId, {
        departmentId,
        managerId,
      });
    } catch (error) {
      throw this.toSafeError(error, 'Updating');
    }
    return this.findOne(userId);
  }

  async create(dto: CreateEmployeeDto): Promise<EmployeeResponse> {
    const { password, position, hireDate, departmentId, managerId, ...person } =
      dto;

    if (!(await this.departments.exists(departmentId))) {
      throw new BadRequestException('The selected department does not exist');
    }
    if (!(await this.employees.isActiveManager(managerId))) {
      throw new BadRequestException(INVALID_MANAGER);
    }
    if (await this.employees.emailExists(person.email)) {
      throw new ConflictException(DUPLICATE_EMAIL);
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const profile = { position, hireDate, departmentId, managerId };
    try {
      // One transaction: the user and the profile both exist, or neither.
      const user = await this.dataSource.transaction(async (transaction) => {
        const created = await this.employees.createUser(transaction, {
          ...person,
          password: passwordHash,
          status: true,
        });
        await this.employees.createProfile(transaction, {
          ...profile,
          userId: created.userId,
        });
        return created;
      });

      return {
        userId: user.userId,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        role: user.role,
        status: user.status,
        ...profile,
      };
    } catch (error) {
      throw this.toSafeError(error, 'Creating');
    }
  }

  // A QueryFailedError holds the query parameters, including the password hash,
  // so it must not reach the default exception logger.
  private toSafeError(
    error: unknown,
    action: 'Creating' | 'Updating',
  ): unknown {
    if (!(error instanceof QueryFailedError)) {
      return error;
    }
    const { code } = error.driverError as { code?: string };
    // Another request used the same email after the check above.
    if (code === 'ER_DUP_ENTRY') {
      return new ConflictException(DUPLICATE_EMAIL);
    }
    this.logger.error(
      `${action} an employee failed with database error ${code}`,
    );
    return new InternalServerErrorException();
  }
}

// Drops the fields that were not sent, so only those are written.
function definedOnly<T extends object>(values: T): T {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined),
  ) as T;
}
