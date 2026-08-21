import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

export class MoveFileDto {
  /** Omitted means the Data Room root. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  destinationParentNodeId?: string;
}
