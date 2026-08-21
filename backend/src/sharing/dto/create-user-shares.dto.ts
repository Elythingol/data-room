import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsEmail,
  IsOptional,
  IsUUID,
} from 'class-validator';

export class CreateUserSharesDto {
  @ApiProperty()
  @IsUUID()
  dataRoomId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  scopeNodeId?: string;

  @ApiProperty({ type: [String] })
  @ArrayMinSize(1)
  @ArrayMaxSize(25)
  @ArrayUnique()
  @IsEmail({}, { each: true })
  recipientEmails!: string[];
}
