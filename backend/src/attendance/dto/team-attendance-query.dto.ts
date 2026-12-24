import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsOptional,
  IsPositive,
  Matches,
} from 'class-validator';

export class TeamAttendanceQueryDto {
  @ApiPropertyOptional({
    format: 'date',
    description: 'The day to show; today (server clock) when left out',
    example: '2026-03-10',
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'date must have the format YYYY-MM-DD',
  })
  @IsDateString({ strict: true }, { message: 'date must be a valid date' })
  date?: string;

  @ApiPropertyOptional({ description: 'Only this employee', example: 3 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'userId must be an integer' })
  @IsPositive({ message: 'userId must be a positive integer' })
  userId?: number;
}
