import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { IsIn, IsOptional, IsString } from 'class-validator';
import { JwtGuard } from '../auth/guards';
import { VotesService } from './votes.service';

export class VoteDto {
  @IsOptional() @IsString() postId?: string;
  @IsOptional() @IsString() commentId?: string;
  @IsIn(['UP', 'DOWN']) type: 'UP' | 'DOWN';
}

@Controller('votes')
export class VotesController {
  constructor(private votes: VotesService) {}

  /** Casting the same vote twice removes it; the opposite vote flips it. */
  @Post()
  @UseGuards(JwtGuard)
  cast(@Req() req, @Body() dto: VoteDto) {
    return this.votes.cast(req.user.sub, { postId: dto.postId, commentId: dto.commentId }, dto.type);
  }
}
