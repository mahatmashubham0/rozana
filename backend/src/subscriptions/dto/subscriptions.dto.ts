import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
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
import {
  Frequency,
  MealPreference,
  Pricing,
  RequestState,
} from '@prisma/client';

const trim = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
const optional = () => ValidateIf((_, v) => v !== undefined);
const nullable = () => ValidateIf((_, v) => v !== undefined && v !== null);
const dateOnly = () => Matches(/^\d{4}-\d{2}-\d{2}$/);
const money = () =>
  IsNumber(
    { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false },
    { message: '$property must be a number with at most two decimal places.' },
  );

export class SubscriptionItemInputDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @optional()
  @IsUUID()
  serviceId?: string;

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

  @ApiProperty({ example: 1 })
  @IsNumber({ maxDecimalPlaces: 3, allowNaN: false, allowInfinity: false })
  @Min(0.001)
  @Max(1000)
  quantity!: number;
  @ApiPropertyOptional({
    description: 'Consumption units per delivery. Defaults to quantity.',
  })
  @optional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(1000)
  credits?: number;

  @ApiPropertyOptional({ example: 100 })
  @optional()
  @money()
  @Min(0)
  @Max(99999999999)
  unitRate?: number;

  @ApiPropertyOptional({
    example: [1, 2, 3, 4, 5, 6, 7],
    description: 'ISO weekdays 1 (Mon) to 7 (Sun).',
  })
  @optional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  weekdays?: number[];
}

export class CreateSubscriptionDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  customerId!: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @nullable()
  @IsUUID()
  planId?: string | null;

  @ApiProperty({ format: 'date', example: '2026-12-16' })
  @dateOnly()
  @IsDateString({ strict: true })
  startDate!: string;

  @ApiPropertyOptional({ format: 'date', nullable: true })
  @nullable()
  @dateOnly()
  @IsDateString({ strict: true })
  endDate?: string | null;

  @ApiPropertyOptional({ minimum: 1, maximum: 3650, nullable: true })
  @nullable()
  @IsInt()
  @Min(1)
  @Max(3650)
  validityDays?: number | null;

  @ApiPropertyOptional({ enum: Pricing })
  @optional()
  @IsEnum(Pricing)
  pricing?: Pricing;

  @ApiPropertyOptional({ enum: Frequency })
  @optional()
  @IsEnum(Frequency)
  billingFrequency?: Frequency;

  @ApiPropertyOptional({ example: 3000 })
  @optional()
  @money()
  @Min(0)
  @Max(99999999999)
  agreedPrice?: number;

  @ApiPropertyOptional({ example: 30, nullable: true })
  @nullable()
  @IsNumber({ maxDecimalPlaces: 3, allowNaN: false, allowInfinity: false })
  @Min(0.001)
  @Max(999999)
  includedUnits?: number | null;

  @ApiPropertyOptional({ enum: MealPreference })
  @optional()
  @IsEnum(MealPreference)
  mealPreference?: MealPreference;

  @ApiPropertyOptional({ nullable: true })
  @nullable()
  @trim()
  @IsString()
  @Length(1, 60)
  customPreference?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @nullable()
  @trim()
  @IsString()
  @MaxLength(500)
  notes?: string | null;

  @ApiPropertyOptional({
    default: true,
    description:
      'Set false to create as SCHEDULED even when startDate is today, requiring explicit activation.',
  })
  @optional()
  @IsBoolean()
  activateImmediately?: boolean;

  @ApiPropertyOptional({
    enum: ['TIFFIN', 'RO_WATER', 'MILK'],
    default: 'TIFFIN',
  })
  @optional()
  @IsIn(['TIFFIN', 'RO_WATER', 'MILK'])
  businessTypeCode?: 'TIFFIN' | 'RO_WATER' | 'MILK';

  @ApiPropertyOptional({ type: [SubscriptionItemInputDto] })
  @optional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(12)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => SubscriptionItemInputDto)
  items?: SubscriptionItemInputDto[];
}

export class UpdateSubscriptionScheduleDto {
  @ApiProperty({ type: [SubscriptionItemInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(12)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => SubscriptionItemInputDto)
  items!: SubscriptionItemInputDto[];
}

const subStatuses = [
  'ALL',
  'ACTIVE',
  'PAUSED',
  'SCHEDULED',
  'EXPIRING',
  'EXPIRED',
  'CANCELLED',
] as const;

export class ListSubscriptionsDto {
  @ApiPropertyOptional({ enum: subStatuses, default: 'ALL' })
  @optional()
  @IsIn(subStatuses)
  status: (typeof subStatuses)[number] = 'ALL';

  @ApiPropertyOptional({ format: 'uuid' })
  @optional()
  @IsUUID()
  customerId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @optional()
  @IsUUID()
  slotId?: string;

  @ApiPropertyOptional()
  @optional()
  @trim()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000000)
  page = 1;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit = 20;
}

export class LifecycleDateDto {
  @ApiPropertyOptional({ format: 'date' })
  @optional()
  @dateOnly()
  @IsDateString({ strict: true })
  effectiveOn?: string;

  @ApiPropertyOptional()
  @optional()
  @trim()
  @IsString()
  @MaxLength(250)
  reason?: string;

  @ApiPropertyOptional()
  @optional()
  @trim()
  @IsString()
  @Length(1, 100)
  operationKey?: string;
}

export class ExtendSubscriptionDto {
  @ApiProperty({ minimum: 1, maximum: 365 })
  @IsInt()
  @Min(1)
  @Max(365)
  days!: number;

  @ApiPropertyOptional()
  @optional()
  @trim()
  @IsString()
  @MaxLength(250)
  reason?: string;

