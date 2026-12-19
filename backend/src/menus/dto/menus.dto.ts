import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { MealPreference } from '@prisma/client';

const trim = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
const optional = () => ValidateIf((_, v) => v !== undefined);
const nullable = () => ValidateIf((_, v) => v !== undefined && v !== null);

export class MenuItemInputDto {
  @ApiProperty({ example: 'Paneer Butter Masala & 4 Rotis' })
  @trim()
  @IsString()
  @Length(1, 120)
  name!: string;

  @ApiPropertyOptional({ example: 'Served with dal tadka and jeera rice' })
  @nullable()
  @trim()
  @IsString()
  @MaxLength(300)
  description?: string | null;

  @ApiPropertyOptional({ enum: MealPreference, default: MealPreference.VEG })
  @optional()
  @IsEnum(MealPreference)
  preference: MealPreference = MealPreference.VEG;

  @ApiPropertyOptional({ example: 'Jain', nullable: true })
  @nullable()
  @trim()
  @IsString()
  @Length(1, 60)
  customLabel?: string | null;
}

class BaseMenuDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @optional()
  @IsUUID()
  slotId?: string;

  @ApiPropertyOptional({ example: 'Lunch' })
  @optional()
  @trim()
  @IsString()
  @Length(2, 50)
  slotName?: string;

  @ApiProperty({ example: 'Homestyle Tuesday Lunch' })
  @trim()
  @IsString()
  @Length(2, 100)
  name!: string;

  @ApiProperty({ type: [MenuItemInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => MenuItemInputDto)
  items!: MenuItemInputDto[];
}

export class SaveDailyMenuDto extends BaseMenuDto {
  @ApiProperty({ format: 'date', example: '2026-12-16' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  serviceDate!: string;
}

export class SaveWeeklyMenuDto extends BaseMenuDto {
  @ApiProperty({ minimum: 1, maximum: 7, example: 1 })
  @IsInt()
  @Min(1)
  @Max(7)
  weekday!: number;
}

export class QueryDailyMenuDto {
  @ApiPropertyOptional({ format: 'date' })
  @optional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  date?: string;

  @ApiPropertyOptional({ enum: MealPreference })
  @optional()
  @IsEnum(MealPreference)
  preference?: MealPreference;
}

export class ApplyWeeklyMenuDto {
  @ApiProperty({ format: 'date' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  fromDate!: string;

  @ApiProperty({ format: 'date' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  toDate!: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  overwrite = false;
}

