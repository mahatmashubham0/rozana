import { CreditPolicyDto } from './credit-policy.dto';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  Frequency,
  MealPreference,
  PlanCadence,
  Pricing,
} from '@prisma/client';

const trim = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
const optional = () => ValidateIf((_, v) => v !== undefined);
const nullable = () => ValidateIf((_, v) => v !== undefined && v !== null);
const money = () =>
  IsNumber(
    { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false },
    { message: '$property must be a number with at most two decimal places.' },
  );

export class SlotInputDto {
  @ApiProperty({ example: 'Breakfast' })
  @trim()
  @IsString()
  @Length(2, 50)
  name!: string;

  @ApiProperty({ example: 480, minimum: 0, maximum: 1439 })
  @IsInt()
  @Min(0)
  @Max(1439)
  startMinute!: number;
}

export class UpdateSlotsDto {
  @ApiProperty({ type: [SlotInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(12)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => SlotInputDto)
  slots!: SlotInputDto[];
}

export class CreateServiceDto {
  @ApiProperty({ example: 'Home-style Thali' })
  @trim()
  @IsString()
  @Length(2, 80)
  name!: string;

  @ApiPropertyOptional({
    enum: ['TIFFIN', 'RO_WATER', 'MILK'],
    default: 'TIFFIN',
  })
  @optional()
  @IsString()
  @IsIn(['TIFFIN', 'RO_WATER', 'MILK'])
  businessTypeCode: 'TIFFIN' | 'RO_WATER' | 'MILK' = 'TIFFIN';

  @ApiProperty({ example: 'meal' })
  @trim()
  @IsString()
  @Length(1, 20)
  unit!: string;

  @ApiProperty({ example: 1 })
  @IsNumber({ maxDecimalPlaces: 3, allowNaN: false, allowInfinity: false })
  @Min(0.001)
  @Max(1000)
  quantityStep!: number;

  @ApiProperty({ example: 100 })
  @money()
  @Min(0)
  @Max(99999999999)
  baseRate!: number;
}

export class PlanItemInputDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @optional()
  @IsUUID()
  serviceId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @optional()
  @IsUUID()
  slotId?: string;

  @ApiPropertyOptional({
    example: 'Lunch',
    description:
      'Slot name (e.g. Breakfast, Lunch, Dinner) when slotId is omitted.',
  })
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

  @ApiProperty({ example: 100 })
  @money()
  @Min(0)
  @Max(99999999999)
  unitRate!: number;
}

export class SavePlanDto {
  @ApiPropertyOptional({ type: CreditPolicyDto })
  @optional()
  @IsObject()
  @ValidateNested()
  @Type(() => CreditPolicyDto)
  creditPolicy?: CreditPolicyDto;
  @ApiProperty({ example: 'Monthly Lunch Pack (30 Meals)' })
  @trim()
  @IsString()
  @Length(2, 100)
  name!: string;

  @ApiPropertyOptional({ example: '30 lunches with Sunday off and veg thali' })
  @nullable()
  @trim()
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @ApiProperty({ enum: PlanCadence, default: PlanCadence.MONTHLY })
  @IsEnum(PlanCadence)
  cadence!: PlanCadence;

  @ApiProperty({ enum: Pricing })
  @IsEnum(Pricing)
  pricing!: Pricing;

  @ApiProperty({ enum: Frequency })
  @IsEnum(Frequency)
  billingFrequency!: Frequency;

  @ApiProperty({ example: 3000 })
  @money()
  @Min(0)
  @Max(99999999999)
  price!: number;

  @ApiPropertyOptional({ example: 30, nullable: true })
  @nullable()
  @IsNumber({ maxDecimalPlaces: 3, allowNaN: false, allowInfinity: false })
  @Min(0.001)
  @Max(999999)
  includedUnits?: number | null;

  @ApiPropertyOptional({ example: 30, nullable: true })
  @nullable()
  @IsInt()
  @Min(1)
  @Max(3650)
  validityDays?: number | null;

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
  deliveryDays?: number[];

  @ApiPropertyOptional({ enum: MealPreference, default: MealPreference.VEG })
  @optional()
  @IsEnum(MealPreference)
  mealPreference: MealPreference = MealPreference.VEG;

  @ApiPropertyOptional({ example: 'Jain (No Onion/Garlic)', nullable: true })
  @nullable()
  @trim()
  @IsString()
  @Length(1, 60)
  customPreference?: string | null;

  @ApiPropertyOptional({
    enum: ['TIFFIN', 'RO_WATER', 'MILK'],
    default: 'TIFFIN',
  })
  @optional()
  @IsIn(['TIFFIN', 'RO_WATER', 'MILK'])
  businessTypeCode: 'TIFFIN' | 'RO_WATER' | 'MILK' = 'TIFFIN';

  @ApiProperty({ type: [PlanItemInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(12)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => PlanItemInputDto)
  items!: PlanItemInputDto[];
}

const planStatuses = ['ACTIVE', 'ARCHIVED', 'ALL'] as const;

export class ListPlansDto {
  @ApiPropertyOptional({ enum: planStatuses, default: 'ACTIVE' })
  @optional()
  @IsIn(planStatuses)
  status: (typeof planStatuses)[number] = 'ACTIVE';

  @ApiPropertyOptional({ enum: PlanCadence })
  @optional()
  @IsEnum(PlanCadence)
  cadence?: PlanCadence;

  @ApiPropertyOptional({ enum: Pricing })
  @optional()
  @IsEnum(Pricing)
  pricing?: Pricing;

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
