# Library Loans API

NestJS REST API for Library Loans, with Prisma and PostgreSQL. The endpoints are described in [../docs/api.md](../docs/api.md) and the database in [../docs/erd.md](../docs/erd.md).

## Run it

PostgreSQL runs in Docker (`docker-compose.yml` at the root of the repository).

```bash
docker compose up -d        # from the repository root: PostgreSQL on localhost:5432
cd backend
cp .env.example .env
npm install                 # also runs prisma generate
npx prisma migrate dev      # create the tables
npx prisma db seed          # demo users, books and loans
npm run start:dev           # API on http://localhost:3000
```

## Environment variables

| Name | Purpose | Example |
|---|---|---|
| DATABASE_URL | PostgreSQL connection string | postgresql://library:library@localhost:5432/library?schema=public |
| PORT | port of the API | 3000 |
| CORS_ORIGIN | the frontend allowed to call the API | http://localhost:5173 |

## Test accounts (from the seed)

All of them use the password `password123`. Login comes in M3; until then the user is given with the `X-User-Id` header.

| Role | Name | Email | Id |
|---|---|---|---|
| Librarian | Lim Sophea | sophea@library.test | 1 |
| Member | Sok Dara | dara@student.test | 2 |
| Member (has an overdue loan) | Keo Nita | nita@student.test | 3 |

```bash
curl http://localhost:3000/books?available=true
curl -X POST http://localhost:3000/loans -H 'Content-Type: application/json' -H 'X-User-Id: 2' -d '{"bookId": 2}'
```

## Structure

```
src/
  main.ts, setup.ts     start the app; global ValidationPipe, error filter, CORS
  prisma/               PrismaService (one database client for the whole app)
  common/               pagination, X-User-Id decorator, Prisma error filter
  auth/                 POST /auth/register (bcrypt password hash)
  users/                GET, PATCH, DELETE /users
  books/                CRUD /books, available copies, BR-7 to BR-9
  loans/                borrow and return, BR-1 to BR-6, loan status
prisma/
  schema.prisma         User, Book, Loan
  migrations/           SQL created by prisma migrate
  seed.ts               demo data
```

## Tests

```bash
npm test             # unit tests (loan status and days late)
npm run test:e2e     # API tests against the database in DATABASE_URL
npm run lint
npm run build
```
