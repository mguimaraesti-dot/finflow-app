import { BadRequestException, Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import {
  adjustBalanceSchema,
  createAccountSchema,
  isValidMonth,
  updateAccountSchema,
  type AdjustBalanceInput,
  type CreateAccountInput,
  type UpdateAccountInput,
} from '@finflow/shared';
import { CurrentUser, type AuthUser } from '../common/auth.guard';
import { ZodPipe } from '../common/zod.pipe';
import { AccountsService } from './accounts.service';

const uuid = new ParseUUIDPipe({ version: '4' });

@Controller('workspaces/:workspaceId/accounts')
export class AccountsController {
  constructor(private readonly accounts: AccountsService) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Param('workspaceId', uuid) workspaceId: string,
    @Query('month') month?: string,
    @Query('archived') archived?: string,
  ) {
    if (month !== undefined && !isValidMonth(month)) throw new BadRequestException({ error: 'invalid_month', message: 'Use o formato AAAA-MM' });
    return this.accounts.list(user.userId, workspaceId, { month, archived: archived === '1' });
  }

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Param('workspaceId', uuid) workspaceId: string,
    @Body(new ZodPipe(createAccountSchema)) body: CreateAccountInput,
  ) {
    return this.accounts.create(user.userId, workspaceId, body);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('workspaceId', uuid) workspaceId: string,
    @Param('id', uuid) id: string,
    @Body(new ZodPipe(updateAccountSchema)) body: UpdateAccountInput,
  ) {
    return this.accounts.update(user.userId, workspaceId, id, body);
  }

  @HttpCode(200)
  @Post(':id/archive')
  archive(@CurrentUser() user: AuthUser, @Param('workspaceId', uuid) workspaceId: string, @Param('id', uuid) id: string) {
    return this.accounts.setArchived(user.userId, workspaceId, id, true);
  }

  @HttpCode(200)
  @Post(':id/unarchive')
  unarchive(@CurrentUser() user: AuthUser, @Param('workspaceId', uuid) workspaceId: string, @Param('id', uuid) id: string) {
    return this.accounts.setArchived(user.userId, workspaceId, id, false);
  }

  @Post(':id/adjust')
  adjust(
    @CurrentUser() user: AuthUser,
    @Param('workspaceId', uuid) workspaceId: string,
    @Param('id', uuid) id: string,
    @Body(new ZodPipe(adjustBalanceSchema)) body: AdjustBalanceInput,
  ) {
    return this.accounts.adjust(user.userId, workspaceId, id, body);
  }
}
