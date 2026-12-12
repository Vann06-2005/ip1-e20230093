import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '../generated/prisma/client';
import { skipFor, toPage } from '../common/pagination';
import { ListLoansDto } from './dto/list-loans.dto';
import {
  daysLate,
  dueDateFrom,
  loanStatus,
  MAX_ACTIVE_LOANS,
} from './loan-rules';

// How many times to try a borrow that clashed with another one.
const MAX_ATTEMPTS = 5;

// Every loan is sent with a short version of its book and user.
const loanInclude = {
  book: { select: { id: true, title: true, author: true } },
  user: { select: { id: true, name: true, email: true } },
} as const;

type LoanRow = Prisma.LoanGetPayload<{ include: typeof loanInclude }>;

// PostgreSQL error 40001: a Serializable transaction clashed with another
// one and was cancelled. Prisma reports it as P2034 or as the driver error.
function isWriteConflict(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return error.code === 'P2034';
  }
  const cause = (error as { cause?: { originalCode?: string } }).cause;
  return cause?.originalCode === '40001';
}

function toLoan(row: LoanRow) {
  return {
    ...row,
    status: loanStatus(row),
    daysLate: daysLate(row),
  };
}

@Injectable()
export class LoansService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: ListLoansDto, currentUserId?: number) {
    const now = new Date();
    const where: Prisma.LoanWhereInput = {};

    const current = currentUserId
      ? await this.findUser(currentUserId)
      : undefined;
    if (current?.role === 'MEMBER') {
      // a member only sees their own loans
      where.userId = current.id;
    } else if (query.q) {
      where.user = {
        OR: [
          { name: { contains: query.q, mode: 'insensitive' } },
          { email: { contains: query.q, mode: 'insensitive' } },
        ],
      };
    }

    // status is calculated, so turn it into conditions on the dates
    if (query.status === 'RETURNED') {
      where.returnedAt = { not: null };
    } else if (query.status === 'ACTIVE') {
      where.returnedAt = null;
      where.dueDate = { gte: now };
    } else if (query.status === 'OVERDUE') {
      where.returnedAt = null;
      where.dueDate = { lt: now };
    }

    const orderBy: Prisma.LoanOrderByWithRelationInput =
      query.status === 'OVERDUE' ? { dueDate: 'asc' } : { borrowedAt: 'desc' };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.loan.findMany({
        where,
        include: loanInclude,
        orderBy,
        skip: skipFor(query),
        take: query.pageSize,
      }),
      this.prisma.loan.count({ where }),
    ]);
    return toPage(rows.map(toLoan), total, query);
  }

  async findOne(id: number, currentUserId?: number) {
    const row = await this.prisma.loan.findUnique({
      where: { id },
      include: loanInclude,
    });
    if (!row) {
      throw new NotFoundException('Loan not found.');
    }
    if (currentUserId) {
      const current = await this.findUser(currentUserId);
      // someone else's loan looks like it does not exist (SPEC SEC-3)
      if (current.role === 'MEMBER' && row.userId !== current.id) {
        throw new NotFoundException('Loan not found.');
      }
    }
    return toLoan(row);
  }

  async create(bookId: number, currentUserId?: number) {
    if (!currentUserId) {
      throw new UnauthorizedException('X-User-Id header is required.');
    }
    const member = await this.findUser(currentUserId);
    if (member.role !== 'MEMBER') {
      throw new ForbiddenException('Only members can borrow books.');
    }

    // Serializable transactions can fail when two members borrow at the
    // same moment. Then we simply try again: the second try sees the new
    // loan and answers with the normal rule message (for example BR-4).
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        const row = await this.borrow(member.id, bookId);
        return toLoan(row);
      } catch (error) {
        if (!isWriteConflict(error)) {
          throw error;
        }
        // wait a short random time so the retries do not clash again
        await new Promise((resolve) => setTimeout(resolve, Math.random() * 50));
      }
    }
    throw new ConflictException(
      'Many members are borrowing this book right now. Please try again.',
    );
  }

  // One try at borrowing: all checks and the insert in one transaction.
  private borrow(memberId: number, bookId: number) {
    // Serializable (SPEC LOAN-3): if two members take the last copy at the
    // same time, one of the two transactions fails instead of both succeeding.
    return this.prisma.$transaction(
      async (tx) => {
        const book = await tx.book.findUnique({ where: { id: bookId } });
        if (!book) {
          throw new NotFoundException('Book not found.');
        }

        const now = new Date();
        const activeLoans = await tx.loan.findMany({
          where: { userId: memberId, returnedAt: null },
        });

        // BR-1
        if (activeLoans.some((loan) => loan.bookId === bookId)) {
          throw new BadRequestException('You already borrowed this book.');
        }
        // BR-2
        if (activeLoans.some((loan) => loan.dueDate < now)) {
          throw new BadRequestException(
            'Return your overdue books before borrowing a new one.',
          );
        }
        // BR-3
        if (activeLoans.length >= MAX_ACTIVE_LOANS) {
          throw new BadRequestException(
            `You can borrow at most ${MAX_ACTIVE_LOANS} books at a time.`,
          );
        }
        // BR-4
        const copiesOnLoan = await tx.loan.count({
          where: { bookId, returnedAt: null },
        });
        if (copiesOnLoan >= book.totalCopies) {
          throw new BadRequestException(
            'No copies of this book are available.',
          );
        }

        return tx.loan.create({
          data: {
            userId: memberId,
            bookId,
            borrowedAt: now,
            dueDate: dueDateFrom(now),
          },
          include: loanInclude,
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async returnLoan(id: number, currentUserId?: number) {
    const loan = await this.findOne(id, currentUserId);
    // BR-6
    if (loan.returnedAt) {
      throw new BadRequestException('This loan is already returned.');
    }
    const row = await this.prisma.loan.update({
      where: { id },
      data: { returnedAt: new Date() },
      include: loanInclude,
    });
    return toLoan(row);
  }

  // The user from the X-User-Id header must exist.
  private async findUser(id: number) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new UnauthorizedException('Unknown user in X-User-Id.');
    }
    return user;
  }
}
