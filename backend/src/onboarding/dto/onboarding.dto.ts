import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsArray,
  ArrayMaxSize,
  ArrayUnique,
  IsIn,
  IsString,
  Length,
  Matches,
  ValidateIf,
  Equals,
} from 'class-validator';

const Trim = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
const Optional = () => ValidateIf((_, value) => value !== undefined);

export class ProfileDto {
  @ApiProperty() @Trim() @IsString() @Length(2, 80) name!: string;
  @ApiProperty({ example: '+919876543210' })
  @Trim()
  @Matches(/^\+?[0-9]{8,15}$/, {
    message: 'Enter a valid phone number with 8–15 digits.',
  })
  phone!: string;
  @ApiProperty() @Trim() @IsString() @Length(5, 250) address!: string;
  @ApiProperty() @Trim() @IsString() @Length(2, 80) city!: string;
}
export class VendorDto extends ProfileDto {
  @ApiProperty() @Trim() @IsString() @Length(2, 100) businessName!: string;
  @ApiProperty({ enum: ['TIFFIN'] })
  @Equals('TIFFIN', { message: 'Only Tiffin is available right now.' })
  serviceType!: 'TIFFIN';
  @ApiPropertyOptional()
  @Optional()
  @Trim()
  @IsString()
  @Length(1, 80)
  area?: string;
  @ApiPropertyOptional()
  @Optional()
  @Trim()
  @Matches(/^[A-Z0-9]{15}$/)
  gstNumber?: string;
  @ApiPropertyOptional()
  @Optional()
  @Trim()
  @Matches(/^[\w.-]{2,80}@[a-zA-Z]{2,32}$/)
  upiId?: string;
}
export class JoinDto {
  @ApiProperty() @Trim() @Matches(/^[a-zA-Z0-9_-]{4,32}$/) joinCode!: string;
}
export class PreferencesDto extends ProfileDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(8)
  @ArrayUnique()
  @IsString({ each: true })
  @Matches(/\S/, { each: true })
  @Length(5, 250, { each: true })
  addresses!: string[];
  @ApiProperty() @IsIn(['VEG', 'NON_VEG', 'CUSTOM']) mealPreference!:
    'VEG' | 'NON_VEG' | 'CUSTOM';
  @ApiPropertyOptional()
  @Optional()
  @IsString()
  @Length(1, 80)
  customPreference?: string;
  @ApiProperty() @IsBoolean() billing!: boolean;
  @ApiProperty() @IsBoolean() service!: boolean;
}
