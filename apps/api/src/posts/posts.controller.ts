import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ArrayMaxSize, IsArray, IsIn, IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { JwtGuard, OptionalJwtGuard } from '../auth/guards';
import { VotesService } from '../votes/votes.service';
import { PostsService } from './posts.service';

class CreatePostDto {
  @IsString() @Length(3, 200) title: string;
  @IsString() @Length(1, 20000) contentMd: string;
  @IsString() categoryId: string;
  @IsOptional() @IsArray() @ArrayMaxSize(5) @IsString({ each: true }) @MaxLength(30, { each: true }) tags?: string[];
}
class UpdatePostDto {
  @IsOptional() @IsString() @Length(3, 200) title?: string;
  @IsOptional() @IsString() @Length(1, 20000) contentMd?: string;
}
class VoteBody {
  @IsIn(['UP', 'DOWN']) type: 'UP' | 'DOWN';
}

@Controller('posts')
export class PostsController {
  constructor(private postsSvc: PostsService, private votes: VotesService) {}

  @Get()
  @UseGuards(OptionalJwtGuard)
  list(@Req() req, @Query('page') page = '1', @Query('take') take = '20', @Query('tag') tag?: string, @Query('category') category?: string, @Query('sort') sort?: string) {
    const validSort = ['new', 'top', 'hot'].includes(sort ?? '') ? sort : 'new';
    return this.postsSvc.list({
      page: Math.max(1, parseInt(page) || 1),
      take: Math.min(Math.max(parseInt(take) || 20, 1), 50),
      tag, category, sort: validSort, userId: req.user?.sub,
    });
  }

  // Declared before ':id' so "bookmarks" isn't treated as an id.
  @Get('bookmarks/mine')
  @UseGuards(JwtGuard)
  mine(@Req() req) {
    return this.postsSvc.bookmarks(req.user.sub);
  }

  @Get(':id')
  @UseGuards(OptionalJwtGuard)
  get(@Req() req, @Param('id') id: string) {
    return this.postsSvc.get(id, req.user?.sub);
  }

  @Post()
  @UseGuards(JwtGuard)
  create(@Req() req, @Body() dto: CreatePostDto) {
    return this.postsSvc.create(req.user, dto);
  }

  @Patch(':id')
  @UseGuards(JwtGuard)
  update(@Req() req, @Param('id') id: string, @Body() dto: UpdatePostDto) {
    return this.postsSvc.update(req.user, id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtGuard)
  remove(@Req() req, @Param('id') id: string) {
    return this.postsSvc.remove(req.user, id);
  }

  @Post(':id/vote')
  @UseGuards(JwtGuard)
  vote(@Req() req, @Param('id') id: string, @Body() dto: VoteBody) {
    return this.votes.cast(req.user.sub, { postId: id }, dto.type);
  }

  @Post(':id/bookmark')
  @UseGuards(JwtGuard)
  bookmark(@Req() req, @Param('id') id: string) {
    return this.postsSvc.toggleBookmark(req.user.sub, id);
  }
}
