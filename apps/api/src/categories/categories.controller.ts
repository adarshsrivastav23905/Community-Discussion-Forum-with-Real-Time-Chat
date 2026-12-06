import { Body, ConflictException, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { RoleGuard } from '../auth/guards';
import { PrismaService } from '../common/prisma.service';
import { slugify } from '../common/slug';

class CreateCategoryDto {
  @IsString() @MinLength(2) @MaxLength(40) name: string;
  @IsOptional() @IsString() @MaxLength(200) desc?: string;
}

@Controller('categories')
export class CategoriesController {
  constructor(private prisma: PrismaService) {}

  @Get()
  list() {
    return this.prisma.category.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { posts: true } } } });
  }

  @Post()
  @UseGuards(RoleGuard('ADMIN'))
  async create(@Body() dto: CreateCategoryDto) {
    const slug = slugify(dto.name);
    if (await this.prisma.category.findFirst({ where: { OR: [{ slug }, { name: dto.name }] } })) throw new ConflictException('Category exists');
    return this.prisma.category.create({ data: { name: dto.name, slug, desc: dto.desc } });
  }
}

@Controller('tags')
export class TagsController {
  constructor(private prisma: PrismaService) {}

  /** Most-used tags first. */
  @Get()
  list() {
    return this.prisma.tag.findMany({ orderBy: { posts: { _count: 'desc' } }, take: 30, include: { _count: { select: { posts: true } } } });
  }
}
