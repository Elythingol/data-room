import { Module } from '@nestjs/common';
import { AccessResolverService } from './access-resolver.service';
import { SharingService } from './sharing.service';
import { SharingController } from './sharing.controller';

@Module({
  controllers: [SharingController],
  providers: [AccessResolverService, SharingService],
  exports: [AccessResolverService, SharingService],
})
export class SharingModule {}
