import { BadRequestException, Body, Controller, Delete, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { IsOptional, IsString, Length } from 'class-validator';
import { JwtGuard } from '../auth/guards';
import { CommentsService } from './comments.service';

class CreateCommentDto {
  @IsString() postId: string;
  @IsString() @Length(1, 5000) contentMd: string;
  @IsOptional() @IsString() parentId?: string;
}

@Controller('comments')
export class CommentsController {
  constructor(private commentsSvc: CommentsService) {}

  @Get()
  list(@Query('postId') postId: string) {
    if (!postId) throw new BadRequestException('postId is required');
    return this.commentsSvc.list(postId);
  }

  @Post()
  @UseGuards(JwtGuard)
  comment(@Req() req, @Body() dto: CreateCommentDto) {
    return this.commentsSvc.add(req.user, dto);
  }

  @Delete(':id')
  @UseGuards(JwtGuard)
  remove(@Req() req, @Param('id') id: string) {
    return this.commentsSvc.remove(req.user, id);
  }
}
