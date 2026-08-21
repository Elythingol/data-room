import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

export class ShareScopeDto {
  @ApiPropertyOptional()
  @IsUUID()
  dataRoomId!: string;

  /** Omitted means the whole Data Room. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  scopeNodeId?: string;
}
