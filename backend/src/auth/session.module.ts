import { Module } from '@nestjs/common';
import { Sessions } from './services/sessions.service';
@Module({ providers: [Sessions], exports: [Sessions] })
export class SessionModule { }
