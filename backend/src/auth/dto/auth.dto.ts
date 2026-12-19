import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsString,
  Length,
  MaxLength,
  Matches,
} from 'class-validator';
import type { SignupIntent } from '@prisma/client';

const Trim = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

export class EmailDto {
  @ApiProperty({ example: 'asha@example.org' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(254)
  email!: string;
}
export class LoginDto extends EmailDto {
  @ApiProperty({ format: 'password' })
  @IsString()
  @Length(1, 128)
  password!: string;
}
export class RegisterDto extends EmailDto {
  @ApiProperty() @Trim() @IsString() @Length(2, 80) name!: string;
  @ApiProperty({ format: 'password', minLength: 12, maxLength: 128 })
  @IsString()
  @Length(12, 128)
  @Matches(/\S/)
  password!: string;
  @ApiProperty({ enum: ['VENDOR', 'CUSTOMER'] })
  @IsIn(['VENDOR', 'CUSTOMER'])
  role!: SignupIntent;
}
export class ResetDto {
  @ApiProperty() @Matches(/^[\w-]{43}$/) token!: string;
  @ApiProperty({ format: 'password', minLength: 12, maxLength: 128 })
  @IsString()
  @Length(12, 128)
  @Matches(/\S/)
  password!: string;
}
