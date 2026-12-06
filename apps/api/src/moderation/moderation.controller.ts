import { BadRequestException, Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { JwtGuard, RoleGuard } from '../auth/guards';
import { ModerationService } from './moderation.service';

class FlagDto {
  @IsOptional() @IsString() postId?: string;
  @IsOptional() @IsString() commentId?: string;
  @IsString() @MinLength(3) @MaxLength(300) reason: string;
}
class ResolveDto {
  @IsIn(['APPROVED', 'REJECTED']) status: 'APPROVED' | 'REJECTED';
}
class ScoreDto {
  @IsString() @MaxLength(20000) text: string;
}

@Controller('moderation')
export class ModerationController {
  constructor(private modSvc: ModerationService) {}

  @Post('flag')
  @UseGuards(JwtGuard)
  flag(@Req() req, @Body() dto: FlagDto) {
    return this.modSvc.flag(req.user.sub, dto);
  }

  @Get('queue')
  @UseGuards(RoleGuard('MOD'))
  queue(@Query('status') status = 'PENDING') {
    if (!['PENDING', 'APPROVED', 'REJECTED'].includes(status)) throw new BadRequestException('Invalid queue status');
    return this.modSvc.queue(status);
  }

  @Get('stats')
  @UseGuards(RoleGuard('MOD'))
  stats() {
    return this.modSvc.stats();
  }

  @Post('score')
  @UseGuards(RoleGuard('MOD'))
  score(@Body() dto: ScoreDto) {
    return this.modSvc.score(dto.text);
  }

  @Post('resolve/:id')
  @UseGuards(RoleGuard('MOD'))
  resolve(@Param('id') id: string, @Body() dto: ResolveDto) {
    return this.modSvc.resolve(id, dto.status);
  }

  @Post('ban/:userId')
  @UseGuards(RoleGuard('MOD'))
  ban(@Req() req, @Param('userId') userId: string) {
    return this.modSvc.setBan(req.user, userId, true);
  }

  @Post('unban/:userId')
  @UseGuards(RoleGuard('MOD'))
  unban(@Req() req, @Param('userId') userId: string) {
    return this.modSvc.setBan(req.user, userId, false);
  }
}
