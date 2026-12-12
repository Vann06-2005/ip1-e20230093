import { IsOptional, IsString } from 'class-validator';
import { PageQueryDto } from '../../common/pagination';

export class ListUsersDto extends PageQueryDto {
  @IsOptional()
  @IsString()
  q?: string;
}
