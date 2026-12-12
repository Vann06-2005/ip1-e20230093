import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import 'dotenv/config';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/setup';
import { PrismaService } from '../src/prisma/prisma.service';

// Runs against the database in DATABASE_URL (start it with docker compose).
// The test creates its own member and books and removes them at the end.
describe('Library API (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let memberId: number;
  const bookIds: number[] = [];
  const racerIds: number[] = [];
  const stamp = Date.now().toString().slice(-10);

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);

    const member = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        name: 'E2E Member',
        email: `e2e-${stamp}@test.test`,
        password: 'password123',
      })
      .expect(201);
    memberId = member.body.id;
    expect(member.body.role).toBe('MEMBER');
    expect(member.body.passwordHash).toBeUndefined();
  });

  afterAll(async () => {
    const ids = [memberId, ...racerIds];
    await prisma.loan.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.book.deleteMany({ where: { id: { in: bookIds } } });
    await app.close();
  });

  it('POST /books creates a book (201)', async () => {
    for (let i = 0; i < 4; i++) {
      const res = await request(app.getHttpServer())
        .post('/books')
        .send({
          title: `E2E Book ${i}`,
          author: 'Tester',
          isbn: `${stamp}${i}`.slice(-10).padStart(10, '0'),
          genre: 'OTHER',
          totalCopies: 1,
        })
        .expect(201);
      expect(res.body.availableCopies).toBe(1);
      bookIds.push(res.body.id);
    }
  });

  it('POST /books with invalid fields is 400 with a message list', async () => {
    const res = await request(app.getHttpServer())
      .post('/books')
      .send({ title: 'No isbn', genre: 'COMICS', totalCopies: 500 })
      .expect(400);
    expect(Array.isArray(res.body.message)).toBe(true);
    expect(res.body.error).toBe('Bad Request');
  });

  it('GET /books/:id is 404 for a missing book and 400 for a bad id', async () => {
    await request(app.getHttpServer()).get('/books/999999').expect(404);
    await request(app.getHttpServer()).get('/books/abc').expect(400);
  });

  it('POST /loans enforces the 3-loan limit (BR-3)', async () => {
    for (const bookId of bookIds.slice(0, 3)) {
      await request(app.getHttpServer())
        .post('/loans')
        .set('X-User-Id', String(memberId))
        .send({ bookId })
        .expect(201);
    }
    const res = await request(app.getHttpServer())
      .post('/loans')
      .set('X-User-Id', String(memberId))
      .send({ bookId: bookIds[3] })
      .expect(400);
    expect(res.body.message).toBe('You can borrow at most 3 books at a time.');
  });

  it('DELETE /books/:id is 400 while the book is on loan (BR-9)', async () => {
    await request(app.getHttpServer())
      .delete(`/books/${bookIds[0]}`)
      .expect(400);
  });

  it('POST /loans: 6 members at once for the last copy, only 1 gets it (BR-4)', async () => {
    const book = await request(app.getHttpServer())
      .post('/books')
      .send({
        title: 'E2E Last Copy',
        author: 'Tester',
        isbn: `9${stamp}`.slice(-10),
        genre: 'OTHER',
        totalCopies: 1,
      })
      .expect(201);
    bookIds.push(book.body.id);

    for (let i = 0; i < 6; i++) {
      const res = await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          name: `E2E Racer ${i}`,
          email: `e2e-race-${i}-${stamp}@test.test`,
          password: 'password123',
        })
        .expect(201);
      racerIds.push(res.body.id);
    }

    const results = await Promise.all(
      racerIds.map((id) =>
        request(app.getHttpServer())
          .post('/loans')
          .set('X-User-Id', String(id))
          .send({ bookId: book.body.id }),
      ),
    );
    const statuses = results.map((res) => res.status).sort();
    expect(statuses).toEqual([201, 400, 400, 400, 400, 400]);
  });
});
