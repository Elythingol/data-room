import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

export class SearchQueryDto {
  @ApiProperty()
  @IsString()
  @Length(1, 200)
  q!: string;
}
