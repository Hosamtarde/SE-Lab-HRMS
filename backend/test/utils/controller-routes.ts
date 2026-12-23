import { INestApplication, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { ModulesContainer } from '@nestjs/core';
import { App } from 'supertest/types';

// The routes that need no token at all.
export const PUBLIC_ROUTES = ['GET /api/health', 'POST /api/auth/login'];

// Every route of the application's controllers, as "METHOD /api/path".
export function discoverRoutes(app: INestApplication<App>): string[] {
  const routes: string[] = [];
  for (const module of app.get(ModulesContainer).values()) {
    for (const { metatype } of module.controllers.values()) {
      if (!metatype) continue;
      const base = Reflect.getMetadata(PATH_METADATA, metatype) as string;
      const prototype = (metatype as { prototype: Record<string, unknown> })
        .prototype;
      for (const name of Object.getOwnPropertyNames(prototype)) {
        const handler = prototype[name];
        if (name === 'constructor' || typeof handler !== 'function') continue;
        const path = Reflect.getMetadata(PATH_METADATA, handler) as
          string | undefined;
        if (path === undefined) continue;
        const method =
          RequestMethod[
            Reflect.getMetadata(METHOD_METADATA, handler) as number
          ];
        const full = `/api/${base}/${path}`
          .replace(/\/+/g, '/')
          .replace(/\/$/, '');
        routes.push(`${method} ${full}`);
      }
    }
  }
  // The routes added by the test helper are not part of the application.
  return routes
    .filter((route) => !route.includes('/api/protected-test'))
    .sort();
}
