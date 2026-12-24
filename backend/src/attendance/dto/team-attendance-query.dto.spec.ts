import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { TeamAttendanceQueryDto } from './team-attendance-query.dto';

async function errorsOf(query: object): Promise<string[]> {
  const errors = await validate(plainToInstance(TeamAttendanceQueryDto, query));
  return errors.flatMap((error) => Object.values(error.constraints ?? {}));
}

describe('TeamAttendanceQueryDto', () => {
  it('accepts no filter, a date and a user id', async () => {
    expect(await errorsOf({})).toEqual([]);
    expect(await errorsOf({ date: '2026-03-10', userId: '3' })).toEqual([]);
  });

  it.each([
    [{ date: '2026-02-30' }, 'date must be a valid date'],
    [{ date: '10/03/2026' }, 'date must have the format YYYY-MM-DD'],
    [{ userId: 'abc' }, 'userId must be an integer'],
    [{ userId: '0' }, 'userId must be a positive integer'],
  ])('rejects %j', async (query, message) => {
    expect(await errorsOf(query)).toContain(message);
  });
});
