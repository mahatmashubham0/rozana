import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { SessionModule } from './session.module';
import { Accounts, GoogleLogin } from './services';
import { OnboardingModule } from '../onboarding/onboarding.module';
@Module({
  imports: [SessionModule, OnboardingModule],
  controllers: [AuthController],
  providers: [Accounts, GoogleLogin],
})
export class AuthModule {}
