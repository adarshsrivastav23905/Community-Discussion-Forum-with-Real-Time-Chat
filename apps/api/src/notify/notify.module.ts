import { Global, Module } from '@nestjs/common';
import { NotifyController, WebhooksController } from './notify.controller';
import { NotifyService } from './notify.service';

@Global()
@Module({ controllers: [NotifyController, WebhooksController], providers: [NotifyService], exports: [NotifyService] })
export class NotifyModule {}
