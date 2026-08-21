import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { configValidationSchema } from './config.validation';
import { DatabaseModule } from '../database/database.module';
import { CommonModule } from '../common/common.module';
import { AuthModule } from '../auth/auth.module';
import { StorageModule } from '../storage/storage.module';
import { SharingModule } from '../sharing/sharing.module';
import { DataRoomsModule } from '../data-rooms/data-rooms.module';
import { FoldersModule } from '../folders/folders.module';
import { FilesModule } from '../files/files.module';
import { SearchModule } from '../search/search.module';
import { HealthModule } from '../health/health.module';
import { PublicController } from '../sharing/public.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validationSchema: configValidationSchema }),
    ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: 120 }] }),
    DatabaseModule,
    CommonModule,
    AuthModule,
    StorageModule,
    SharingModule,
    DataRoomsModule,
    FoldersModule,
    FilesModule,
    SearchModule,
    HealthModule,
  ],
  controllers: [PublicController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
