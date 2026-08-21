import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { toNameKey } from '../common/name-key.util';

@Injectable()
export class BootstrapService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Upserts the local app_user profile from verified Supabase claims. Runs on
   * every authenticated request so every FK to app_users stays valid; it is a
   * single indexed upsert and intentionally does not touch Data Room bootstrap
   * (see DataRoomsService.getOrCreateDefault for that).
   */
  async ensureProfile(userId: string, email: string): Promise<void> {
    const emailKey = toNameKey(email);
    await this.prisma.appUser.upsert({
      where: { id: userId },
      create: { id: userId, email, emailKey },
      update: email ? { email, emailKey } : {},
    });
  }
}
