import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsUrl,
  MaxLength,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { PaymentMethod } from '@prisma/client';
const trim = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
export class OperationDto {
  @ApiProperty() @Matches(/^[a-zA-Z0-9_.-]{8,100}$/) operationKey!: string;
}
class AmountDto extends OperationDto {
  @ApiProperty() @IsInt() @Min(1) @Max(9999999999999) amountPaise!: number;
}
export class InstallmentDto extends AmountDto {
  @ApiProperty({ enum: PaymentMethod })
  @IsEnum(PaymentMethod)
  method!: PaymentMethod;
  @ApiProperty() @trim() @IsString() @Length(3, 100) reference!: string;
}
export class VerifyDto {
  @ApiProperty() @IsBoolean() successful!: boolean;
}
export class CallbackDto extends VerifyDto {
  @ApiProperty() @IsUUID() vendorUserId!: string;
  @ApiProperty() @IsUUID() tenantId!: string;
  @ApiProperty() @IsUUID() installmentId!: string;
  @ApiProperty() @IsInt() @Min(1) @Max(9999999999999) amountPaise!: number;
  @ApiProperty() @IsString() @Length(3, 100) reference!: string;
  @ApiProperty() @IsIn(['INR']) currency!: string;
}
export class RefundDto extends AmountDto {
  @ApiProperty() @trim() @IsString() @Length(3, 240) reason!: string;
}
export class AdjustmentDto extends OperationDto {
  @ApiProperty({ enum: ['UNITS', 'MONEY'] }) @IsIn(['UNITS', 'MONEY']) kind!:
    'UNITS' | 'MONEY';
  @ApiProperty({ description: 'Signed consumption units or integer paise' })
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(-999999999)
  @Max(999999999)
  amount!: number;
  @ApiProperty() @trim() @IsString() @Length(3, 240) reason!: string;
}
export class DeliveryDto extends OperationDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() confirmPast?: boolean;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1024)
  @IsUrl({ protocols: ['https'], require_protocol: true })
  proofUrl?: string;
  @ApiProperty({ enum: ['DELIVERED', 'FAILED'] })
  @IsIn(['DELIVERED', 'FAILED'])
  status!: 'DELIVERED' | 'FAILED';
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(1000)
  quantity?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() approveExtra?: boolean;
  @ApiPropertyOptional({
    description:
      'Owner-only single delivery limit exception. Requires a reason.',
  })
  @IsOptional()
  @IsBoolean()
  overrideLimit?: boolean;
  @ApiPropertyOptional() @IsOptional() @Matches(/^\d{6}$/) otp?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @trim()
  @IsString()
  @Length(3, 240)
  reason?: string;
}
