import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { FilesService } from './files.service';
import { CreateUploadSessionDto } from './dto/create-upload-session.dto';
import { RenameFileDto } from './dto/rename-file.dto';
import { MoveFileDto } from './dto/move-file.dto';
import { CurrentUser, CurrentUserPayload } from '../auth/current-user.decorator';

@ApiTags('files')
@Controller('files')
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Post('upload-sessions')
  createUploadSession(
    @Body() dto: CreateUploadSessionDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.files.createUploadSession(
      dto.dataRoomId,
      dto.parentNodeId ?? null,
      dto.fileName,
      dto.declaredSize,
      dto.declaredType,
      user.id,
    );
  }

  @Post('upload-sessions/:sessionId/complete')
  completeUpload(@Param('sessionId') sessionId: string, @CurrentUser() user: CurrentUserPayload) {
    return this.files.completeUpload(sessionId, user.id);
  }

  @Post('upload-sessions/:sessionId/cancel')
  @HttpCode(HttpStatus.NO_CONTENT)
  cancelUpload(@Param('sessionId') sessionId: string, @CurrentUser() user: CurrentUserPayload) {
    return this.files.cancelUpload(sessionId, user.id);
  }

  @Get(':fileId')
  getView(@Param('fileId') fileId: string, @CurrentUser() user: CurrentUserPayload) {
    return this.files.getFileView(fileId, { type: 'user', userId: user.id });
  }

  @Patch(':fileId')
  rename(
    @Param('fileId') fileId: string,
    @Body() dto: RenameFileDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.files.renameFile(fileId, dto.name, user.id);
  }

  @Patch(':fileId/move')
  move(
    @Param('fileId') fileId: string,
    @Body() dto: MoveFileDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.files.moveFile(fileId, dto.destinationParentNodeId ?? null, user.id);
  }

  @Delete(':fileId')
  delete(@Param('fileId') fileId: string, @CurrentUser() user: CurrentUserPayload) {
    return this.files.deleteFile(fileId, user.id);
  }
}
