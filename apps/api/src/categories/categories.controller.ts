import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { createCategorySchema, updateCategorySchema, type CreateCategoryInput, type UpdateCategoryInput } from '@finflow/shared';
import { CurrentUser, type AuthUser } from '../common/auth.guard';
import { ZodPipe } from '../common/zod.pipe';
import { CategoriesService } from './categories.service';

const uuid = new ParseUUIDPipe({ version: '4' });

@Controller('workspaces/:workspaceId/categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Param('workspaceId', uuid) workspaceId: string, @Query('archived') archived?: string) {
    return this.categories.list(user.userId, workspaceId, { archived: archived === '1' });
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Param('workspaceId', uuid) workspaceId: string, @Body(new ZodPipe(createCategorySchema)) body: CreateCategoryInput) {
    return this.categories.create(user.userId, workspaceId, body);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('workspaceId', uuid) workspaceId: string,
    @Param('id', uuid) id: string,
    @Body(new ZodPipe(updateCategorySchema)) body: UpdateCategoryInput,
  ) {
    return this.categories.update(user.userId, workspaceId, id, body);
  }

  @Post(':id/archive')
  @HttpCode(200)
  archive(@CurrentUser() user: AuthUser, @Param('workspaceId', uuid) workspaceId: string, @Param('id', uuid) id: string) {
    return this.categories.setArchived(user.userId, workspaceId, id, true);
  }

  @Post(':id/unarchive')
  @HttpCode(200)
  unarchive(@CurrentUser() user: AuthUser, @Param('workspaceId', uuid) workspaceId: string, @Param('id', uuid) id: string) {
    return this.categories.setArchived(user.userId, workspaceId, id, false);
  }
}
