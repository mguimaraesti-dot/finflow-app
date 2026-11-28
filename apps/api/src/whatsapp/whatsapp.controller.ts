import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
  HttpCode,
  Logger,
  Patch,
  Post,
  Query,
  Req,
  ServiceUnavailableException,
  type RawBodyRequest,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request } from 'express';
import { z } from 'zod';
import { CurrentUser, Public, type AuthUser } from '../common/auth.guard';
import { ZodPipe } from '../common/zod.pipe';
import { WhatsappService, type WebhookPayload } from './whatsapp.service';

const destinationSchema = z.object({
  workspaceId: z.string().uuid(),
  accountId: z.string().uuid().nullable().default(null),
});
type Destination = z.infer<typeof destinationSchema>;

/** Conexão do WhatsApp da pessoa logada. */
@Controller('me/whatsapp')
export class WhatsappController {
  constructor(private readonly whatsapp: WhatsappService) {}

  @Get()
  status(@CurrentUser() user: AuthUser) {
    return this.whatsapp.status(user.userId);
  }

  @Get('messages')
  messages(@CurrentUser() user: AuthUser) {
    return this.whatsapp.history(user.userId);
  }

  @Post('meta-check')
  @HttpCode(200)
  metaCheck() {
    if (!this.whatsapp.enabled) throw new ServiceUnavailableException({ error: 'whatsapp_disabled', message: 'Integração com WhatsApp ainda não configurada' });
    return this.whatsapp.metaCheck();
  }

  @Post('code')
  code(@CurrentUser() user: AuthUser, @Body(new ZodPipe(destinationSchema)) body: Destination) {
    if (!this.whatsapp.enabled) throw new ServiceUnavailableException({ error: 'whatsapp_disabled', message: 'Integração com WhatsApp ainda não configurada' });
    return this.whatsapp.createCode(user.userId, body.workspaceId, body.accountId);
  }

  @Patch()
  update(@CurrentUser() user: AuthUser, @Body(new ZodPipe(destinationSchema)) body: Destination) {
    return this.whatsapp.updateDestination(user.userId, body.workspaceId, body.accountId);
  }

  @Delete()
  @HttpCode(204)
  async unlink(@CurrentUser() user: AuthUser) {
    await this.whatsapp.unlink(user.userId);
  }
}

/** Webhook chamado pela Meta. Público, mas toda chamada precisa da assinatura do app. */
@SkipThrottle()
@Controller('whatsapp/webhook')
export class WhatsappWebhookController {
  private readonly log = new Logger('WhatsApp');

  constructor(private readonly whatsapp: WhatsappService) {}

  @Public()
  @Get()
  verify(@Query('hub.mode') mode: string, @Query('hub.verify_token') token: string, @Query('hub.challenge') challenge: string) {
    const expected = this.whatsapp.verifyToken?.trim();
    const given = (token ?? '').trim();
    // Motivo no log para diagnosticar a configuração na Meta, sem expor o token (só o tamanho).
    const reason = !expected
      ? 'sem WHATSAPP_VERIFY_TOKEN'
      : mode !== 'subscribe'
        ? `hub.mode=${String(mode).slice(0, 20)}`
        : given !== expected
          ? `token diferente (recebido ${given.length} caracteres, configurado ${expected.length})`
          : !/^[\w-]{1,256}$/.test(challenge ?? '')
            ? 'hub.challenge em formato inesperado'
            : null;
    if (reason) {
      this.log.warn(`verificação do webhook recusada: ${reason}`);
      throw new ForbiddenException({ error: 'invalid_verify_token' });
    }
    return challenge;
  }

  @Public()
  @Post()
  @HttpCode(200)
  async receive(@Req() req: RawBodyRequest<Request>, @Headers('x-hub-signature-256') signature: string | undefined, @Body() body: WebhookPayload) {
    if (!this.whatsapp.enabled) {
      this.log.warn('webhook recebido com a integração desligada (faltam variáveis WHATSAPP_*)');
      throw new ServiceUnavailableException({ error: 'whatsapp_disabled' });
    }
    if (!this.whatsapp.validSignature(req.rawBody, signature)) {
      this.log.warn(`webhook recusado: assinatura ${signature ? 'não confere (confira WHATSAPP_APP_SECRET)' : 'ausente'}; corpo ${req.rawBody ? 'presente' : 'ausente'}`);
      throw new ForbiddenException({ error: 'invalid_signature' });
    }
    this.log.log('webhook recebido');
    // Responde só depois de processar: na Vercel a função termina junto com a resposta.
    await this.whatsapp.handle(body);
    return { received: true };
  }
}
