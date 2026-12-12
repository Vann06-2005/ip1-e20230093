import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUserId } from '../common/current-user-id.decorator';
import { CreateLoanDto } from './dto/create-loan.dto';
import { ListLoansDto } from './dto/list-loans.dto';
import { LoansService } from './loans.service';

// No DELETE: loans are the library's history. Returning is the update.
@Controller('loans')
export class LoansController {
  constructor(private readonly loansService: LoansService) {}

  @Get()
  findAll(@Query() query: ListLoansDto, @CurrentUserId() userId?: number) {
    return this.loansService.findAll(query, userId);
  }

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUserId() userId?: number,
  ) {
    return this.loansService.findOne(id, userId);
  }

  @Post()
  create(@Body() dto: CreateLoanDto, @CurrentUserId() userId?: number) {
    return this.loansService.create(dto.bookId, userId);
  }

  @Patch(':id/return')
  returnLoan(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUserId() userId?: number,
  ) {
    return this.loansService.returnLoan(id, userId);
  }
}
