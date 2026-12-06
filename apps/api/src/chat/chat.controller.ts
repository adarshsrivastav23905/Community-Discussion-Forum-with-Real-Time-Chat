import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { IsIn, IsOptional, IsString, IsUrl, Length, MaxLength } from 'class-validator';
import { JwtGuard, RoleGuard } from '../auth/guards';
import { ChatService } from './chat.service';

class SendDto {
  @IsOptional() @IsString() @MaxLength(2000) text?: string;
  @IsOptional() @IsIn(['TEXT', 'IMAGE', 'FILE']) type?: 'TEXT' | 'IMAGE' | 'FILE';
  @IsOptional() @IsUrl({ require_protocol: true, require_tld: false }) fileUrl?: string;
  @IsOptional() @IsString() @MaxLength(100) clientId?: string;
}
class DmDto {
  @IsString() userId: string;
}
class ChannelDto {
  @IsString() @Length(2, 30) name: string;
  @IsOptional() @IsString() @MaxLength(200) topic?: string;
}

@Controller('chat')
@UseGuards(JwtGuard)
export class ChatController {
  constructor(private chat: ChatService) {}

  @Get('rooms')
  rooms(@Req() req) {
    return this.chat.rooms(req.user.sub);
  }

  @Get('rooms/:id')
  room(@Req() req, @Param('id') id: string) {
    return this.chat.getRoom(req.user.sub, id);
  }

  @Get('rooms/:id/messages')
  messages(@Req() req, @Param('id') id: string, @Query('before') before?: string, @Query('limit') limit?: string) {
    return this.chat.messages(req.user.sub, id, before, parseInt(limit ?? '50') || 50);
  }

  @Post('rooms/:id/read')
  read(@Req() req, @Param('id') id: string) {
    return this.chat.markRead(req.user.sub, id);
  }

  /** Persist a message. The WS gateway calls this (with the sender's own token) and then broadcasts the result. */
  @Post('rooms/:id/messages')
  send(@Req() req, @Param('id') id: string, @Body() dto: SendDto) {
    return this.chat.send(req.user, id, dto);
  }

  @Post('dm')
  dm(@Req() req, @Body() dto: DmDto) {
    return this.chat.openDm(req.user, dto.userId);
  }

  @Post('channels')
  @UseGuards(RoleGuard('MOD'))
  channel(@Body() dto: ChannelDto) {
    return this.chat.createChannel(dto.name, dto.topic);
  }
}
