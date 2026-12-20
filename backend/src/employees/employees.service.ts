import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { DataSource, QueryFailedError } from 'typeorm';
import { Role } from '../common/enums/role.enum';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { Department } from './entities/department.entity';
import { DepartmentsRepository } from './repositories/departments.repository';
import {
  EmployeesRepository,
  ManagerOption,
} from './repositories/employees.repository';

const BCRYPT_ROUNDS = 10;
const DUPLICATE_EMAIL = 'An employee with this email already exists';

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

  async create(dto: CreateEmployeeDto): Promise<EmployeeResponse> {
    const { password, position, hireDate, departmentId, managerId, ...person } =
      dto;

    if (!(await this.departments.exists(departmentId))) {
      throw new BadRequestException('The selected department does not exist');
    }
    if (!(await this.employees.isActiveManager(managerId))) {
      throw new BadRequestException(
        'The selected manager must be an active Manager or HR Admin',
      );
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
      throw this.toSafeError(error);
    }
  }

  // A QueryFailedError holds the query parameters, including the password hash,
  // so it must not reach the default exception logger.
  private toSafeError(error: unknown): unknown {
    if (!(error instanceof QueryFailedError)) {
      return error;
    }
    const { code } = error.driverError as { code?: string };
    // Another request used the same email after the check above.
    if (code === 'ER_DUP_ENTRY') {
      return new ConflictException(DUPLICATE_EMAIL);
    }
    this.logger.error(`Creating an employee failed with database error ${code}`);
    return new InternalServerErrorException();
  }
}
