import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { DataRoomsService } from './data-rooms.service';
import { FoldersService } from '../folders/folders.service';
import { CurrentUser, CurrentUserPayload } from '../auth/current-user.decorator';
import { ListChildrenQueryDto } from '../folders/dto/list-children-query.dto';

@ApiTags('data-rooms')
@Controller('data-rooms')
export class DataRoomsController {
  constructor(
    private readonly dataRooms: DataRoomsService,
    private readonly folders: FoldersService,
  ) {}

  /** Bootstraps (if needed) and returns the caller's single default Data Room. */
  @Get()
  async getDefault(@CurrentUser() user: CurrentUserPayload) {
    const dataRoom = await this.dataRooms.getOrCreateDefault(user.id);
    return [{ id: dataRoom.id, name: dataRoom.name, isDefault: dataRoom.isDefault }];
  }

  @Get(':dataRoomId/root')
  getRoot(@Param('dataRoomId') dataRoomId: string, @CurrentUser() user: CurrentUserPayload) {
    return this.dataRooms.getRootDetail(dataRoomId, { type: 'user', userId: user.id });
  }

  @Get(':dataRoomId/root/children')
  listRootChildren(
    @Param('dataRoomId') dataRoomId: string,
    @Query() query: ListChildrenQueryDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.folders.listChildren(
      null,
      query.cursor,
      { type: 'user', userId: user.id },
      dataRoomId,
    );
  }
}
