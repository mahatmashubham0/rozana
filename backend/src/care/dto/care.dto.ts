import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional,
  Matches,
  IsString,
  IsIn,
  IsUUID,
  IsBoolean,
  Equals,
  Length,
  MaxLength,
} from 'class-validator';
export class MonthDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^20\d{2}-(0[1-9]|1[0-2])$/)
  month?: string;
}
export class DisconnectDto {
  @ApiProperty() @IsBoolean() @Equals(true) confirm!: boolean;
}
export class ReplyDto {
  @ApiProperty() @IsString() @Matches(/\S/) @Length(2, 1500) message!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(72000)
  attachment?: string;
}
export class ComplaintDto extends ReplyDto {
  @ApiProperty()
  @IsIn(['QUALITY', 'MISSING', 'INCORRECT', 'BILLING', 'LATE', 'OTHER'])
  category!: string;
  @ApiProperty() @IsString() @Matches(/\S/) @Length(3, 120) subject!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() occurrenceId?: string;
}
export class RequestDto {
  @ApiProperty()
  @IsIn(['ACTIVATE', 'RENEW', 'CANCEL', 'ADDRESS', 'PREFERENCE'])
  category!: 'ACTIVATE' | 'RENEW' | 'CANCEL' | 'ADDRESS' | 'PREFERENCE';
  @ApiPropertyOptional() @IsOptional() @IsUUID() target?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(5, 250)
  address?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(250)
  reason?: string;
}
export class DecisionDto extends ReplyDto {
  @ApiProperty()
  @IsIn(['IN_PROGRESS', 'RESOLVED', 'APPROVED', 'REJECTED'])
  status!: 'IN_PROGRESS' | 'RESOLVED' | 'APPROVED' | 'REJECTED';
}
