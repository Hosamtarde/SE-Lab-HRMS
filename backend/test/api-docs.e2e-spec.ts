import { INestApplication } from '@nestjs/common';
import { OpenAPIObject } from '@nestjs/swagger';
import { readFileSync } from 'fs';
import { join } from 'path';
import request from 'supertest';
import { App } from 'supertest/types';
import { createAuthTestApp } from './utils/auth-test-app';
import { discoverRoutes, PUBLIC_ROUTES } from './utils/controller-routes';
import { bodyOf } from './utils/response-body';

type Operation = OpenAPIObject['paths'][string]['get'];

const PACKAGE_VERSION = (
  JSON.parse(readFileSync(join(__dirname, '..', 'package.json'), 'utf8')) as {
    version: string;
  }
).version;

// "PATCH /api/employees/:id" -> ["patch", "/api/employees/{id}"]
function toOpenApi(route: string): [string, string] {
  const [method, path] = route.split(' ');
  return [method.toLowerCase(), path.replace(/:(\w+)/g, '{$1}')];
}

describe('API docs (e2e)', () => {
  let app: INestApplication<App>;
  let document: OpenAPIObject;
  let routes: string[];

  const operationOf = (route: string): Operation => {
    const [method, path] = toOpenApi(route);
    return (document.paths[path] as Record<string, Operation> | undefined)?.[
      method
    ];
  };

  beforeAll(async () => {
    app = await createAuthTestApp();
    routes = discoverRoutes(app);
    const res = await request(app.getHttpServer())
      .get('/api/docs-json')
      .expect(200)
      .expect('Content-Type', /json/);
    document = bodyOf<OpenAPIObject>(res);
  }, 60000);

  afterAll(async () => {
    await app?.close();
  });

  it('is an OpenAPI 3 document with the API info and the bearer scheme', () => {
    expect(document.openapi).toMatch(/^3\.\d+\.\d+$/);
    expect(document.info).toMatchObject({
      title: 'BestHR HRMS API',
      version: PACKAGE_VERSION,
    });
    expect(document.info.description).toEqual(expect.any(String));
    expect(document.components?.securitySchemes?.bearer).toMatchObject({
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
    });
  });

  it('documents every route of the controllers with a tag, a summary and a response', () => {
    const problems = routes.flatMap((route) => {
      const operation = operationOf(route);
      if (!operation) return [`${route}: missing`];
      return [
        !operation.tags?.length && `${route}: no tag`,
        !operation.summary?.trim() && `${route}: no summary`,
        !Object.keys(operation.responses ?? {}).length &&
          `${route}: no response`,
      ].filter((problem): problem is string => Boolean(problem));
    });

    expect(routes.length).toBeGreaterThan(PUBLIC_ROUTES.length);
    expect(problems).toEqual([]);
  });

  it('documents no route that the controllers do not have', () => {
    const documented = Object.entries(document.paths)
      .flatMap(([path, item]) =>
        Object.keys(item).map((method) => `${method} ${path}`),
      )
      // The route added by the test helper is not part of the application.
      .filter((route) => !route.includes('/api/protected-test'))
      .sort();

    expect(documented).toEqual(
      [...new Set(routes.map((route) => toOpenApi(route).join(' ')))].sort(),
    );
  });

  it('declares the bearer token on every protected route, and only there', () => {
    for (const route of routes) {
      const expected = PUBLIC_ROUTES.includes(route)
        ? undefined
        : [{ bearer: [] }];

      expect({ route, security: operationOf(route)?.security }).toEqual({
        route,
        security: expected,
      });
    }
  });

  it('serves the interactive docs page at /api/docs', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/docs')
      .expect(200)
      .expect('Content-Type', /html/);

    expect(res.text).toContain('swagger-ui');
  });
});
