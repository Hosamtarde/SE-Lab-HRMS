import { IsInt, IsPositive } from 'class-validator';

// BR-05: an employee always has a department and a manager, so both are
// required. Unknown fields are stripped.
export class AssignEmployeeDto {
  @IsInt()
  @IsPositive()
  departmentId: number;

  @IsInt()
  @IsPositive()
  managerId: number;
}
