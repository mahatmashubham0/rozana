import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsString,
  Length,
  Matches,
  IsEmail,
  IsNumber,
  IsInt,
  Min,
  Max,
  MaxLength,
  IsIn,
  IsDateString,
  ValidateNested,
  ValidateIf,
  IsUUID,
  IsBoolean,
  IsArray,
  ArrayMaxSize,
  IsObject,
} from 'class-validator';

const optional = () => ValidateIf((_, value) => value !== undefined);
const trim = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
const amount = () =>
  IsNumber(
    { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false },
    { message: '$property must be a number with at most two decimal places.' },
  );
const statuses = ['ACTIVE', 'INACTIVE', 'VACATION'] as const;

export class ContactDto {
  @ApiProperty() @trim() @IsString() @Length(2, 100) name!: string;
  @ApiProperty({ example: '+919876543210' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.replace(/[ ()-]/g, '') : value,
  )
  @Matches(/^\+?\d{8,15}$/, {
    message: 'Use a phone number with 8 to 15 digits.',
  })
  phone!: string;
  @ApiPropertyOptional()
  @optional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(254)
  email?: string;
  @ApiPropertyOptional()
  @optional()
  @trim()
  @IsString()
  @MaxLength(350)
  address?: string;
  @ApiPropertyOptional()
  @optional()
  @trim()
  @IsString()
  @MaxLength(80)
  area?: string;
  @ApiPropertyOptional()
  @optional()
  @trim()
  @IsString()
  @MaxLength(1000)
  notes?: string;
  @ApiProperty({ enum: statuses })
  @IsIn(statuses)
  status!: (typeof statuses)[number];
  @ApiPropertyOptional({ example: 100 })
  @optional()
  @amount()
  @Min(0.01)
  @Max(99999999999)
  unitRate?: number;
  @ApiProperty({ example: 1 })
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(999999999)
  defaultQuantity!: number;
}
export class PreviousPaymentDto {
  @ApiProperty() @amount() @Min(0.01) @Max(99999999999) amount!: number;
  @ApiPropertyOptional({ format: 'date' })
  @optional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  paidOn?: string;
  @ApiPropertyOptional()
  @optional()
  @trim()
  @IsString()
  @Length(1, 100)
  reference?: string;
}
export class OpeningDto {
  @ApiProperty({ format: 'date' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  joinedOn!: string;
  @ApiProperty({ format: 'date' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  start!: string;
  @ApiProperty({ format: 'date' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  expiry!: string;
  @ApiProperty({ example: 30 })
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(999999999)
  totalUnits!: number;
  @ApiProperty({ example: 15 })
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(999999999)
  consumedUnits!: number;
  @ApiProperty({ example: 3000 })
  @amount()
  @Min(0)
  @Max(99999999999)
  planAmount!: number;
  @ApiPropertyOptional({
    type: [PreviousPaymentDto],
    example: [{ amount: 2000 }],
  })
  @optional()
  @IsArray()
  @IsObject({ each: true })
  @ArrayMaxSize(100)
  @Type(() => PreviousPaymentDto)
  @ValidateNested({ each: true })
  previousPayments?: PreviousPaymentDto[];
  @ApiPropertyOptional({
    description: 'Extra advance excluded from previousPayments.',
  })
  @optional()
  @amount()
  @Min(0)
  @Max(99999999999)
  advance?: number;
  @ApiPropertyOptional({
    description:
      'Earlier net balance excluding this plan and the listed payments. Negative for credit.',
  })
  @optional()
  @amount()
  @Min(-99999999999)
  @Max(99999999999)
  priorBalance?: number;
}
export class CreateCustomerDto extends ContactDto {
  @ApiProperty({ enum: ['NEW', 'EXISTING'] }) @IsIn(['NEW', 'EXISTING']) mode!:
    'NEW' | 'EXISTING';
  @ApiPropertyOptional({
    description: 'Stable, vendor-local import identifier.',
  })
  @optional()
  @trim()
  @IsString()
  @Length(1, 100)
  externalKey?: string;
  @ApiPropertyOptional({
    type: OpeningDto,
    description: 'Required only for EXISTING.',
  })
  @optional()
  @IsObject()
  @ValidateNested()
  @Type(() => OpeningDto)
  opening?: OpeningDto;
}
export class PageDto {
  @ApiPropertyOptional({ default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000000)
  page = 1;
  @ApiPropertyOptional({ default: 10 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit = 10;
}
const filters = ['ALL', ...statuses, 'ARCHIVED'] as const;
const sorts = ['NEWEST', 'OLDEST', 'NAME_ASC', 'NAME_DESC'] as const;
export class ListCustomerDto extends PageDto {
  @ApiPropertyOptional()
  @optional()
  @trim()
  @IsString()
  @MaxLength(100)
  q?: string;
  @ApiPropertyOptional()
  @optional()
  @trim()
  @IsString()
  @MaxLength(80)
  area?: string;
  @ApiPropertyOptional({ enum: filters })
  @IsIn(filters)
  status: (typeof filters)[number] = 'ALL';
  @ApiPropertyOptional({ enum: sorts })
  @IsIn(sorts)
  sort: (typeof sorts)[number] = 'NEWEST';
}
const types = ['payments', 'subscriptions', 'deliveries'] as const;
export class HistoryDto extends PageDto {
  @ApiProperty({ enum: types }) @IsIn(types) type!: (typeof types)[number];
}
export class ApproveDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Confirm an existing profile with matching phone or email.',
  })
  @optional()
  @IsUUID()
  customerId?: string;
  @ApiPropertyOptional({
    description: 'Explicitly create a new CRM profile from the request.',
  })
  @optional()
  @IsBoolean()
  create?: boolean;
}
