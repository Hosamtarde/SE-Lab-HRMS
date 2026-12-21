import type {
  NewLeaveRequest,
  NewLoanRequest,
  NewPermissionRequest,
  RequestType,
} from '../api/requests';

// The same rules as the backend DTOs and RequestsService. The server checks
// them again and its messages are shown when it rejects a request.
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/;

export const REASON_MAX_LENGTH = 500;
export const LEAVE_TYPE_MAX_LENGTH = 30;
// The largest value of loan_amount, DECIMAL(10,2).
export const LOAN_AMOUNT_MAX = 99999999.99;

export const EMPTY_FORMS = {
  leave: { leaveType: '', startDate: '', endDate: '', reason: '' },
  loan: { loanAmount: '', reason: '' },
  permission: { permissionDate: '', startTime: '', endTime: '', reason: '' },
};

export type LeaveForm = typeof EMPTY_FORMS.leave;
export type LoanForm = typeof EMPTY_FORMS.loan;
export type PermissionForm = typeof EMPTY_FORMS.permission;
export type FormValues = LeaveForm | LoanForm | PermissionForm;
export type FieldErrors = Partial<Record<string, string>>;

// Today in the browser as YYYY-MM-DD. The server decides with its own clock.
export function localToday(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function isRealDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) {
    return false;
  }
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function reasonError(reason: string): string | undefined {
  if (!reason.trim()) {
    return 'Reason is required.';
  }
  if (reason.trim().length > REASON_MAX_LENGTH) {
    return `Reason must be at most ${REASON_MAX_LENGTH} characters.`;
  }
  return undefined;
}

function dateError(label: string, value: string, today: string): string | undefined {
  if (!value) {
    return `${label} is required.`;
  }
  if (!isRealDate(value)) {
    return `Enter a valid ${label.toLowerCase()}.`;
  }
  return value < today ? `${label} cannot be in the past.` : undefined;
}

function timeError(label: string, value: string): string | undefined {
  if (!value) {
    return `${label} is required.`;
  }
  return TIME_PATTERN.test(value) ? undefined : `Enter a valid ${label.toLowerCase()}.`;
}

export function validateLeave(values: LeaveForm, today: string): FieldErrors {
  const leaveType = values.leaveType.trim();
  const startDate = dateError('Start date', values.startDate, today);
  let endDate: string | undefined;
  if (!values.endDate) {
    endDate = 'End date is required.';
  } else if (!isRealDate(values.endDate)) {
    endDate = 'Enter a valid end date.';
  } else if (!startDate && values.endDate < values.startDate) {
    endDate = 'End date cannot be before the start date.';
  }
  return {
    leaveType: !leaveType
      ? 'Leave type is required.'
      : leaveType.length > LEAVE_TYPE_MAX_LENGTH
        ? `Leave type must be at most ${LEAVE_TYPE_MAX_LENGTH} characters.`
        : undefined,
    startDate,
    endDate,
    reason: reasonError(values.reason),
  };
}

export function validateLoan(values: LoanForm): FieldErrors {
  const amount = values.loanAmount.trim();
  let loanAmount: string | undefined;
  if (!amount) {
    loanAmount = 'Amount is required.';
  } else if (!AMOUNT_PATTERN.test(amount)) {
    loanAmount = 'Enter an amount with at most 2 decimals.';
  } else if (Number(amount) <= 0) {
    loanAmount = 'Amount must be greater than 0.';
  } else if (Number(amount) > LOAN_AMOUNT_MAX) {
    loanAmount = `Amount must not be greater than ${LOAN_AMOUNT_MAX.toLocaleString('en-US')}.`;
  }
  return { loanAmount, reason: reasonError(values.reason) };
}

export function validatePermission(values: PermissionForm, today: string): FieldErrors {
  const startTime = timeError('Start time', values.startTime);
  let endTime = timeError('End time', values.endTime);
  // HH:MM strings compare correctly as text.
  if (!startTime && !endTime && values.startTime.slice(0, 5) >= values.endTime.slice(0, 5)) {
    endTime = 'End time must be later than the start time.';
  }
  return {
    permissionDate: dateError('Date', values.permissionDate, today),
    startTime,
    endTime,
    reason: reasonError(values.reason),
  };
}

export function validate(type: RequestType, values: FormValues, today: string): FieldErrors {
  switch (type) {
    case 'leave':
      return validateLeave(values as LeaveForm, today);
    case 'loan':
      return validateLoan(values as LoanForm);
    case 'permission':
      return validatePermission(values as PermissionForm, today);
  }
}

// The body of POST /api/requests/{type}, with the reason and text trimmed.
export function toRequestBody(
  type: RequestType,
  values: FormValues,
): NewLeaveRequest | NewLoanRequest | NewPermissionRequest {
  switch (type) {
    case 'leave': {
      const leave = values as LeaveForm;
      return { ...leave, leaveType: leave.leaveType.trim(), reason: leave.reason.trim() };
    }
    case 'loan': {
      const loan = values as LoanForm;
      return { loanAmount: Number(loan.loanAmount.trim()), reason: loan.reason.trim() };
    }
    case 'permission': {
      const permission = values as PermissionForm;
      return { ...permission, reason: permission.reason.trim() };
    }
  }
}
