import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Tx } from '@finflow/db';
import type { CreateCategoryInput, UpdateCategoryInput } from '@finflow/shared';
import { AuditService } from '../common/audit.service';
import { PrismaService } from '../common/prisma.service';
import { requireWorkspace, requireWriter } from '../workspaces/workspaces.service';

const select = { id: true, name: true, kind: true, icon: true, color: true, parentId: true, archivedAt: true } as const;

function normalized(s: string) {
  return s.trim().toLocaleLowerCase('pt-BR').normalize('NFD').replace(/\p{Diacritic}/gu, '');
}

/** Categorias e subcategorias (um nível) de um espaço. Nada é apagado: só arquivado. */
@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  list(userId: string, workspaceId: string, opts: { archived?: boolean } = {}) {
    return this.prisma.asUser(userId, async (tx) => {
      await requireWorkspace(tx, workspaceId);
      const rows = await tx.category.findMany({
        where: { workspaceId, ...(opts.archived ? {} : { archivedAt: null }) },
        select,
        orderBy: [{ kind: 'asc' }, { name: 'asc' }],
      });
      // Quantos lançamentos usam cada categoria (ajuda a decidir antes de arquivar).
      const usage = await tx.transaction.groupBy({ by: ['categoryId'], where: { workspaceId, deletedAt: null, categoryId: { not: null } }, _count: true });
      const used = new Map(usage.map((u) => [u.categoryId, u._count]));
      return rows.map(({ archivedAt, ...c }) => ({ ...c, archived: archivedAt !== null, uses: used.get(c.id) ?? 0 }));
    });
  }

  private async find(tx: Tx, workspaceId: string, id: string) {
    const c = await tx.category.findFirst({ where: { id, workspaceId }, select });
    if (!c) throw new NotFoundException({ error: 'not_found', message: 'Categoria não encontrada' });
    return c;
  }

  /** Mãe precisa ser do mesmo tipo, ativa e de primeiro nível. */
  private async checkParent(tx: Tx, workspaceId: string, parentId: string | null, kind: string, selfId?: string) {
    if (!parentId) return null;
    if (parentId === selfId) throw new BadRequestException({ error: 'invalid_parent', message: 'A categoria não pode ser mãe dela mesma' });
    const parent = await tx.category.findFirst({ where: { id: parentId, workspaceId, archivedAt: null }, select });
    if (!parent) throw new BadRequestException({ error: 'invalid_parent', message: 'Categoria-mãe não encontrada' });
    if (parent.kind !== kind) throw new BadRequestException({ error: 'invalid_parent', message: 'A categoria-mãe precisa ser do mesmo tipo' });
    if (parent.parentId) throw new BadRequestException({ error: 'invalid_parent', message: 'Subcategoria não pode ter subcategorias' });
    return parent;
  }

  private async checkName(tx: Tx, workspaceId: string, name: string, kind: string, parentId: string | null, selfId?: string) {
    const siblings = await tx.category.findMany({ where: { workspaceId, kind: kind as 'expense', parentId, archivedAt: null }, select: { id: true, name: true } });
    if (siblings.some((s) => s.id !== selfId && normalized(s.name) === normalized(name))) {
      throw new ConflictException({ error: 'duplicate_name', message: 'Já existe uma categoria com esse nome aqui' });
    }
  }

  create(userId: string, workspaceId: string, input: CreateCategoryInput) {
    return this.prisma.asUser(userId, async (tx) => {
      await requireWriter(tx, workspaceId);
      const parent = await this.checkParent(tx, workspaceId, input.parentId, input.kind);
      await this.checkName(tx, workspaceId, input.name, input.kind, input.parentId);
      const created = await tx.category.create({
        data: { workspaceId, name: input.name.trim(), kind: input.kind, icon: input.icon, color: input.color ?? parent?.color ?? null, parentId: input.parentId },
        select,
      });
      await this.audit.log(tx, { actorId: userId, workspaceId, entity: 'category', entityId: created.id, action: 'create', after: created });
      return created;
    });
  }

  update(userId: string, workspaceId: string, id: string, input: UpdateCategoryInput) {
    return this.prisma.asUser(userId, async (tx) => {
      await requireWriter(tx, workspaceId);
      const before = await this.find(tx, workspaceId, id);
      const parentId = input.parentId === undefined ? before.parentId : input.parentId;
      if (parentId !== before.parentId) {
        if (parentId) {
          const children = await tx.category.count({ where: { workspaceId, parentId: id, archivedAt: null } });
          if (children > 0) throw new BadRequestException({ error: 'has_children', message: 'Uma categoria com subcategorias não pode virar subcategoria' });
        }
        await this.checkParent(tx, workspaceId, parentId, before.kind, id);
      }
      const name = input.name ?? before.name;
      if (input.name !== undefined || parentId !== before.parentId) await this.checkName(tx, workspaceId, name, before.kind, parentId, id);
      const after = await tx.category.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(input.icon !== undefined ? { icon: input.icon } : {}),
          ...(input.color !== undefined ? { color: input.color } : {}),
          parentId,
        },
        select,
      });
      await this.audit.log(tx, { actorId: userId, workspaceId, entity: 'category', entityId: id, action: 'update', before, after });
      return after;
    });
  }

  /** Arquivar some das listas de escolha; lançamentos antigos mantêm a categoria. Leva as subcategorias junto. */
  setArchived(userId: string, workspaceId: string, id: string, archived: boolean) {
    return this.prisma.asUser(userId, async (tx) => {
      await requireWriter(tx, workspaceId);
      const c = await this.find(tx, workspaceId, id);
      const now = archived ? new Date() : null;
      await tx.category.update({ where: { id }, data: { archivedAt: now } });
      if (archived) {
        await tx.category.updateMany({ where: { workspaceId, parentId: id, archivedAt: null }, data: { archivedAt: now } });
      } else if (c.parentId) {
        // Reativar uma subcategoria reativa a mãe, senão ela ficaria escondida.
        await tx.category.updateMany({ where: { id: c.parentId, workspaceId }, data: { archivedAt: null } });
      }
      await this.audit.log(tx, { actorId: userId, workspaceId, entity: 'category', entityId: id, action: archived ? 'archive' : 'unarchive' });
      return { ok: true };
    });
  }
}
