import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '../generated/prisma/client';
import { skipFor, toPage } from '../common/pagination';
import { CreateBookDto } from './dto/create-book.dto';
import { ListBooksDto } from './dto/list-books.dto';
import { UpdateBookDto } from './dto/update-book.dto';

// Ask the database to also count the loans that are not returned yet.
const withActiveLoans = {
  _count: { select: { loans: { where: { returnedAt: null } } } },
} as const;

type BookRow = Prisma.BookGetPayload<{ include: typeof withActiveLoans }>;

// availableCopies is calculated, not stored (see docs/erd.md).
function toBook(row: BookRow) {
  return {
    id: row.id,
    title: row.title,
    author: row.author,
    isbn: row.isbn,
    genre: row.genre,
    publishedYear: row.publishedYear,
    description: row.description,
    totalCopies: row.totalCopies,
    availableCopies: row.totalCopies - row._count.loans,
  };
}

@Injectable()
export class BooksService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: ListBooksDto) {
    const where: Prisma.BookWhereInput = {};
    if (query.q) {
      where.OR = [
        { title: { contains: query.q, mode: 'insensitive' } },
        { author: { contains: query.q, mode: 'insensitive' } },
      ];
    }
    if (query.genre) {
      where.genre = query.genre;
    }

    if (query.available) {
      // availableCopies is not a column, so the database cannot filter on it:
      // load the matching books, keep the available ones, then cut the page.
      const rows = await this.prisma.book.findMany({
        where,
        include: withActiveLoans,
        orderBy: { title: 'asc' },
      });
      const books = rows.map(toBook).filter((b) => b.availableCopies > 0);
      const start = skipFor(query);
      return toPage(
        books.slice(start, start + query.pageSize),
        books.length,
        query,
      );
    }

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.book.findMany({
        where,
        include: withActiveLoans,
        orderBy: { title: 'asc' },
        skip: skipFor(query),
        take: query.pageSize,
      }),
      this.prisma.book.count({ where }),
    ]);
    return toPage(rows.map(toBook), total, query);
  }

  async findOne(id: number) {
    const row = await this.prisma.book.findUnique({
      where: { id },
      include: withActiveLoans,
    });
    if (!row) {
      throw new NotFoundException('Book not found.');
    }
    return toBook(row);
  }

  async create(dto: CreateBookDto) {
    await this.checkIsbnIsFree(dto.isbn);
    const row = await this.prisma.book.create({
      data: dto,
      include: withActiveLoans,
    });
    return toBook(row);
  }

  async update(id: number, dto: UpdateBookDto) {
    const book = await this.findOne(id);

    if (dto.isbn !== undefined && dto.isbn !== book.isbn) {
      await this.checkIsbnIsFree(dto.isbn);
    }
    // BR-8: copies on loan = total - available
    const onLoan = book.totalCopies - book.availableCopies;
    if (dto.totalCopies !== undefined && dto.totalCopies < onLoan) {
      throw new BadRequestException(
        'Total copies cannot be less than the copies on loan.',
      );
    }

    const row = await this.prisma.book.update({
      where: { id },
      data: dto,
      include: withActiveLoans,
    });
    return toBook(row);
  }

  async remove(id: number) {
    const book = await this.findOne(id);
    // BR-9
    if (book.availableCopies < book.totalCopies) {
      throw new BadRequestException(
        'This book has active loans and cannot be deleted.',
      );
    }
    await this.prisma.book.delete({ where: { id } });
  }

  // BR-7
  private async checkIsbnIsFree(isbn: string) {
    const existing = await this.prisma.book.findUnique({ where: { isbn } });
    if (existing) {
      throw new BadRequestException('A book with this ISBN already exists.');
    }
  }
}
