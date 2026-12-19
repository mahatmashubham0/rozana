import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNumber,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
export class LocationSearchDto {
  @ApiPropertyOptional({
    description: 'City, neighbourhood or six-digit PIN prefix',
    example: 'Vijay Nagar',
  })
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @MaxLength(80)
  q?: string;
}
export class CoordinatesDto {
  @ApiProperty({ example: 22.7567 })
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude!: number;
  @ApiProperty({ example: 75.8969 })
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude!: number;
}
