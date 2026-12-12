// Seed data: run with `npx prisma db seed` (or `npm run seed`).
// It empties the tables first, so it can be run again at any time.
import 'dotenv/config';
import * as bcrypt from 'bcrypt';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

// Every test account uses this password (see README).
const TEST_PASSWORD = 'password123';

const users = [
  {
    name: 'Lim Sophea',
    email: 'sophea@library.test',
    role: 'LIBRARIAN',
  },
  {
    name: 'Sok Dara',
    email: 'dara@student.test',
    role: 'MEMBER',
  },
  {
    name: 'Keo Nita',
    email: 'nita@student.test',
    role: 'MEMBER',
  },
] as const;

const books = [
  {
    title: 'Clean Code',
    author: 'Robert C. Martin',
    isbn: '9780132350884',
    genre: 'TECHNOLOGY',
    publishedYear: 2008,
    description:
      'Practical advice on writing code that is easy to read and change.',
    totalCopies: 3,
  },
  {
    title: 'A Brief History of Time',
    author: 'Stephen Hawking',
    isbn: '9780553380163',
    genre: 'SCIENCE',
    publishedYear: 1988,
    description: 'The universe, black holes and time, explained for everyone.',
    totalCopies: 2,
  },
  {
    title: 'Sapiens',
    author: 'Yuval Noah Harari',
    isbn: '9780062316097',
    genre: 'HISTORY',
    publishedYear: 2011,
    description: 'A short history of humankind.',
    totalCopies: 2,
  },
  {
    title: 'The Pragmatic Programmer',
    author: 'Andrew Hunt',
    isbn: '9780135957059',
    genre: 'TECHNOLOGY',
    publishedYear: 2019,
    description: 'Habits and tips for working programmers.',
    totalCopies: 1,
  },
  {
    title: "Harry Potter and the Philosopher's Stone",
    author: 'J. K. Rowling',
    isbn: '9780747532699',
    genre: 'FICTION',
    publishedYear: 1997,
    description: 'A boy learns he is a wizard.',
    totalCopies: 4,
  },
  {
    title: 'English Grammar in Use',
    author: 'Raymond Murphy',
    isbn: '9781108457651',
    genre: 'LANGUAGE',
    publishedYear: 2019,
    description: 'Grammar reference and practice for intermediate learners.',
    totalCopies: 5,
  },
  {
    title: 'Cosmos',
    author: 'Carl Sagan',
    isbn: '9780345539434',
    genre: 'SCIENCE',
    publishedYear: 1980,
    description: 'A journey through space and the history of science.',
    totalCopies: 1,
  },
  {
    title: 'The Little Prince',
    author: 'Antoine de Saint-Exupery',
    isbn: '9780156012195',
    genre: 'FICTION',
    publishedYear: 1943,
    description: 'A pilot meets a prince from another planet.',
    totalCopies: 2,
  },
] as const;

const DAY_MS = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);

async function main() {
  await prisma.loan.deleteMany();
  await prisma.book.deleteMany();
  await prisma.user.deleteMany();

  const passwordHash = await bcrypt.hash(TEST_PASSWORD, 10);
  const savedUsers = [];
  for (const user of users) {
    savedUsers.push(
      await prisma.user.create({ data: { ...user, passwordHash } }),
    );
  }
  const savedBooks = [];
  for (const book of books) {
    savedBooks.push(await prisma.book.create({ data: book }));
  }

  const [, dara, nita] = savedUsers;
  // Dates are relative to today, so there is always one loan of each status.
  const loans = [
    { user: dara, book: savedBooks[0], borrowed: 3, returned: null }, // ACTIVE
    { user: dara, book: savedBooks[5], borrowed: 40, returned: 30 }, // RETURNED
    { user: nita, book: savedBooks[3], borrowed: 20, returned: null }, // OVERDUE
    { user: nita, book: savedBooks[6], borrowed: 5, returned: null }, // ACTIVE
  ];
  for (const loan of loans) {
    const borrowedAt = daysAgo(loan.borrowed);
    await prisma.loan.create({
      data: {
        userId: loan.user.id,
        bookId: loan.book.id,
        borrowedAt,
        dueDate: new Date(borrowedAt.getTime() + 14 * DAY_MS),
        returnedAt: loan.returned === null ? null : daysAgo(loan.returned),
      },
    });
  }

  console.log(
    `Seeded ${savedUsers.length} users, ${savedBooks.length} books, ${loans.length} loans.`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
