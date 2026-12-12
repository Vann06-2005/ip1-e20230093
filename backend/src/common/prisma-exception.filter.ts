import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { Prisma } from '../generated/prisma/client';

// Turns the Prisma errors we can explain into the same JSON error format
// as every other error, instead of a 500.
@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(PrismaExceptionFilter.name);

  catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();

    if (exception.code === 'P2025') {
      // a record we tried to update or delete does not exist
      response.status(HttpStatus.NOT_FOUND).json({
        statusCode: 404,
        message: 'Not found.',
        error: 'Not Found',
      });
      return;
    }
    if (exception.code === 'P2002') {
      // a unique field (email, isbn) is already used
      response.status(HttpStatus.BAD_REQUEST).json({
        statusCode: 400,
        message: 'This value is already used.',
        error: 'Bad Request',
      });
      return;
    }
    this.logger.error(`${exception.code}: ${exception.message}`);
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: 500,
      message: 'Internal server error',
      error: 'Internal Server Error',
    });
  }
}
