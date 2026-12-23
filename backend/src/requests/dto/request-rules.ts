import { applyDecorators } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import {
  IsDateString,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { Trim } from '../../employees/dto/create-employee.dto';

// Rules shared by the three request DTOs. The rules that compare two fields
// or need today's date are checked in RequestsService. Each rule also
// documents its field, since the API docs cannot read these helpers.

export const REASON_MAX_LENGTH = 500;

// The reason column is TEXT; a request always needs a reason.
export const IsReason = () =>
  applyDecorators(
    ApiProperty({ maxLength: REASON_MAX_LENGTH, example: 'Family trip' }),
    Trim(),
    IsString({ message: 'reason must be a text' }),
    IsNotEmpty({ message: 'reason is required' }),
    MaxLength(REASON_MAX_LENGTH, {
      message: `reason must be at most ${REASON_MAX_LENGTH} characters`,
    }),
  );

// A DATE column. The pattern rejects a time part, strict rejects days like
// 2026-02-30.
export const IsDay = (field: string) =>
  applyDecorators(
    ApiProperty({ format: 'date', example: '2030-03-15' }),
    Matches(/^\d{4}-\d{2}-\d{2}$/, {
      message: `${field} must have the format YYYY-MM-DD`,
    }),
    IsDateString(
      { strict: true },
      { message: `${field} must be a valid date` },
    ),
  );

// A TIME column, sent as HH:MM or HH:MM:SS.
const TIME_OF_DAY = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

export const IsTimeOfDay = (field: string) =>
  applyDecorators(
    ApiProperty({
      description: 'HH:MM or HH:MM:SS',
      pattern: TIME_OF_DAY.source,
      example: '10:00',
    }),
    Matches(TIME_OF_DAY, {
      message: `${field} must be a time in the format HH:MM`,
    }),
  );
