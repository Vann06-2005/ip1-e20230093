import {
  BadRequestException,
  createParamDecorator,
  ExecutionContext,
} from '@nestjs/common';
import type { Request } from 'express';

// M2 only: the logged-in user comes from the X-User-Id header.
// In M3 this is replaced by the user inside the JWT.
// Returns undefined when the header is missing.
export const CurrentUserId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): number | undefined => {
    const request = ctx.switchToHttp().getRequest<Request>();
    const header = request.headers['x-user-id'];
    if (header === undefined) {
      return undefined;
    }
    const id = Number(header);
    if (!Number.isInteger(id) || id < 1) {
      throw new BadRequestException('X-User-Id must be a positive integer');
    }
    return id;
  },
);
