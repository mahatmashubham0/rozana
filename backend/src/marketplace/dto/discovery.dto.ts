import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  Matches,
} from 'class-validator';

const slug = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export class ShopPathDto {
  @ApiProperty() @MaxLength(100) @Matches(slug) category!: string;
  @ApiProperty() @MaxLength(100) @Matches(slug) city!: string;
  @ApiProperty() @MaxLength(100) @Matches(slug) area!: string;
  @ApiProperty() @MaxLength(100) @Matches(slug) slug!: string;
}
const sorts = ['nearest', 'price', 'rating', 'popular', 'name'];
export class BrowseDto {
  @ApiPropertyOptional({
    description: 'City-wide service coverage, independent of kitchen address.',
  })
  @IsOptional()
  @MaxLength(100)
  @Matches(slug)
  serviceCity?: string;
  @ApiPropertyOptional({
    enum: ['1'],
    description: 'Exclude demonstration vendors even during development.',
  })
  @IsOptional()
  @IsIn(['1'])
  organic?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @MaxLength(100)
  @Matches(slug)
  category?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @MaxLength(100)
  @Matches(slug)
  city?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @MaxLength(100)
  @Matches(slug)
  area?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) q?: string;
  @ApiPropertyOptional({ enum: ['VEG', 'NON_VEG', 'CUSTOM'] })
  @IsOptional()
  @IsIn(['VEG', 'NON_VEG', 'CUSTOM'])
  diet?: 'VEG' | 'NON_VEG' | 'CUSTOM';
  @ApiPropertyOptional({ enum: ['breakfast', 'lunch', 'dinner'] })
  @IsOptional()
  @IsIn(['breakfast', 'lunch', 'dinner'])
  slot?: string;
  @ApiPropertyOptional({ enum: ['DAILY', 'WEEKLY', 'MONTHLY', 'CUSTOM'] })
  @IsOptional()
  @IsIn(['DAILY', 'WEEKLY', 'MONTHLY', 'CUSTOM'])
  cadence?: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'CUSTOM';
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{1,7}(\.\d{1,2})?$/)
  min?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{1,7}(\.\d{1,2})?$/)
  max?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^(?:[1-9]\d?|1\d\d|200)$/)
  km?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^(?:[1-4](?:\.5)?|5)$/)
  rating?: string;
  @ApiPropertyOptional({ enum: sorts })
  @IsOptional()
  @IsIn(sorts)
  sort?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^[1-9]\d{0,3}$/) page?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^([1-9]|1\d|2[0-4])$/)
  limit?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['1']) featured?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[a-z0-9-]{1,100}(,[a-z0-9-]{1,100}){0,5}$/)
  slugs?: string;
}
export class IndexDto {
  @ApiPropertyOptional()
  @IsOptional()
  @MaxLength(100)
  @Matches(slug)
  after?: string;
}
export class PlacesDto {
  @ApiProperty()
  @MaxLength(100)
  @Matches(slug)
  category!: string;
}
