import { Body, Controller, Get, NotFoundException, Param, Patch, Query, Req, UseGuards } from '@nestjs/common';
import { IsBoolean, IsOptional, IsString, IsUrl, MaxLength } from 'class-validator';
import { JwtGuard } from '../auth/guards';
import { PrismaService } from '../common/prisma.service';

class UpdateMeDto {
  @IsOptional() @IsString() @MaxLength(60) name?: string;
  @IsOptional() @IsString() @MaxLength(300) bio?: string;
  @IsOptional() @IsUrl({ require_protocol: true, require_tld: false }) avatarUrl?: string;
  @IsOptional() @IsBoolean() digestOptIn?: boolean;
}

const PUBLIC = { id: true, username: true, name: true, avatarUrl: true, bio: true, role: true, createdAt: true };

@Controller('users')
export class UsersController {
  constructor(private prisma: PrismaService) {}

  /** Username lookup (used to start DMs). */
  @Get()
  find(@Query('q') q = '') {
    if (!q.trim()) return [];
    return this.prisma.user.findMany({
      where: { banned: false, username: { startsWith: q.trim(), mode: 'insensitive' } },
      select: { id: true, username: true, name: true, avatarUrl: true },
      take: 10,
    });
  }

  @Get('me/bookmarks')
  @UseGuards(JwtGuard)
  async bookmarks(@Req() req) {
    const rows = await this.prisma.bookmark.findMany({
      where: { userId: req.user.sub, post: { hidden: false } },
      orderBy: { createdAt: 'desc' },
      include: { post: { include: { author: { select: { id: true, username: true, name: true, avatarUrl: true } }, category: true, tags: true, _count: { select: { comments: { where: { deletedAt: null, hidden: false } } } } } } },
    });
    return rows.map(({ post }) => post);
  }

  @Patch('me')
  @UseGuards(JwtGuard)
  update(@Req() req, @Body() dto: UpdateMeDto) {
    return this.prisma.user.update({ where: { id: req.user.sub }, data: dto, select: { ...PUBLIC, digestOptIn: true } });
  }

  @Get('me')
  @UseGuards(JwtGuard)
  me(@Req() req) {
    return this.prisma.user.findUnique({ where: { id: req.user.sub }, select: { ...PUBLIC, digestOptIn: true } });
  }

  @Get(':username')
  async profile(@Param('username') username: string) {
    const user = await this.prisma.user.findFirst({
      where: { username: { equals: username, mode: 'insensitive' }, banned: false },
      select: {
        ...PUBLIC,
        _count: { select: { posts: { where: { hidden: false } }, comments: { where: { hidden: false, deletedAt: null } } } },
        posts: { where: { hidden: false }, orderBy: { createdAt: 'desc' }, take: 10, include: { category: true, tags: true, _count: { select: { comments: { where: { deletedAt: null, hidden: false } } } } } },
      },
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }
}
