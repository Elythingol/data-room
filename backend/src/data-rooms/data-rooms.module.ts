import { Module } from '@nestjs/common';
import { DataRoomsService } from './data-rooms.service';
import { DataRoomsController } from './data-rooms.controller';
import { FoldersModule } from '../folders/folders.module';
import { SharingModule } from '../sharing/sharing.module';

@Module({
  imports: [FoldersModule, SharingModule],
  controllers: [DataRoomsController],
  providers: [DataRoomsService],
  exports: [DataRoomsService],
})
export class DataRoomsModule {}
