import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BadRequestException } from '@nestjs/common';
import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { CutoffMode, ExtensionRule, LeavePolicy } from '@prisma/client';
import { VendorDto } from '../../onboarding/dto';

export class BusinessDto extends VendorDto {
  @ApiProperty()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(254)
  email!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
  @ApiPropertyOptional({
    description:
      'Omit to retain. Null removes it. Submit a cropped image as PNG, JPEG or WebP data URL.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(90000)
  logo?: string | null;
}

function OptionalNumber(max: number, min = 0) {
  return (target: object, key: string) => {
    ApiPropertyOptional({
      nullable: true,
      type: Number,
      minimum: min,
      maximum: max,
    })(target, key);
    IsOptional()(target, key);
    IsInt()(target, key);
    Min(min)(target, key);
    Max(max)(target, key);
  };
}
export class SettingsDto {
  @ApiProperty({ example: 'Asia/Kolkata' })
  @IsString()
  @MaxLength(80)
  timezone!: string;
  @ApiProperty() @IsInt() @Min(1) @Max(90) expiryNoticeDays!: number;
  @ApiProperty({ enum: CutoffMode }) @IsEnum(CutoffMode) skipMode!: CutoffMode;
  @OptionalNumber(10080) leadMinutes?: number | null;
  @OptionalNumber(1439) clockMinute?: number | null;
  @OptionalNumber(7) daysBefore?: number | null;
  @OptionalNumber(1439) breakfastCutoff?: number | null;
  @OptionalNumber(1439) lunchCutoff?: number | null;
  @OptionalNumber(1439) dinnerCutoff?: number | null;
  @ApiProperty({ enum: LeavePolicy })
  @IsEnum(LeavePolicy)
  leavePolicy!: LeavePolicy;
  @OptionalNumber(720) leaveNoticeHours?: number | null;
  @OptionalNumber(365, 1) maxLeaveDays?: number | null;
  @ApiProperty({ enum: ExtensionRule })
  @IsEnum(ExtensionRule)
  extensionRule!: ExtensionRule;
  @OptionalNumber(365) extensionLimitDays?: number | null;
}
export function normalizePolicy(dto: SettingsDto) {
  const {
    timezone,
    expiryNoticeDays,
    skipMode,
    leavePolicy,
    extensionRule,
    leadMinutes = null,
    clockMinute = null,
    daysBefore = null,
    breakfastCutoff = null,
    lunchCutoff = null,
    dinnerCutoff = null,
    leaveNoticeHours = null,
    maxLeaveDays = null,
    extensionLimitDays = null,
  } = dto;
  try {
    new Intl.DateTimeFormat('en', { timeZone: timezone });
  } catch {
    throw new BadRequestException('Choose a valid time zone.');
  }
  if (!/^(UTC|[A-Za-z_]+\/[A-Za-z0-9_+\-/]+)$/.test(timezone))
    throw new BadRequestException('Use an IANA time zone.');
  if (
    (skipMode === 'BEFORE_SLOT') !== (leadMinutes !== null) ||
    (skipMode === 'LOCAL_CLOCK') !== (clockMinute !== null) ||
    (skipMode === 'LOCAL_CLOCK') !== (daysBefore !== null) ||
    (skipMode === 'DISABLED' &&
      [breakfastCutoff, lunchCutoff, dinnerCutoff].some((v) => v !== null))
  )
    throw new BadRequestException(
      'Cutoff values must match the selected skip policy.',
    );
  if (
    leavePolicy === 'DISABLED' &&
    (maxLeaveDays !== null ||
      leaveNoticeHours !== null ||
      extensionRule === 'PER_LEAVE_DAY')
  )
    throw new BadRequestException(
      'Enable leave before setting leave limits or leave extensions.',
    );
  if (
    (extensionRule === 'PER_SKIPPED_SLOT' && skipMode === 'DISABLED') ||
    (extensionRule === 'NONE' && extensionLimitDays !== null)
  )
    throw new BadRequestException('Check the extension rule and limit.');
  return {
    expiryNoticeDays,
    skipMode,
    leavePolicy,
    extensionRule,
    leadMinutes,
    clockMinute,
    daysBefore,
    breakfastCutoff,
    lunchCutoff,
    dinnerCutoff,
    leaveNoticeHours,
    maxLeaveDays,
    extensionLimitDays,
  };
}

export class RevenueRange {
  @ApiPropertyOptional({ example: '2026-06-01' })
  @ValidateIf((_, v) => v !== undefined)
  @Matches(/^\d{4}-\d\d-\d\d$/)
  @IsDateString({ strict: true })
  from?: string;
  @ApiPropertyOptional({ example: '2026-06-30' })
  @ValidateIf((_, v) => v !== undefined)
  @Matches(/^\d{4}-\d\d-\d\d$/)
  @IsDateString({ strict: true })
  to?: string;
}
const day = 86400000;
export function revenuePeriod(today: string, { from, to }: RevenueRange) {
  const start =
    from ?? new Date(Date.parse(today) - 6 * day).toISOString().slice(0, 10);
  const end = to ?? today;
  if (
    Boolean(from) !== Boolean(to) ||
    start < '1900-01-01' ||
    start > end ||
    end > today ||
    Date.parse(end) - Date.parse(start) >= 366 * day
  )
    throw new BadRequestException(
      'Choose both dates within a 366-day period ending no later than today.',
    );
  return { from: start, to: end };
}
