import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsPositive,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Role } from '../../common/enums/role.enum';

// Trimmed first, so a value with only spaces counts as empty.
export const Trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

export class CreateEmployeeDto {
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  firstName: string;

  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  lastName: string;

  @IsEmail()
  @MaxLength(100)
  email: string;

  @IsString()
  @MinLength(8)
  password: string;

  @IsEnum(Role)
  role: Role;

  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  position: string;

  // The pattern rejects a time part, strict rejects days like 2026-02-30.
  @ApiProperty({ format: 'date', example: '2026-01-15' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'hireDate must have the format YYYY-MM-DD',
  })
  @IsDateString({ strict: true }, { message: 'hireDate must be a valid date' })
  hireDate: string;

  @IsInt()
  @IsPositive()
  departmentId: number;

  @IsInt()
  @IsPositive()
  managerId: number;
}
