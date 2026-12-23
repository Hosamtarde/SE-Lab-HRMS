import { ApiProperty } from '@nestjs/swagger';
import { IsDay, IsReason, IsTimeOfDay } from './request-rules';

// The user comes from the token and the status is always Pending (BR-10), so
// they are not fields here. Unknown fields are stripped.
export class CreatePermissionRequestDto {
  @IsDay('permissionDate')
  permissionDate: string;

  @IsTimeOfDay('startTime')
  startTime: string;

  @ApiProperty({ example: '12:30' })
  @IsTimeOfDay('endTime')
  endTime: string;

  @IsReason()
  reason: string;
}
