import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type, Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsDateString,
  IsInt,
  IsNumber,
  IsString,
  Matches,
  IsUUID,
  IsArray,
  ArrayUnique,
  ArrayMaxSize,
  ArrayMinSize,
  IsOptional,
  ValidateNested,
  Min,
  Max,
  MaxLength,
  Length,
  Equals,
} from 'class-validator';
import { applyDecorators } from '@nestjs/common';
const text = (max: number, min = 1) =>
  applyDecorators(
    ApiProperty({ maxLength: max, minLength: min }),
    Transform(({ value }) =>
      typeof value === 'string' ? value.trim() : value,
    ),
    IsString(),
    Length(min, max),
  );
const ids = (max: number) =>
  applyDecorators(
    ApiProperty({ type: [String] }),
    IsArray(),
    ArrayMaxSize(max),
    ArrayUnique(),
    IsUUID('all', { each: true }),
  );
const slug = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export class StoreSlugDto {
  @text(100) @Matches(slug) slug!: string;
}
export class PlanSelection {
  @ApiProperty() @IsUUID() id!: string;
  @text(120) product!: string;
}
export class Faq {
  @text(150) question!: string;
  @text(500) answer!: string;
}
export class PublishDto extends StoreSlugDto {
  @text(90, 2) name!: string;
  @text(900, 12) description!: string;
  @text(140) hours!: string;
  @text(240) skip!: string;
  @text(240) pause!: string;
  @text(240) renewal!: string;
  @text(160) cuisines!: string;
  @ApiProperty() @IsBoolean() accepting!: boolean;
  @ApiProperty() @IsUUID() localityId!: string;
  @ids(50) @ArrayMinSize(1) areas!: string[];
  @ApiProperty() @IsNumber() @Min(-90) @Max(90) latitude!: number;
  @ApiProperty() @IsNumber() @Min(-180) @Max(180) longitude!: number;
  @ApiProperty() @IsInt() @Min(100) @Max(200000) radiusMeters!: number;
  @ApiProperty({ type: [String] })
  @ArrayUnique()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(4)
  @IsIn(['Cash', 'UPI', 'Bank transfer', 'Card'], { each: true })
  paymentOptions!: string[];
  @ApiPropertyOptional() @IsOptional() @IsUUID() cover?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() logo?: string;
  @ids(6) gallery!: string[];
  @ids(40) menuIds!: string[];
  @ApiProperty({ type: [PlanSelection] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => PlanSelection)
  plans!: PlanSelection[];
  @ApiProperty({ type: [Faq] })
  @IsArray()
  @ArrayMaxSize(8)
  @ValidateNested({ each: true })
  @Type(() => Faq)
  faqs!: Faq[];
  @ApiProperty() @Equals(true) approved!: boolean;
}
export class SubscribeDto {
  @ApiProperty() @IsUUID() planId!: string;
  @text(100) @Matches(slug) city!: string;
  @text(100) @Matches(slug) area!: string;
  @text(350, 5) address!: string;
  @text(32) payment!: string;
  @ApiProperty()
  @Matches(/^\d{4}-\d\d-\d\d$/)
  @IsDateString({ strict: true })
  startDate!: string;
  @ApiProperty({ type: [Number] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  @ArrayUnique()
  weekdays!: number[];
  @ApiProperty() @IsDateString({ strict: true }) revision!: string;
  @ApiProperty() @Matches(/^\d{1,14}(\.\d{1,2})?$/) price!: string;
  @ApiProperty() @Equals(true) confirmed!: boolean;
}
export class DecisionDto {
  @ApiProperty({ enum: ['APPROVE', 'REJECT'] })
  @IsIn(['APPROVE', 'REJECT'])
  decision!: 'APPROVE' | 'REJECT';
}
