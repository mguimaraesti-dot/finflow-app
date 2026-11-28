import { Controller, Get } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';

/** Catálogo de instituições financeiras (o mesmo para todo mundo). */
@Controller('institutions')
export class InstitutionsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  list() {
    return this.prisma.client.institution.findMany({
      select: { id: true, name: true, code: true, color: true },
      orderBy: { name: 'asc' },
    });
  }
}
