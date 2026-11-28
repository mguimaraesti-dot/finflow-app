import { Inject, Injectable, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import { createAppClient, PrismaClient, withUser, type Tx } from '@finflow/db';
import { APP_CONFIG, type AppConfig } from '../config';

export interface DbRoleCheck {
  role: string;
  safe: boolean;
  reason?: string;
}

@Injectable()
export class PrismaService implements OnModuleDestroy {
  readonly client: PrismaClient;
  private roleCheck?: Promise<DbRoleCheck>;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {
    this.client = createAppClient(config.DATABASE_URL_APP);
  }

  /**
   * Confere uma vez por instância que a API conecta com um papel sujeito ao RLS: membro de
   * finflow_app, sem BYPASSRLS e sem superusuário. Um papel administrativo (como `postgres`)
   * desligaria o isolamento entre pessoas sem nenhum erro aparente.
   */
  dbRole(): Promise<DbRoleCheck> {
    this.roleCheck ??= this.client
      .$queryRaw<{ role: string; bypass: boolean; superuser: boolean; member: boolean }[]>`
        SELECT current_user AS role, r.rolbypassrls AS bypass, r.rolsuper AS superuser,
               pg_has_role(current_user, 'finflow_app', 'MEMBER') AS member
        FROM pg_roles r WHERE r.rolname = current_user`
      .then(([r]) => {
        const reason = !r ? 'role_not_found' : r.superuser ? 'superuser' : r.bypass ? 'bypassrls' : !r.member ? 'not_finflow_app' : undefined;
        if (reason) console.error(`[db] papel inseguro para a API: ${r?.role ?? '?'} (${reason}). O isolamento por RLS não vale com ele.`);
        return { role: r?.role ?? '?', safe: !reason, reason };
      })
      .catch((e) => {
        this.roleCheck = undefined;
        throw e;
      });
    return this.roleCheck;
  }

  /** Executa em transação com o usuário definido para o Row-Level Security. */
  async asUser<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
    if (this.config.DB_ROLE_GUARD === 'enforce' && !(await this.dbRole()).safe) {
      throw new ServiceUnavailableException({ error: 'unsafe_db_role', message: 'Serviço temporariamente indisponível' });
    }
    return withUser(this.client, userId, fn);
  }

  async onModuleDestroy() {
    await this.client.$disconnect();
  }
}
