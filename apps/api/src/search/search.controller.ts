import { BadRequestException, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { RoleGuard } from '../auth/guards';
import { SearchService } from './search.service';

@Controller('search')
export class SearchController {
  constructor(private search: SearchService) {}

  /** GET /search?q=term -> { posts, comments } */
  @Get()
  async query(@Query('q') q: string, @Query('category') category?: string, @Query('tag') tag?: string) {
    if (!q?.trim()) throw new BadRequestException('q is required');
    return this.search.search(q.trim().slice(0, 200), { category, tag });
  }

  @Get('posts')
  async posts(@Query('q') q: string, @Query('category') category?: string, @Query('tag') tag?: string) {
    if (!q?.trim()) throw new BadRequestException('q is required');
    return this.search.searchPosts(q.trim().slice(0, 200), { category, tag });
  }

  @Get('comments')
  async comments(@Query('q') q: string) {
    if (!q?.trim()) throw new BadRequestException('q is required');
    return this.search.searchComments(q.trim().slice(0, 200));
  }

  @Post('reindex')
  @UseGuards(RoleGuard('ADMIN'))
  reindex() {
    return this.search.reindex();
  }
}
