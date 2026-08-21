import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { FoldersService } from './folders.service';
import { CreateFolderDto } from './dto/create-folder.dto';
import { RenameNodeDto } from './dto/rename-node.dto';
import { ListChildrenQueryDto } from './dto/list-children-query.dto';
import { CurrentUser, CurrentUserPayload } from '../auth/current-user.decorator';

@ApiTags('folders')
@Controller('folders')
export class FoldersController {
  constructor(private readonly folders: FoldersService) {}

  @Post()
  create(@Body() dto: CreateFolderDto, @CurrentUser() user: CurrentUserPayload) {
    return this.folders.createFolder(dto.dataRoomId, dto.parentNodeId ?? null, dto.name, user.id);
  }

  @Get(':folderId')
  get(@Param('folderId') folderId: string, @CurrentUser() user: CurrentUserPayload) {
    return this.folders.getFolderDetail(folderId, { type: 'user', userId: user.id });
  }

  @Get(':folderId/children')
  listChildren(
    @Param('folderId') folderId: string,
    @Query() query: ListChildrenQueryDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.folders.listChildren(folderId, query.cursor, { type: 'user', userId: user.id });
  }

  @Patch(':folderId')
  rename(
    @Param('folderId') folderId: string,
    @Body() dto: RenameNodeDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.folders.renameFolder(folderId, dto.name, user.id);
  }

  @Get(':folderId/delete-impact')
  getDeleteImpact(@Param('folderId') folderId: string, @CurrentUser() user: CurrentUserPayload) {
    return this.folders.getDeleteImpact(folderId, user.id);
  }

  @Delete(':folderId')
  delete(@Param('folderId') folderId: string, @CurrentUser() user: CurrentUserPayload) {
    return this.folders.deleteFolder(folderId, user.id);
  }
}
