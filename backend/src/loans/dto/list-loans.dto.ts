import { IsIn, IsOptional, IsString } from 'class-validator';
import { PageQueryDto } from '../../common/pagination';
import type { LoanStatus } from '../loan-rules';

export class ListLoansDto extends PageQueryDto {
  @IsOptional()
  @IsIn(['ACTIVE', 'OVERDUE', 'RETURNED'])
  status?: LoanStatus;

  @IsOptional()
  @IsString()
  q?: string;
}
