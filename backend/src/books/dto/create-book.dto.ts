import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Genre } from '../../generated/prisma/enums';

export class CreateBookDto {
  @IsString()
  @Length(1, 200)
  title!: string;

  @IsString()
  @Length(1, 200)
  author!: string;

  @Matches(/^(\d{10}|\d{13})$/, { message: 'isbn must be 10 or 13 digits' })
  isbn!: string;

  @IsEnum(Genre)
  genre!: Genre;

  @IsInt()
  @Min(0)
  @Max(100)
  totalCopies!: number;

  @IsOptional()
  @IsInt()
  @Min(1450)
  @Max(new Date().getFullYear())
  publishedYear?: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;
}
