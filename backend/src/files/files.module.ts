import { Module } from '@nestjs/common';
import { FilesService } from './files.service';
import { FilesController } from './files.controller';
import { SharingModule } from '../sharing/sharing.module';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [SharingModule, StorageModule],
  controllers: [FilesController],
  providers: [FilesService],
  exports: [FilesService],
})
export class FilesModule {}
