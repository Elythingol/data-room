import { ForbiddenException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Resend } from 'resend';
import { createHmac, randomUUID } from 'node:crypto';
import { PrismaService } from '../database/prisma.service';
import { SUPABASE_ADMIN_CLIENT } from '../common/supabase.tokens';
import { RecoveryStatus } from '@prisma/client';

@Injectable()
export class RecoveryService {
  private readonly logger = new Logger(RecoveryService.name);
  private readonly resend: Resend;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    @Inject(SUPABASE_ADMIN_CLIENT) private readonly supabaseAdmin: SupabaseClient,
  ) {
    this.resend = new Resend(this.config.getOrThrow<string>('RESEND_API_KEY'));
  }

  /**
   * Always resolves without error and without revealing whether the email is
   * registered. Failures are logged internally; the caller sees the same
   * generic accepted response either way.
   */
  async requestRecovery(email: string): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase();
    const emailHash = this.hashEmail(normalizedEmail);
    const requestId = randomUUID();
    const appBaseUrl = this.config.getOrThrow<string>('APP_BASE_URL');
    const redirectTo = `${appBaseUrl}/auth/recovery?requestId=${requestId}`;

    try {
      const { data, error } = await this.supabaseAdmin.auth.admin.generateLink({
        type: 'recovery',
        email: normalizedEmail,
        options: { redirectTo },
      });

      if (error || !data?.properties?.hashed_token || !data.user?.id) {
        this.logger.warn(`Recovery link generation did not succeed for a submitted address`);
        return;
      }

      const userId = data.user.id;
      const providerTokenHash = data.properties.hashed_token;
      const actionLink = data.properties.action_link;

      await this.prisma.$transaction([
        this.prisma.authRecoveryRequest.updateMany({
          where: { userId, status: RecoveryStatus.REQUESTED },
          data: { status: RecoveryStatus.SUPERSEDED, supersededAt: new Date() },
        }),
        this.prisma.authRecoveryRequest.create({
          data: {
            id: requestId,
            userId,
            emailHash,
            providerTokenHash,
            status: RecoveryStatus.REQUESTED,
          },
        }),
      ]);

      await this.resend.emails.send({
        from: this.config.getOrThrow<string>('MAIL_FROM'),
        to: normalizedEmail,
        subject: 'Reset your Data Room password',
        html: `<p>Use the link below to reset your Data Room password. This link expires soon and can be used once.</p><p><a href="${actionLink}">Reset password</a></p>`,
      });
    } catch (err) {
      // Delivery/generation failure never reaches the browser as a distinguishable state.
      this.logger.error(
        `Recovery request processing failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  hashEmail(normalizedEmail: string): string {
    return createHmac('sha256', this.config.getOrThrow<string>('SUPABASE_SECRET_KEY'))
      .update(normalizedEmail)
      .digest('hex');
  }

  /** Marks the audit record COMPLETED. Only the recovered Supabase user's own request may be completed. */
  async completeRecovery(requestId: string, userId: string): Promise<void> {
    const record = await this.prisma.authRecoveryRequest.findUnique({ where: { id: requestId } });
    if (!record) {
      throw new NotFoundException('Recovery request not found');
    }
    if (record.userId !== userId) {
      throw new ForbiddenException('Recovery request does not belong to this account');
    }
    await this.prisma.authRecoveryRequest.update({
      where: { id: requestId },
      data: { status: RecoveryStatus.COMPLETED, completedAt: new Date() },
    });
  }
}
