import { Controller, Get } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';

// As mais usadas primeiro (como no seletor do Mobills); o resto em ordem alfabética.
const POPULAR = ['033', '260', '341', '001', '104', '237', '077', '336', '323', '380'];

/** Catálogo de instituições financeiras (o mesmo para todo mundo). */
@Controller('institutions')
export class InstitutionsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list() {
    const all = await this.prisma.client.institution.findMany({
      select: { id: true, name: true, code: true, color: true },
      orderBy: { name: 'asc' },
    });
    const rank = (code: string | null) => {
      const i = POPULAR.indexOf(code ?? '');
      return i === -1 ? POPULAR.length : i;
    };
    return all.sort((a, b) => rank(a.code) - rank(b.code) || a.name.localeCompare(b.name, 'pt-BR'));
  }
}
