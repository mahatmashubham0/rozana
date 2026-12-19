import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsIn,
  IsUUID,
  IsDateString,
  IsOptional,
  Matches,
  MinLength,
  MaxLength,
  IsString,
} from 'class-validator';
import { PaymentMethod } from '@prisma/client';
export class RangeDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() customerId?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{4}-\d\d-\d\d$/)
  @IsDateString({ strict: true })
  from?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{4}-\d\d-\d\d$/)
  @IsDateString({ strict: true })
  to?: string;
}
export class CommandDto {
  @ApiProperty() @IsUUID() operationKey!: string;
}
export class InvoiceDto extends CommandDto {
  @ApiProperty()
  @Matches(/^\d{4}-\d\d-\d\d$/)
  @IsDateString({ strict: true })
  start!: string;
  @ApiProperty()
  @Matches(/^\d{4}-\d\d-\d\d$/)
  @IsDateString({ strict: true })
  end!: string;
  @ApiProperty()
  @Matches(/^\d{4}-\d\d-\d\d$/)
  @IsDateString({ strict: true })
  due!: string;
  @ApiProperty() @IsIn(['DAILY', 'WEEKLY', 'MONTHLY', 'CUSTOM']) period!:
    'DAILY' | 'WEEKLY' | 'MONTHLY' | 'CUSTOM';
}
export class AutoDto {
  @ApiProperty() @IsIn(['OFF', 'DAILY', 'WEEKLY', 'MONTHLY']) frequency!:
    'OFF' | 'DAILY' | 'WEEKLY' | 'MONTHLY';
}
export class AmountDto extends CommandDto {
  @ApiProperty({ example: '1500.00' })
  @Matches(/^\d{1,12}(\.\d{1,2})?$/)
  amount!: string;
}
export class RefundDto extends AmountDto {
  @ApiProperty() @IsUUID() paymentId!: string;
  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  @Matches(/\S/)
  reason!: string;
}
export class PaymentDto extends AmountDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() subscriptionId?: string;
  @ApiProperty()
  @Matches(/^\d{4}-\d\d-\d\d$/)
  @IsDateString({ strict: true })
  date!: string;
  @ApiProperty({ enum: PaymentMethod })
  @IsEnum(PaymentMethod)
  method!: PaymentMethod;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  reference?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() invoiceId?: string;
}
export class AdjustmentDto extends AmountDto {
  @ApiProperty() @IsIn(['DISCOUNT', 'EXTRA']) kind!: 'DISCOUNT' | 'EXTRA';
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  @Matches(/\S/)
  description!: string;
}
export class DocumentDto extends RangeDto {
  @ApiProperty() @IsIn(['invoice', 'receipt', 'statement']) type!:
    'invoice' | 'receipt' | 'statement';
  @ApiPropertyOptional() @IsOptional() @IsUUID() id?: string;
}
