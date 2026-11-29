import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { copyBudgetsSchema, isValidMonth, setBudgetSchema, type CopyBudgetsInput, type SetBudgetInput } from '@finflow/shared';
import { CurrentUser, type AuthUser } from '../common/auth.guard';
import { ZodPipe } from '../common/zod.pipe';
import { BudgetsService } from './budgets.service';

const uuid = new ParseUUIDPipe({ version: '4' });

function month(value?: string) {
  if (!value || !isValidMonth(value)) throw new BadRequestException({ error: 'invalid_month', message: 'Use o formato AAAA-MM' });
  return value;
}

@Controller('workspaces/:workspaceId/budgets')
export class BudgetsController {
  constructor(private readonly budgets: BudgetsService) {}

  @Get()
  get(@CurrentUser() user: AuthUser, @Param('workspaceId', uuid) workspaceId: string, @Query('month') m?: string) {
    return this.budgets.get(user.userId, workspaceId, month(m));
  }

  @Post('copy')
  @HttpCode(200)
  copy(@CurrentUser() user: AuthUser, @Param('workspaceId', uuid) workspaceId: string, @Body(new ZodPipe(copyBudgetsSchema)) body: CopyBudgetsInput) {
    return this.budgets.copy(user.userId, workspaceId, body);
  }

  @Put(':categoryId')
  set(
    @CurrentUser() user: AuthUser,
    @Param('workspaceId', uuid) workspaceId: string,
    @Param('categoryId', uuid) categoryId: string,
    @Body(new ZodPipe(setBudgetSchema)) body: SetBudgetInput,
  ) {
    return this.budgets.set(user.userId, workspaceId, categoryId, body);
  }

  @Delete(':categoryId')
  remove(@CurrentUser() user: AuthUser, @Param('workspaceId', uuid) workspaceId: string, @Param('categoryId', uuid) categoryId: string, @Query('month') m?: string) {
    return this.budgets.remove(user.userId, workspaceId, categoryId, month(m));
  }
}
