import { Module } from '@nestjs/common';
import { SessionModule } from '../auth/session.module';
import { OnboardingController } from './onboarding.controller';
import { OnboardingService } from './onboarding.service';
@Module({
  imports: [SessionModule],
  controllers: [OnboardingController],
  providers: [OnboardingService],
  exports: [OnboardingService],
})
export class OnboardingModule {}
