import { ApiProperty, getSchemaPath } from '@nestjs/swagger';
import { RequestStatus } from '../../common/enums/request-status.enum';
import {
  LeaveRequestItem,
  LoanRequestItem,
  PendingLeaveItem,
  PendingLoanItem,
  PendingPermissionItem,
  PermissionRequestItem,
  RequestType,
} from '../requests.types';

// Documentation of the request responses; the service still returns the
// interfaces. "type" tells which of the three shapes an item has.

type PendingLeaveDetails = PendingLeaveItem['details'];
type PendingLoanDetails = PendingLoanItem['details'];
type PendingPermissionDetails = PendingPermissionItem['details'];

abstract class RequestItemBaseDto {
  /** Id in the table of its type, unique only together with type */
  requestId: number;
  reason: string | null;
  requestStatus: RequestStatus;
  createdAt: Date;
}

export class LeaveRequestItemDto
  extends RequestItemBaseDto
  implements LeaveRequestItem
{
  @ApiProperty({ enum: [RequestType.Leave] })
  type: RequestType.Leave;
  @ApiProperty({ example: 'Annual' })
  leaveType: string;
  @ApiProperty({ format: 'date', example: '2026-03-15' })
  startDate: string;
  @ApiProperty({ format: 'date', example: '2026-03-17' })
  endDate: string;
}

export class LoanRequestItemDto
  extends RequestItemBaseDto
  implements LoanRequestItem
{
  @ApiProperty({ enum: [RequestType.Loan] })
  type: RequestType.Loan;
  @ApiProperty({ example: 1500.5 })
  loanAmount: number;
}

export class PermissionRequestItemDto
  extends RequestItemBaseDto
  implements PermissionRequestItem
{
  @ApiProperty({ enum: [RequestType.Permission] })
  type: RequestType.Permission;
  @ApiProperty({ format: 'date', example: '2026-03-10' })
  permissionDate: string;
  @ApiProperty({ example: '10:00:00' })
  startTime: string;
  @ApiProperty({ example: '12:30:00' })
  endTime: string;
}

// The answer of approve and reject: the request with its new status.
export class DecidedLeaveRequestItemDto extends LeaveRequestItemDto {
  /** User id of the reviewer */
  approvedBy: number;
}

export class DecidedLoanRequestItemDto extends LoanRequestItemDto {
  /** User id of the reviewer */
  approvedBy: number;
}

export class DecidedPermissionRequestItemDto extends PermissionRequestItemDto {
  /** User id of the reviewer */
  approvedBy: number;
}

export class PendingLeaveDetailsDto implements PendingLeaveDetails {
  leaveType: string;
  @ApiProperty({ format: 'date', example: '2026-03-15' })
  startDate: string;
  @ApiProperty({ format: 'date', example: '2026-03-17' })
  endDate: string;
  reason: string | null;
}

export class PendingLoanDetailsDto implements PendingLoanDetails {
  loanAmount: number;
  reason: string | null;
}

export class PendingPermissionDetailsDto implements PendingPermissionDetails {
  @ApiProperty({ format: 'date', example: '2026-03-10' })
  permissionDate: string;
  @ApiProperty({ example: '10:00:00' })
  startTime: string;
  @ApiProperty({ example: '12:30:00' })
  endTime: string;
  reason: string | null;
}

abstract class PendingItemBaseDto {
  /** Id in the table of its type, unique only together with type */
  id: number;
  /** User id of the employee who submitted the request */
  employeeId: number;
  employeeName: string;
  createdAt: Date;
}

export class PendingLeaveItemDto
  extends PendingItemBaseDto
  implements PendingLeaveItem
{
  @ApiProperty({ enum: [RequestType.Leave] })
  type: RequestType.Leave;
  details: PendingLeaveDetailsDto;
}

export class PendingLoanItemDto
  extends PendingItemBaseDto
  implements PendingLoanItem
{
  @ApiProperty({ enum: [RequestType.Loan] })
  type: RequestType.Loan;
  details: PendingLoanDetailsDto;
}

export class PendingPermissionItemDto
  extends PendingItemBaseDto
  implements PendingPermissionItem
{
  @ApiProperty({ enum: [RequestType.Permission] })
  type: RequestType.Permission;
  details: PendingPermissionDetailsDto;
}

// One schema of three, chosen by the "type" property.
function oneOfByType(
  leave: new () => object,
  loan: new () => object,
  permission: new () => object,
) {
  return {
    oneOf: [leave, loan, permission].map((model) => ({
      $ref: getSchemaPath(model),
    })),
    discriminator: {
      propertyName: 'type',
      mapping: {
        [RequestType.Leave]: getSchemaPath(leave),
        [RequestType.Loan]: getSchemaPath(loan),
        [RequestType.Permission]: getSchemaPath(permission),
      },
    },
  };
}

export const REQUEST_ITEM_SCHEMA = oneOfByType(
  LeaveRequestItemDto,
  LoanRequestItemDto,
  PermissionRequestItemDto,
);

export const DECIDED_REQUEST_ITEM_SCHEMA = oneOfByType(
  DecidedLeaveRequestItemDto,
  DecidedLoanRequestItemDto,
  DecidedPermissionRequestItemDto,
);

export const PENDING_REQUEST_ITEM_SCHEMA = oneOfByType(
  PendingLeaveItemDto,
  PendingLoanItemDto,
  PendingPermissionItemDto,
);

// Every model above that the schemas refer to, for @ApiExtraModels.
export const REQUEST_RESPONSE_MODELS = [
  LeaveRequestItemDto,
  LoanRequestItemDto,
  PermissionRequestItemDto,
  DecidedLeaveRequestItemDto,
  DecidedLoanRequestItemDto,
  DecidedPermissionRequestItemDto,
  PendingLeaveItemDto,
  PendingLoanItemDto,
  PendingPermissionItemDto,
];
