import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, Length } from 'class-validator';

export class CreateFolderDto {
  @ApiProperty()
  @IsUUID()
  dataRoomId!: string;

  /** Omitted means the Data Room root. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  parentNodeId?: string;

  @ApiProperty()
  @IsString()
  @Length(1, 255)
  name!: string;
}
