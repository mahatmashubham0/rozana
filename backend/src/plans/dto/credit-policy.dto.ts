import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsInt, IsNumber, Max, Min } from 'class-validator';

export const modes = ['MONEY', 'EXPIRE', 'LIMITED', 'FULL'] as const;
export class CreditPolicyDto {
  @ApiPropertyOptional({ enum: modes })
  @IsIn(modes)
  unused: (typeof modes)[number] = 'MONEY';
  @ApiPropertyOptional() @IsInt() @Min(0) @Max(365) graceDays = 0;
  @ApiPropertyOptional() @IsInt() @Min(0) @Max(365) adjustmentDays = 30;
  @ApiPropertyOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(999999)
  carryLimit = 0;
  @ApiPropertyOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(999999)
  extraLimit = 0;
  @ApiPropertyOptional({ description: 'Zero uses the original item price' })
  @IsInt()
  @Min(0)
  @Max(999999999)
  extraPricePaise = 0;
  @ApiPropertyOptional() @IsBoolean() approveExtra = true;
  @ApiPropertyOptional() @IsBoolean() billAtRenewal = false;
  @ApiPropertyOptional() @IsBoolean() approvePartial = false;
  @ApiPropertyOptional() @IsInt() @Min(0) @Max(9999999999999) minimumPaise = 0;
  @ApiPropertyOptional() @IsBoolean() requireOtp = false;
  @ApiPropertyOptional() @IsBoolean() allowPause = true;
  @ApiPropertyOptional() @IsBoolean() extendPause = false;
}
