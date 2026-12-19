import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import {
  IsArray,
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsInt,
  IsIn,
  IsString,
  IsUUID,
  IsOptional,
  IsBoolean,
  Length,
  MaxLength,
  ValidateNested,
  IsDateString,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { DeliveryDto } from '../../subscriptions/dto';
export class RunQuery {
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d\d-\d\d$/)
  date?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() customerId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() routeId?: string;
  @ApiPropertyOptional() @IsOptional() @MaxLength(100) q?: string;
  @ApiPropertyOptional() @IsOptional() @MaxLength(100) area?: string;
  @ApiPropertyOptional() @IsOptional() @MaxLength(60) slot?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['PENDING', 'SCHEDULED', 'DELIVERED', 'FAILED', 'SKIPPED', 'CANCELLED'])
  status?: string;
  @ApiPropertyOptional() @IsIn(['area', 'name', 'slot', 'route']) sort = 'slot';
  @ApiPropertyOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @ApiPropertyOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit =
    20;
}
export const actions = [
  'DELIVERED',
  'FAILED',
  'CANCELLED',
  'SKIPPED',
  'REOPEN',
  'REVERSE',
] as const;
export class Mark extends OmitType(DeliveryDto, [
  'status',
  'approveExtra',
  'overrideLimit',
] as const) {
  @ApiProperty() @IsUUID() occurrenceId!: string;
  @ApiProperty({ enum: actions })
  @IsIn(actions)
  status!: (typeof actions)[number];
}
export class Batch {
  @ApiProperty({ type: [Mark] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ArrayUnique((o: Mark) => o?.occurrenceId)
  @Type(() => Mark)
  @ValidateNested({ each: true })
  items!: Mark[];
}
export class RouteDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() id?: string;
  @ApiProperty()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(2, 80)
  name!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  area?: string;
  @ApiProperty()
  @IsArray()
  @ArrayMaxSize(300)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  customerIds!: string[];
  @ApiPropertyOptional() @IsOptional() @IsBoolean() archive?: boolean;
}
