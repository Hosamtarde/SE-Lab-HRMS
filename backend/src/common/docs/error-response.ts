import { ApiProperty, ApiResponse } from '@nestjs/swagger';

// The body Nest returns for every 4xx error.
export class ErrorResponse {
  @ApiProperty({ example: 400 })
  statusCode: number;

  @ApiProperty({
    description: 'One text, or the failed validation rules',
    oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
    example: ['email must be an email'],
  })
  message: string | string[];

  @ApiProperty({ required: false, example: 'Bad Request' })
  error?: string;
}

export type ErrorStatus = 400 | 401 | 403 | 404 | 409;

// @ApiResponse for an error status, with the shared error body.
export const ApiErrorResponse = (status: ErrorStatus, description: string) =>
  ApiResponse({ status, description, type: ErrorResponse });

// Descriptions shared by many routes.
export const NO_LOGIN =
  'No token, an invalid or expired token, or the account is no longer active';
export const ROLE_NOT_ALLOWED = 'The role of the user is not allowed';
export const INVALID_ID = 'The id is not an integer';
