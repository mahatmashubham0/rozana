import { Module } from '@nestjs/common';
import { SessionModule } from '../auth/session.module';
import { PlansModule } from '../plans';
import { MenusController } from './menus.controller';
import { MenusService } from './services';

@Module({
  imports: [SessionModule, PlansModule],
  controllers: [MenusController],
  providers: [MenusService],
  exports: [MenusService],
})
export class MenusModule {}

