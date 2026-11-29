import { BadRequestException, Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { reportRangeSchema, type ReportRange } from '@finflow/shared';
import { CurrentUser, type AuthUser } from '../common/auth.guard';
import { ReportsService } from './reports.service';

const uuid = new ParseUUIDPipe({ version: '4' });

function range(from?: string, to?: string): ReportRange {
  const parsed = reportRangeSchema.safeParse({ from, to });
  if (!parsed.success) throw new BadRequestException({ error: 'invalid_range', message: parsed.error.issues[0]?.message ?? 'Período inválido' });
  return parsed.data;
}

@Controller('workspaces/:workspaceId/reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('monthly')
  monthly(@CurrentUser() user: AuthUser, @Param('workspaceId', uuid) workspaceId: string, @Query('from') from?: string, @Query('to') to?: string) {
    return this.reports.monthly(user.userId, workspaceId, range(from, to));
  }

  @Get('categories')
  categories(
    @CurrentUser() user: AuthUser,
    @Param('workspaceId', uuid) workspaceId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('kind') kind?: string,
  ) {
    return this.reports.categories(user.userId, workspaceId, range(from, to), kind === 'income' ? 'income' : 'expense');
  }
}
