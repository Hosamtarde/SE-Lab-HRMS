import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Role } from '../../common/enums/role.enum';
import { AssignEmployeeDto } from './assign-employee.dto';
import { CreateEmployeeDto } from './create-employee.dto';
import { UpdateEmployeeDto } from './update-employee.dto';

type DtoClass = new () => object;

// Validates like the global ValidationPipe (whitelist + transform).
async function check(type: DtoClass, body: object) {
  const instance = plainToInstance(type, body);
  const errors = await validate(instance, { whitelist: true });
  return {
    instance: instance as Record<string, unknown>,
    fields: errors.map((error) => error.property),
    messages: errors.flatMap((error) => Object.values(error.constraints ?? {})),
  };
}

const EMPLOYEE = {
  firstName: 'Sara',
  lastName: 'Ahmad',
  email: 'sara@company.com',
  password: 'Secret@123',
  role: Role.Employee,
  position: 'Developer',
  hireDate: '2026-01-15',
  departmentId: 2,
  managerId: 5,
};

describe('CreateEmployeeDto', () => {
  it('accepts a complete employee', async () => {
    expect((await check(CreateEmployeeDto, EMPLOYEE)).fields).toEqual([]);
  });

  it('trims the names and the position', async () => {
    const { instance, fields } = await check(CreateEmployeeDto, {
      ...EMPLOYEE,
      firstName: '  Sara ',
      position: ' Developer  ',
    });

    expect(fields).toEqual([]);
    expect(instance.firstName).toBe('Sara');
    expect(instance.position).toBe('Developer');
  });

  it.each<[string, object, string]>([
    ['a name with only spaces', { firstName: '   ' }, 'firstName'],
    ['a name over 50 characters', { lastName: 'a'.repeat(51) }, 'lastName'],
    ['an invalid email', { email: 'sara@' }, 'email'],
    ['a password under 8 characters', { password: 'Short1!' }, 'password'],
    ['an unknown role', { role: 'Boss' }, 'role'],
    [
      'a hire date with a time',
      { hireDate: '2026-01-15T10:00:00' },
      'hireDate',
    ],
    ['a hire date that does not exist', { hireDate: '2026-02-30' }, 'hireDate'],
    ['a department id of 0', { departmentId: 0 }, 'departmentId'],
    ['a manager id that is a text', { managerId: '5' }, 'managerId'],
  ])('rejects %s', async (_, changes, field) => {
    expect(
      (await check(CreateEmployeeDto, { ...EMPLOYEE, ...changes })).fields,
    ).toEqual([field]);
  });

  it('gives the hire date messages of the API', async () => {
    expect(
      (await check(CreateEmployeeDto, { ...EMPLOYEE, hireDate: '15/01/2026' }))
        .messages,
    ).toEqual(
      expect.arrayContaining(['hireDate must have the format YYYY-MM-DD']),
    );
  });
});

describe('UpdateEmployeeDto', () => {
  it('accepts an empty body (the service answers "send at least one field")', async () => {
    expect((await check(UpdateEmployeeDto, {})).fields).toEqual([]);
  });

  it('accepts only the fields that are sent', async () => {
    expect(
      (await check(UpdateEmployeeDto, { position: 'Lead' })).fields,
    ).toEqual([]);
  });

  it.each<[string, object, string]>([
    ['a null first name', { firstName: null }, 'firstName'],
    ['a null hire date', { hireDate: null }, 'hireDate'],
    ['an email with only spaces', { email: '   ' }, 'email'],
    ['an unknown role', { role: 'Boss' }, 'role'],
    ['a position with only spaces', { position: '  ' }, 'position'],
  ])(
    'rejects %s, so a required column is never cleared',
    async (_, body, field) => {
      expect((await check(UpdateEmployeeDto, body)).fields).toEqual([field]);
    },
  );

  it('strips fields that cannot be updated here', async () => {
    const { instance } = await check(UpdateEmployeeDto, {
      position: 'Lead',
      password: 'NewSecret@1',
      status: false,
      departmentId: 3,
      managerId: 9,
    });

    expect(
      Object.keys(instance).filter((key) => instance[key] !== undefined),
    ).toEqual(['position']);
  });
});

describe('AssignEmployeeDto', () => {
  it('accepts a department and a manager', async () => {
    expect(
      (await check(AssignEmployeeDto, { departmentId: 2, managerId: 5 }))
        .fields,
    ).toEqual([]);
  });

  it.each<[string, object, string[]]>([
    ['an empty body', {}, ['departmentId', 'managerId']],
    ['no manager', { departmentId: 2 }, ['managerId']],
    [
      'a negative department',
      { departmentId: -1, managerId: 5 },
      ['departmentId'],
    ],
    [
      'a decimal manager id',
      { departmentId: 2, managerId: 1.5 },
      ['managerId'],
    ],
  ])('rejects %s (BR-05 needs both)', async (_, body, fields) => {
    expect((await check(AssignEmployeeDto, body)).fields).toEqual(fields);
  });
});