  @ApiPropertyOptional()
  @optional()
  @trim()
  @IsString()
  @Length(1, 100)
  operationKey?: string;
}

export class RenewSubscriptionDto {
  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @nullable()
  @IsUUID()
  planId?: string | null;

  @ApiPropertyOptional({ format: 'date' })
  @optional()
  @dateOnly()
  @IsDateString({ strict: true })
  startDate?: string;

  @ApiPropertyOptional({ format: 'date', nullable: true })
  @nullable()
  @dateOnly()
  @IsDateString({ strict: true })
  endDate?: string | null;

  @ApiPropertyOptional({ minimum: 1, maximum: 3650, nullable: true })
  @nullable()
  @IsInt()
  @Min(1)
  @Max(3650)
  validityDays?: number | null;

  @ApiPropertyOptional({ enum: Pricing })
  @optional()
  @IsEnum(Pricing)
  pricing?: Pricing;

  @ApiPropertyOptional({ enum: Frequency })
  @optional()
  @IsEnum(Frequency)
  billingFrequency?: Frequency;

  @ApiPropertyOptional()
  @optional()
  @money()
  @Min(0)
  @Max(99999999999)
  agreedPrice?: number;

  @ApiPropertyOptional({ nullable: true })
  @nullable()
  @IsNumber({ maxDecimalPlaces: 3, allowNaN: false, allowInfinity: false })
  @Min(0.001)
  @Max(999999)
  includedUnits?: number | null;

  @ApiPropertyOptional({ enum: MealPreference })
  @optional()
  @IsEnum(MealPreference)
  mealPreference?: MealPreference;

  @ApiPropertyOptional({ nullable: true })
  @nullable()
  @trim()
  @IsString()
  @Length(1, 60)
  customPreference?: string | null;

  @ApiPropertyOptional({ type: [SubscriptionItemInputDto] })
  @optional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(12)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => SubscriptionItemInputDto)
  items?: SubscriptionItemInputDto[];

  @ApiPropertyOptional()
  @optional()
  @trim()
  @IsString()
  @Length(1, 100)
  operationKey?: string;
}

export class CustomerSkipDto {
  @ApiPropertyOptional({ format: 'date' })
  @optional()
  @dateOnly()
  @IsDateString({ strict: true })
  date?: string;

  @ApiPropertyOptional({ format: 'date' })
  @optional()
  @dateOnly()
  @IsDateString({ strict: true })
  fromDate?: string;

  @ApiPropertyOptional({ format: 'date' })
  @optional()
  @dateOnly()
  @IsDateString({ strict: true })
  toDate?: string;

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

  @ApiPropertyOptional()
  @optional()
  @trim()
  @IsString()
  @MaxLength(250)
  reason?: string;

  @ApiPropertyOptional()
  @optional()
  @trim()
  @IsString()
  @Length(1, 100)
  operationKey?: string;
}

export class VendorSkipDto extends CustomerSkipDto {
  @ApiPropertyOptional({
    default: false,
    description: 'Vendor-only override when skipping past meal cutoff.',
  })
  @optional()
  @IsBoolean()
  bypassCutoff?: boolean;
}

export class CreateLeaveRequestDto {
  @ApiProperty({ format: 'date' })
  @dateOnly()
  @IsDateString({ strict: true })
  startsOn!: string;

  @ApiProperty({ format: 'date' })
  @dateOnly()
  @IsDateString({ strict: true })
  endsOn!: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @nullable()
  @IsUUID()
  slotId?: string | null;

  @ApiPropertyOptional()
  @optional()
  @trim()
  @IsString()
  @MaxLength(250)
  reason?: string;
}

export class CreateExtraMealDto {
  @ApiProperty({ format: 'date' })
  @dateOnly()
  @IsDateString({ strict: true })
  serviceDate!: string;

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

  @optional()
  @ApiPropertyOptional({
    example: 1,
    description: 'Additional meals on top of the scheduled quantity.',
  })
  @IsNumber({ maxDecimalPlaces: 3, allowNaN: false, allowInfinity: false })
  @Min(0.001)
  @Max(100)
  extraQuantity?: number;
  @ApiPropertyOptional({
    description: 'Replace the planned quantity, including a reduction.',
  })
  @optional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(100)
  requestedQuantity?: number;

  @ApiPropertyOptional()
  @optional()
  @trim()
  @IsString()
  @MaxLength(250)
  note?: string;
}

export class CreateHolidayDto {
  @ApiProperty({ format: 'date' })
  @dateOnly()
  @IsDateString({ strict: true })
  holidayDate!: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @nullable()
  @IsUUID()
  slotId?: string | null;

  @ApiProperty({ example: 'Diwali Kitchen Holiday' })
  @trim()
  @IsString()
  @Length(2, 100)
  name!: string;

  @ApiPropertyOptional({ default: true })
  @optional()
  @IsBoolean()
  extendExpiry = true;
}

export class QueryOccurrencesDto {
  @ApiPropertyOptional({ format: 'date' })
  @optional()
  @dateOnly()
  @IsDateString({ strict: true })
  from?: string;

  @ApiPropertyOptional({ format: 'date' })
  @optional()
  @dateOnly()
  @IsDateString({ strict: true })
  to?: string;
}

export class ListRequestsDto {
  @ApiPropertyOptional({
    enum: [...Object.values(RequestState), 'ALL'],
    default: 'PENDING',
  })
  @optional()
  @IsIn(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'ALL'])
  status: RequestState | 'ALL' = 'PENDING';

  @ApiPropertyOptional({ format: 'uuid' })
  @optional()
  @IsUUID()
  subscriptionId?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000000)
  page = 1;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit = 20;
}
