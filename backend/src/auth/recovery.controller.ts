import { Body, Controller, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from './public.decorator';
import { CurrentUser, CurrentUserPayload } from './current-user.decorator';
import { RecoveryService } from './recovery.service';
import { RequestRecoveryDto } from './dto/request-recovery.dto';

@ApiTags('auth')
@Controller('auth/password-recovery-requests')
export class RecoveryController {
  constructor(private readonly recoveryService: RecoveryService) {}

  @Public()
  @Throttle({ default: { limit: 3, ttl: 10 * 60 * 1000 } })
  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  async requestRecovery(@Body() dto: RequestRecoveryDto): Promise<{ accepted: true }> {
    await this.recoveryService.requestRecovery(dto.email);
    // Always the same response, regardless of whether the email is registered.
    return { accepted: true };
  }

  @Post(':requestId/complete')
  @HttpCode(HttpStatus.NO_CONTENT)
  async completeRecovery(
    @Param('requestId') requestId: string,
    @CurrentUser() user: CurrentUserPayload,
  ): Promise<void> {
    await this.recoveryService.completeRecovery(requestId, user.id);
  }
}
