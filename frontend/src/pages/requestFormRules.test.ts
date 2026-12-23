import { describe, expect, it } from 'vitest';
import {
  localToday,
  toRequestBody,
  validate,
  validateLeave,
  validateLoan,
  validatePermission,
} from './requestFormRules';

const TODAY = '2026-03-10';
const LEAVE = { leaveType: 'Annual', startDate: '2026-03-15', endDate: '2026-03-17', reason: 'Trip' };
const PERMISSION = { permissionDate: TODAY, startTime: '10:00', endTime: '12:30', reason: 'Doctor' };

// Only the fields that have an error.
const errorsOf = (errors: Record<string, string | undefined>) =>
  Object.fromEntries(Object.entries(errors).filter(([, message]) => message));

describe('localToday', () => {
  it('formats the local date with leading zeros', () => {
    expect(localToday(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('validateLeave', () => {
  it('accepts a valid leave starting today', () => {
    expect(errorsOf(validateLeave({ ...LEAVE, startDate: TODAY }, TODAY))).toEqual({});
  });

  it.each<[string, object, Record<string, string>]>([
    ['empty fields', { leaveType: ' ', startDate: '', endDate: '', reason: ' ' }, {
      leaveType: 'Leave type is required.',
      startDate: 'Start date is required.',
      endDate: 'End date is required.',
      reason: 'Reason is required.',
    }],
    ['a leave type over 30 characters', { leaveType: 'a'.repeat(31) }, {
      leaveType: 'Leave type must be at most 30 characters.',
    }],
    ['a start date that does not exist', { startDate: '2026-02-30' }, {
      startDate: 'Enter a valid start date.',
    }],
    ['an end date in another format', { endDate: '17/03/2026' }, { endDate: 'Enter a valid end date.' }],
    ['a start date in the past', { startDate: '2026-03-09' }, {
      startDate: 'Start date cannot be in the past.',
    }],
    ['an end date before the start date', { endDate: '2026-03-14' }, {
      endDate: 'End date cannot be before the start date.',
    }],
    ['a reason over 500 characters', { reason: 'a'.repeat(501) }, {
      reason: 'Reason must be at most 500 characters.',
    }],
  ])('rejects %s', (_, changes, expected) => {
    expect(errorsOf(validateLeave({ ...LEAVE, ...changes }, TODAY))).toEqual(expected);
  });

  it('does not compare the end date with a start date that is already wrong', () => {
    expect(
      errorsOf(validateLeave({ ...LEAVE, startDate: '2026-03-01', endDate: '2026-02-28' }, TODAY)),
    ).toEqual({ startDate: 'Start date cannot be in the past.' });
  });
});

describe('validateLoan', () => {
  it.each(['0.01', '1500.5', '99999999.99', ' 20 '])('accepts %s', (loanAmount) => {
    expect(errorsOf(validateLoan({ loanAmount, reason: 'Car' }))).toEqual({});
  });

  it.each<[string, string]>([
    ['', 'Amount is required.'],
    ['abc', 'Enter an amount with at most 2 decimals.'],
    ['10.555', 'Enter an amount with at most 2 decimals.'],
    ['-5', 'Enter an amount with at most 2 decimals.'],
    ['0', 'Amount must be greater than 0.'],
    ['100000000', 'Amount must not be greater than 99,999,999.99.'],
  ])('rejects "%s"', (loanAmount, message) => {
    expect(validateLoan({ loanAmount, reason: 'Car' }).loanAmount).toBe(message);
  });
});

describe('validatePermission', () => {
  it('accepts a valid permission', () => {
    expect(errorsOf(validatePermission(PERMISSION, TODAY))).toEqual({});
  });

  it.each<[string, object, Record<string, string>]>([
    ['empty times', { startTime: '', endTime: '' }, {
      startTime: 'Start time is required.',
      endTime: 'End time is required.',
    }],
    ['an hour over 23', { startTime: '24:00' }, { startTime: 'Enter a valid start time.' }],
    ['an end time equal to the start time', { endTime: '10:00' }, {
      endTime: 'End time must be later than the start time.',
    }],
    ['an end time before the start time', { startTime: '13:00' }, {
      endTime: 'End time must be later than the start time.',
    }],
    ['a date in the past', { permissionDate: '2026-03-09' }, { permissionDate: 'Date cannot be in the past.' }],
    ['no date', { permissionDate: '' }, { permissionDate: 'Date is required.' }],
  ])('rejects %s', (_, changes, expected) => {
    expect(errorsOf(validatePermission({ ...PERMISSION, ...changes }, TODAY))).toEqual(expected);
  });
});

describe('validate', () => {
  it('uses the rules of the selected type', () => {
    expect(validate('loan', { loanAmount: '', reason: 'x' }, TODAY).loanAmount).toBe(
      'Amount is required.',
    );
    expect(validate('leave', { ...LEAVE, leaveType: '' }, TODAY).leaveType).toBe(
      'Leave type is required.',
    );
    expect(validate('permission', { ...PERMISSION, startTime: '' }, TODAY).startTime).toBe(
      'Start time is required.',
    );
  });
});

describe('toRequestBody', () => {
  it('trims the texts and sends the loan amount as a number', () => {
    expect(toRequestBody('loan', { loanAmount: ' 1500.50 ', reason: ' Car repair ' })).toEqual({
      loanAmount: 1500.5,
      reason: 'Car repair',
    });
    expect(toRequestBody('leave', { ...LEAVE, leaveType: ' Sick ', reason: ' Flu ' })).toEqual({
      ...LEAVE,
      leaveType: 'Sick',
      reason: 'Flu',
    });
    expect(toRequestBody('permission', { ...PERMISSION, reason: ' Doctor ' })).toEqual(PERMISSION);
  });
});
