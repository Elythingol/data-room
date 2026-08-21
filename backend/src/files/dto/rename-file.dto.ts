import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

export class RenameFileDto {
  @ApiProperty()
  @IsString()
  @Length(1, 255)
  name!: string;
}
