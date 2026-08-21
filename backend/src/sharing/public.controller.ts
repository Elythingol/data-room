import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/public.decorator';
import { SharingService } from './sharing.service';
import { FoldersService } from '../folders/folders.service';
import { FilesService } from '../files/files.service';

/**
 * Unauthenticated public-link routes. Never exposes the owner application
 * shell, global search, or mutation controls — read-only, scope-confined.
 */
@ApiTags('public')
@Controller('public')
export class PublicController {
  constructor(
    private readonly sharing: SharingService,
    private readonly folders: FoldersService,
    private readonly files: FilesService,
  ) {}

  @Public()
  @Get(':token')
  resolve(@Param('token') token: string) {
    return this.sharing.resolvePublicToken(token);
  }

  @Public()
  @Get(':token/root')
  async browseRoot(@Param('token') token: string, @Query('cursor') cursor?: string) {
    const resolved = await this.sharing.resolvePublicToken(token);
    return this.folders.listChildren(null, cursor, { type: 'public', token }, resolved.dataRoomId);
  }

  @Public()
  @Get(':token/folders/:nodeId')
  browseFolder(@Param('token') token: string, @Param('nodeId') nodeId: string) {
    return this.folders.getFolderDetail(nodeId, { type: 'public', token });
  }

  @Public()
  @Get(':token/folders/:nodeId/children')
  listFolderChildren(
    @Param('token') token: string,
    @Param('nodeId') nodeId: string,
    @Query('cursor') cursor?: string,
  ) {
    return this.folders.listChildren(nodeId, cursor, { type: 'public', token });
  }

  @Public()
  @Get(':token/files/:nodeId')
  viewFile(@Param('token') token: string, @Param('nodeId') nodeId: string) {
    return this.files.getFileView(nodeId, { type: 'public', token });
  }
}
