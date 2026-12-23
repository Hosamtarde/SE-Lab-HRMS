import { ApiProperty } from '@nestjs/swagger';
import { Role } from '../../common/enums/role.enum';
import {
  EmployeeDetails,
  EmployeeListItem,
  EmployeeResponse,
} from '../employees.service';
import { ManagerOption } from '../repositories/employees.repository';

// Documentation of the employee responses; the service still returns the
// interfaces, and "implements" keeps these classes in line with them.

export class EmployeeResponseDto implements EmployeeResponse {
  userId: number;
  firstName: string;
  lastName: string;
  email: string;
  role: Role;
  /** true: active, false: deactivated */
  status: boolean;
  position: string;
  @ApiProperty({ format: 'date', example: '2026-01-15' })
  hireDate: string;
  departmentId: number;
  /** User id of the manager */
  managerId: number;
}

export class EmployeeListItemDto implements EmployeeListItem {
  userId: number;
  firstName: string;
  lastName: string;
  email: string;
  role: Role;
  /** true: active, false: deactivated */
  status: boolean;
  position: string | null;
  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    example: '2026-01-15',
  })
  hireDate: string | null;
  departmentName: string;
  /** First and last name of the manager */
  managerName: string;
}

export class EmployeeDetailsDto
  extends EmployeeListItemDto
  implements EmployeeDetails
{
  departmentId: number;
  /** User id of the manager */
  managerId: number;
}

export class ManagerOptionDto implements ManagerOption {
  userId: number;
  firstName: string;
  lastName: string;
  @ApiProperty({ enum: [Role.Manager, Role.HRAdmin] })
  role: Role;
}
