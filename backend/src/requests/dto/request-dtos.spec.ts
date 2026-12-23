import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateLeaveRequestDto } from './create-leave-request.dto';
import { CreateLoanRequestDto } from './create-loan-request.dto';
import { CreatePermissionRequestDto } from './create-permission-request.dto';

type DtoClass = new () => object;

// The messages of the failed rules, as the validation pipe would return them.
async function messagesOf(type: DtoClass, body: object): Promise<string[]> {
  const errors = await validate(plainToInstance(type, body), {
    whitelist: true,
  });
  return errors.flatMap((error) => Object.values(error.constraints ?? {}));
}

const LEAVE = {
  leaveType: 'Annual',
  startDate: '2026-03-15',
  endDate: '2026-03-17',
  reason: 'Family trip',
};
const LOAN = { loanAmount: 1500.5, reason: 'Car repair' };
const PERMISSION = {
  permissionDate: '2026-03-10',
  startTime: '10:00',
  endTime: '12:30',
  reason: 'Doctor visit',
};

describe('request DTOs', () => {
  it.each<[string, DtoClass, object]>([
    ['leave', CreateLeaveRequestDto, LEAVE],
    ['loan', CreateLoanRequestDto, LOAN],
    ['permission', CreatePermissionRequestDto, PERMISSION],
  ])('accepts a valid %s request', async (_, type, body) => {
    expect(await messagesOf(type, body)).toEqual([]);
  });

  describe('reason (all types)', () => {
    it.each<[string, unknown, string]>([
      ['missing', undefined, 'reason is required'],
      ['only spaces', '   ', 'reason is required'],
      ['not a text', 5, 'reason must be a text'],
      ['too long', 'a'.repeat(501), 'reason must be at most 500 characters'],
    ])('rejects a reason that is %s', async (_, reason, message) => {
      for (const [type, body] of [
        [CreateLeaveRequestDto, LEAVE],
        [CreateLoanRequestDto, LOAN],
        [CreatePermissionRequestDto, PERMISSION],
      ] as const) {
        expect(await messagesOf(type, { ...body, reason })).toContain(message);
      }
    });

    it('accepts 500 characters', async () => {
      expect(
        await messagesOf(CreateLoanRequestDto, {
          ...LOAN,
          reason: 'a'.repeat(500),
        }),
      ).toEqual([]);
    });
  });

  describe('CreateLeaveRequestDto', () => {
    it.each<[string, object, string]>([
      ['no leave type', { leaveType: '' }, 'leaveType is required'],
      [
        'a leave type over 30 characters',
        { leaveType: 'a'.repeat(31) },
        'leaveType must be at most 30 characters',
      ],
      [
        'a start date with a time',
        { startDate: '2026-03-15T10:00' },
        'startDate must have the format YYYY-MM-DD',
      ],
      [
        'a day that does not exist',
        { endDate: '2026-02-30' },
        'endDate must be a valid date',
      ],
      [
        'no end date',
        { endDate: undefined },
        'endDate must have the format YYYY-MM-DD',
      ],
    ])('rejects %s', async (_, changes, message) => {
      expect(
        await messagesOf(CreateLeaveRequestDto, { ...LEAVE, ...changes }),
      ).toContain(message);
    });
  });

  describe('CreateLoanRequestDto', () => {
    it.each<[string, unknown, string]>([
      ['zero', 0, 'loanAmount must be greater than 0'],
      ['negative', -10, 'loanAmount must be greater than 0'],
      [
        'more than 2 decimals',
        10.555,
        'loanAmount must be a number with at most 2 decimals',
      ],
      ['a text', '100', 'loanAmount must be a number with at most 2 decimals'],
      [
        'missing',
        undefined,
        'loanAmount must be a number with at most 2 decimals',
      ],
      [
        'too large for DECIMAL(10,2)',
        100000000,
        'loanAmount must not be greater than 99999999.99',
      ],
    ])('rejects an amount that is %s', async (_, loanAmount, message) => {
      expect(
        await messagesOf(CreateLoanRequestDto, { ...LOAN, loanAmount }),
      ).toContain(message);
    });

    it.each([0.01, 99999999.99])('accepts %d', async (loanAmount) => {
      expect(
        await messagesOf(CreateLoanRequestDto, { ...LOAN, loanAmount }),
      ).toEqual([]);
    });
  });

  describe('CreatePermissionRequestDto', () => {
    it.each<[string, object, string]>([
      [
        'a date in another format',
        { permissionDate: '10/03/2026' },
        'permissionDate must have the format YYYY-MM-DD',
      ],
      [
        'an hour over 23',
        { startTime: '24:00' },
        'startTime must be a time in the format HH:MM',
      ],
      [
        'a time without minutes',
        { endTime: '12' },
        'endTime must be a time in the format HH:MM',
      ],
      [
        'no start time',
        { startTime: undefined },
        'startTime must be a time in the format HH:MM',
      ],
    ])('rejects %s', async (_, changes, message) => {
      expect(
        await messagesOf(CreatePermissionRequestDto, {
          ...PERMISSION,
          ...changes,
        }),
      ).toContain(message);
    });

    it('accepts times with seconds', async () => {
      expect(
        await messagesOf(CreatePermissionRequestDto, {
          ...PERMISSION,
          startTime: '10:00:00',
          endTime: '12:30:59',
        }),
      ).toEqual([]);
    });
  });
});
