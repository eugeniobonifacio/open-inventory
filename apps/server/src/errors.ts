import type { FastifyError, FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import type { ApiErrorBody } from '@open-inventory/shared';

export class HttpError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new HttpError(404, 'not_found', `${what} not found`);

interface SqliteError extends Error {
  code?: string;
}

export function registerErrorHandler(app: FastifyInstance) {
  app.setErrorHandler<FastifyError | Error>((err, req, reply) => {
    const send = (status: number, body: ApiErrorBody) => reply.code(status).send(body);

    if (err instanceof HttpError)
      return send(err.statusCode, { error: err.code, message: err.message });
    if (err instanceof ZodError) {
      return send(400, { error: 'validation', message: 'Invalid input', issues: err.issues });
    }
    const code = (err as SqliteError).code;
    if (code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return send(409, {
        error: 'duplicate',
        message: 'An entry with the same name/code already exists',
      });
    }
    // With ON DELETE RESTRICT, SQLite reports the constraint as TRIGGER, not as FOREIGNKEY.
    const fk =
      code === 'SQLITE_CONSTRAINT_FOREIGNKEY' ||
      (code === 'SQLITE_CONSTRAINT_TRIGGER' && err.message.includes('FOREIGN KEY'));
    if (fk) {
      return send(409, { error: 'in_use', message: 'Entry is referenced by other data' });
    }
    const statusCode = (err as FastifyError).statusCode;
    if (statusCode && statusCode < 500) {
      return send(statusCode, { error: 'bad_request', message: err.message });
    }
    req.log.error(err);
    return send(500, { error: 'internal', message: 'Internal server error' });
  });
}
