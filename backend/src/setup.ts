import { INestApplication, ValidationPipe } from '@nestjs/common';
import { PrismaExceptionFilter } from './common/prisma-exception.filter';

// Shared by main.ts and the e2e tests, so both run the same app.
export function setupApp(app: INestApplication) {
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // remove fields that are not in the DTO
      transform: true, // turn the body into a DTO instance, apply defaults
    }),
  );
  app.useGlobalFilters(new PrismaExceptionFilter());
  app.enableCors({
    origin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  });
}
