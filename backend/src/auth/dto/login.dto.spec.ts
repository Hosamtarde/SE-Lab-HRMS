import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { LoginDto } from './login.dto';

// The fields that failed, as the validation pipe would report them.
async function failedFields(body: object): Promise<string[]> {
  const errors = await validate(plainToInstance(LoginDto, body), {
    whitelist: true,
  });
  return errors.map((error) => error.property);
}

describe('LoginDto', () => {
  it('accepts an email and a password', async () => {
    expect(
      await failedFields({ email: 'sara@company.com', password: 'Secret@123' }),
    ).toEqual([]);
  });

  it.each<[string, object, string[]]>([
    ['an empty body', {}, ['email', 'password']],
    ['an invalid email', { email: 'sara', password: 'x' }, ['email']],
    [
      'an empty password',
      { email: 'sara@company.com', password: '' },
      ['password'],
    ],
    [
      'a password that is not a text',
      { email: 'sara@company.com', password: 123 },
      ['password'],
    ],
  ])('rejects %s', async (_, body, fields) => {
    expect(await failedFields(body)).toEqual(fields);
  });
});
