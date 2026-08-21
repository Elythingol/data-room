import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Length,
  Max,
} from 'class-validator';
import { MAX_FILE_SIZE_BYTES } from '../../common/constants';

export class CreateUploadSessionDto {
  @ApiProperty()
  @IsUUID()
  dataRoomId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  parentNodeId?: string;

  @ApiProperty()
  @IsString()
  @Length(1, 255)
  fileName!: string;

  @ApiProperty()
  @IsInt()
  @IsPositive()
  @Max(MAX_FILE_SIZE_BYTES)
  declaredSize!: number;

  @ApiProperty()
  @IsIn(['application/pdf'])
  declaredType!: string;
}
