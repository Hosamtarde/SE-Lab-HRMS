import {
  Controller,
  Get,
  INestApplication,
  Req,
  Type,
  UseGuards,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { AuthenticatedUser } from '../../src/auth/auth.types';
import { JwtAuthGuard } from '../../src/auth/jwt-auth.guard';
import seedCore from '../../src/database/seeds/01-core.seed';
import { setupSwagger } from '../../src/swagger.setup';

export const TEST_ADMIN = {
  email: 'admin@hrms.local',
  password: 'Admin-test-1',
};
export const TEST_MANAGER = {
  email: 'manager@hrms.local',
  password: 'Manager-test-1',
};
export const TEST_EMPLOYEE = {
  email: 'employee@hrms.local',
  password: 'Employee-test-1',
};

// Exists only in tests, to check the guard on a real route.
@Controller('protected-test')
class ProtectedTestController {
  @Get()
  @UseGuards(JwtAuthGuard)
  whoAmI(@Req() request: { user: AuthenticatedUser }): AuthenticatedUser {
    return request.user;
  }
}

// Starts the full application on a freshly migrated and seeded test database.
// A test can pass its own test-only controllers.
export async function createAuthTestApp(
  testControllers: Type[] = [],
): Promise<INestApplication<App>> {
  const seedUsers = {
    SEED_ADMIN: TEST_ADMIN,
    SEED_MANAGER: TEST_MANAGER,
    SEED_EMPLOYEE: TEST_EMPLOYEE,
  };
  for (const [prefix, { email, password }] of Object.entries(seedUsers)) {
    process.env[`${prefix}_EMAIL`] = email;
    process.env[`${prefix}_PASSWORD`] = password;
  }

  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
    controllers: [ProtectedTestController, ...testControllers],
  }).compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  // As in main.ts, so the test app also serves /api/docs and /api/docs-json.
  setupSwagger(app);
  await app.init();

  const dataSource = app.get(DataSource);
  const database = String(dataSource.options.database);
  if (!database.endsWith('_test')) {
    await app.close();
    throw new Error(`Refusing to reset non-test database "${database}"`);
  }
  await dataSource.dropDatabase();
  await dataSource.runMigrations();
  await seedCore(dataSource);
  return app;
}
