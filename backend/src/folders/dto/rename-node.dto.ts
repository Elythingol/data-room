import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

export class RenameNodeDto {
  @ApiProperty()
  @IsString()
  @Length(1, 255)
  name!: string;
}
