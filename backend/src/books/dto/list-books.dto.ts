import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional, IsString } from 'class-validator';
import { PageQueryDto } from '../../common/pagination';
import { Genre } from '../../generated/prisma/enums';

export class ListBooksDto extends PageQueryDto {
  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @IsEnum(Genre)
  genre?: Genre;

  // Query strings are always text: turn 'true' / 'false' into a boolean.
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  available?: boolean;
}
