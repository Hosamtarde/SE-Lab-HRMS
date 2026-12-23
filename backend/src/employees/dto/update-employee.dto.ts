import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { Role } from '../../common/enums/role.enum';
import { Trim } from './create-employee.dto';

// A field that is left out is not changed. Unlike IsOptional, null is still
// validated, so it cannot clear a required column.
const Optional = () =>
  ValidateIf((_object: object, value: unknown) => value !== undefined);

// The same rules as CreateEmployeeDto. Department, manager, status and
// password are not part of this update; unknown fields are stripped.
export class UpdateEmployeeDto {
  @Optional()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  firstName?: string;

  @Optional()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  lastName?: string;

  @Optional()
  @IsEmail()
  @MaxLength(100)
  email?: string;

  @Optional()
  @IsEnum(Role)
  role?: Role;

  @Optional()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  position?: string;

  @ApiPropertyOptional({ format: 'date', example: '2026-01-15' })
  @Optional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'hireDate must have the format YYYY-MM-DD',
  })
  @IsDateString({ strict: true }, { message: 'hireDate must be a valid date' })
  hireDate?: string;
}
