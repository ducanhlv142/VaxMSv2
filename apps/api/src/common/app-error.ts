import { HttpException } from '@nestjs/common';

/**
 * An error the client can act on: an HTTP status, a stable machine-readable
 * `code` the web app switches on, and a Vietnamese message to show.
 */
export class AppError extends HttpException {
  constructor(status: number, code: string, message: string) {
    super({ statusCode: status, code, message }, status);
  }
}
