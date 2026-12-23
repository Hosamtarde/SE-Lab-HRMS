import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '../common/enums/role.enum';
import { Roles } from './roles.decorator';
import { RolesGuard } from './roles.guard';

class OpenController {
  anyRole(this: void) {}

  @Roles(Role.Employee)
  employee(this: void) {}

  @Roles(Role.Manager)
  manager(this: void) {}

  @Roles(Role.HRAdmin)
  hrAdmin(this: void) {}
}

@Roles(Role.HRAdmin)
class HrAdminController {
  inherited(this: void) {}

  @Roles(Role.Employee)
  overridden(this: void) {}
}

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());
  const open = OpenController.prototype;
  const hrAdminOnly = HrAdminController.prototype;

  function activate(
    role: Role | undefined,
    handler: () => void,
    controller: new () => object = OpenController,
  ): boolean {
    const user = role && { userId: 1, role };
    return guard.canActivate({
      getHandler: () => handler,
      getClass: () => controller,
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
    } as unknown as ExecutionContext);
  }

  it.each(Object.values(Role))('allows %s when there is no @Roles', (role) => {
    expect(activate(role, open.anyRole)).toBe(true);
  });

  it.each([
    [Role.Employee, open.employee],
    [Role.Manager, open.manager],
    [Role.HRAdmin, open.hrAdmin],
  ])('allows the exact role %s', (role, handler) => {
    expect(activate(role, handler)).toBe(true);
  });

  it.each([
    [Role.HRAdmin, Role.Manager, open.manager],
    [Role.HRAdmin, Role.Employee, open.employee],
    [Role.Manager, Role.Employee, open.employee],
  ])('allows %s on a route for %s', (role, _required, handler) => {
    expect(activate(role, handler)).toBe(true);
  });

  it.each([
    [Role.Employee, Role.Manager, open.manager],
    [Role.Employee, Role.HRAdmin, open.hrAdmin],
    [Role.Manager, Role.HRAdmin, open.hrAdmin],
  ])('rejects %s on a route for %s with 403', (role, _required, handler) => {
    const act = () => activate(role, handler);
    expect(act).toThrow(ForbiddenException);
    expect(act).toThrow(
      'Your role does not have permission to perform this action',
    );
  });

  it('uses the roles of the controller when the handler has none', () => {
    const { inherited } = hrAdminOnly;
    expect(activate(Role.HRAdmin, inherited, HrAdminController)).toBe(true);
    expect(() => activate(Role.Manager, inherited, HrAdminController)).toThrow(
      ForbiddenException,
    );
  });

  it('prefers the roles of the handler over those of the controller', () => {
    expect(
      activate(Role.Employee, hrAdminOnly.overridden, HrAdminController),
    ).toBe(true);
  });

  it('rejects a request without a user', () => {
    expect(() => activate(undefined, open.employee)).toThrow(
      ForbiddenException,
    );
  });
});
