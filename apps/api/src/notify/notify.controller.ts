import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { IsArray, IsBoolean, IsIn, IsUrl } from 'class-validator';
import { randomBytes } from 'crypto';
import { JwtGuard, RoleGuard } from '../auth/guards';
import { PrismaService } from '../common/prisma.service';
import { WEBHOOK_EVENTS } from './notify.service';

@Controller('notify')
@UseGuards(JwtGuard)
export class NotifyController {
  constructor(private prisma: PrismaService) {}

  @Get()
  list(@Req() req, @Query('unread') unread?: string) {
    return this.prisma.notification.findMany({
      where: { userId: req.user.sub, ...(unread === 'true' ? { seen: false } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  @Get('unread-count')
  async unread(@Req() req) {
    return { count: await this.prisma.notification.count({ where: { userId: req.user.sub, seen: false } }) };
  }

  @Post('read-all')
  async readAll(@Req() req) {
    const r = await this.prisma.notification.updateMany({ where: { userId: req.user.sub, seen: false }, data: { seen: true } });
    return { updated: r.count };
  }

  @Post(':id/seen')
  async seen(@Req() req, @Param('id') id: string) {
    await this.prisma.notification.updateMany({ where: { id, userId: req.user.sub }, data: { seen: true } });
    return { ok: true };
  }
}

class RegisterWebhookDto {
  @IsUrl({ require_protocol: true, protocols: ['http', 'https'], require_tld: false }) url: string;
  @IsArray() @IsIn(WEBHOOK_EVENTS, { each: true }) events: string[];
}
class UpdateWebhookDto {
  @IsBoolean() active: boolean;
}

@Controller('webhooks')
export class WebhooksController {
  constructor(private prisma: PrismaService) {}

  @Post()
  @UseGuards(RoleGuard('ADMIN'))
  async register(@Body() dto: RegisterWebhookDto) {
    const secret = randomBytes(24).toString('hex');
    const hook = await this.prisma.webhook.create({ data: { url: dto.url, events: dto.events, secret } });
    return { id: hook.id, url: hook.url, events: hook.events, secret }; // secret is only shown once
  }

  @Get()
  @UseGuards(RoleGuard('ADMIN'))
  list() {
    return this.prisma.webhook.findMany({ select: { id: true, url: true, events: true, active: true, createdAt: true } });
  }

  @Delete(':id')
  @UseGuards(RoleGuard('ADMIN'))
  async remove(@Param('id') id: string) {
    await this.prisma.webhook.delete({ where: { id } });
    return { ok: true };
  }

  @Patch(':id')
  @UseGuards(RoleGuard('ADMIN'))
  update(@Param('id') id: string, @Body() dto: UpdateWebhookDto) {
    return this.prisma.webhook.update({ where: { id }, data: { active: dto.active }, select: { id: true, url: true, events: true, active: true } });
  }
}
