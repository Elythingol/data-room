import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { BootstrapService } from './bootstrap.service';
import { SupabaseAuthGuard } from './supabase-auth.guard';
import { RecoveryController } from './recovery.controller';
import { RecoveryService } from './recovery.service';

@Module({
  controllers: [RecoveryController],
  providers: [
    BootstrapService,
    RecoveryService,
    {
      provide: APP_GUARD,
      useClass: SupabaseAuthGuard,
    },
  ],
  exports: [BootstrapService],
})
export class AuthModule {}
