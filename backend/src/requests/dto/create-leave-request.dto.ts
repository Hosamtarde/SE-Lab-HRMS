import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { Trim } from '../../employees/dto/create-employee.dto';
import { IsDay, IsReason } from './request-rules';

// The user comes from the token and the status is always Pending (BR-10), so
// they are not fields here. Unknown fields are stripped.
export class CreateLeaveRequestDto {
  // leave_type is VARCHAR(30).
  @ApiProperty({ maxLength: 30, example: 'Annual' })
  @Trim()
  @IsString({ message: 'leaveType must be a text' })
  @IsNotEmpty({ message: 'leaveType is required' })
  @MaxLength(30, { message: 'leaveType must be at most 30 characters' })
  leaveType: string;

  @IsDay('startDate')
  startDate: string;

  @ApiProperty({ example: '2030-03-17' })
  @IsDay('endDate')
  endDate: string;

  @IsReason()
  reason: string;
}
