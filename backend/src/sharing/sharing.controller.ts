import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SharingService } from './sharing.service';
import { ShareScopeDto } from './dto/share-scope.dto';
import { CreateUserSharesDto } from './dto/create-user-shares.dto';
import { CurrentUser, CurrentUserPayload } from '../auth/current-user.decorator';

@ApiTags('sharing')
@Controller('sharing')
export class SharingController {
  constructor(private readonly sharing: SharingService) {}

  @Get('state')
  getState(@Query() query: ShareScopeDto, @CurrentUser() user: CurrentUserPayload) {
    return this.sharing.getShareState(query.dataRoomId, query.scopeNodeId, user.id);
  }

  @Post('public-links')
  createPublicLink(@Body() dto: ShareScopeDto, @CurrentUser() user: CurrentUserPayload) {
    return this.sharing.createPublicLink(dto.dataRoomId, dto.scopeNodeId, user.id);
  }

  @Delete('public-links/:grantId')
  revokePublicLink(@Param('grantId') grantId: string, @CurrentUser() user: CurrentUserPayload) {
    return this.sharing.revokePublicLink(grantId, user.id);
  }

  @Post('user-shares')
  createUserShares(@Body() dto: CreateUserSharesDto, @CurrentUser() user: CurrentUserPayload) {
    return this.sharing.createUserShares(
      dto.dataRoomId,
      dto.scopeNodeId,
      dto.recipientEmails,
      user.id,
    );
  }

  @Delete('user-shares/:grantId')
  revokeUserShare(@Param('grantId') grantId: string, @CurrentUser() user: CurrentUserPayload) {
    return this.sharing.revokeUserShare(grantId, user.id);
  }

  @Get('make-private/impact')
  getMakePrivateImpact(@Query() query: ShareScopeDto, @CurrentUser() user: CurrentUserPayload) {
    return this.sharing.getMakePrivateImpact(query.dataRoomId, query.scopeNodeId, user.id);
  }

  @Post('make-private')
  makePrivate(@Body() dto: ShareScopeDto, @CurrentUser() user: CurrentUserPayload) {
    return this.sharing.makePrivate(dto.dataRoomId, dto.scopeNodeId, user.id);
  }

  @Get('mine')
  listSharedByMe(@CurrentUser() user: CurrentUserPayload) {
    return this.sharing.listSharedByMe(user.id);
  }

  @Get('shared-with-me')
  listSharedWithMe(@CurrentUser() user: CurrentUserPayload) {
    return this.sharing.listSharedWithMe(user.id);
  }
}
