// supertest types every response body as any. These helpers give the tests a
// typed view of the bodies they read.
export function bodyOf<T>(res: { body: unknown }): T {
  return res.body as T;
}

// The message of an error response: one text, or the failed validation rules.
export function messageOf(res: { body: unknown }): string | string[] {
  return bodyOf<{ message: string | string[] }>(res).message;
}
