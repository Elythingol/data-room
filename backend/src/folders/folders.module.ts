import { Module } from '@nestjs/common';
import { FoldersService } from './folders.service';
import { FoldersController } from './folders.controller';
import { SharingModule } from '../sharing/sharing.module';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [SharingModule, StorageModule],
  controllers: [FoldersController],
  providers: [FoldersService],
  exports: [FoldersService],
})
export class FoldersModule {}
