import { Module } from '@nestjs/common';
import { ModerationModule } from '../moderation/moderation.module';
import { DigestService } from './digest.service';
import { JobsController } from './jobs.controller';

@Module({ imports: [ModerationModule], controllers: [JobsController], providers: [DigestService], exports: [DigestService] })
export class JobsModule {}
