import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { readFileSync } from 'fs';
import { join } from 'path';

// Name of the JWT security scheme; protected routes refer to it with
// @ApiBearerAuth(BEARER_AUTH).
export const BEARER_AUTH = 'bearer';

export const DOCS_PATH = 'api/docs';
export const DOCS_JSON_PATH = 'api/docs-json';

// package.json sits one folder above both src/ and dist/.
function apiVersion(): string {
  const file = join(__dirname, '..', 'package.json');
  return (JSON.parse(readFileSync(file, 'utf8')) as { version: string })
    .version;
}

// Serves the interactive docs at /api/docs and the OpenAPI document at
// /api/docs-json. SWAGGER_ENABLED=false turns both off.
export function setupSwagger(app: INestApplication): void {
  if (process.env.SWAGGER_ENABLED === 'false') {
    return;
  }

  const config = new DocumentBuilder()
    .setTitle('BestHR HRMS API')
    .setDescription(
      'REST API of the HRMS: authentication and roles, employees and ' +
        'departments, attendance, requests (leave, loan, permission), ' +
        'notifications and the dashboard.\n\n' +
        'Roles: Employee < Manager < HR Admin. A higher role can call every ' +
        'route of a lower role.\n\n' +
        'Log in with POST /api/auth/login, then use Authorize with the token.',
    )
    .setVersion(apiVersion())
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'The token returned by POST /api/auth/login.',
      },
      BEARER_AUTH,
    )
    .addTag('Health', 'Service status')
    .addTag('Auth', 'Login with email and password')
    .addTag('Departments', 'Departments (created by seed data only)')
    .addTag('Employees', 'Employee management (HR Admin)')
    .addTag('Attendance', 'Own check-in and check-out')
    .addTag('Requests', 'Leave, loan and permission requests')
    .addTag('Notifications', 'Own notifications, created by the system')
    .addTag('Dashboard', 'Summary scoped by role')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup(DOCS_PATH, app, document, {
    jsonDocumentUrl: DOCS_JSON_PATH,
    swaggerOptions: { persistAuthorization: true },
  });
}
