import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { slugify } from '../common/slug';
import { ModerationService } from '../moderation/moderation.service';
import { NotifyService } from '../notify/notify.service';
import { SearchService } from '../search/search.service';

const AUTHOR = { id: true, username: true, name: true, avatarUrl: true };
export const POST_INCLUDE = {
  author: { select: AUTHOR },
  category: true,
  tags: true,
  _count: { select: { comments: { where: { deletedAt: null, hidden: false } } } },
};

type Actor = { sub: string; role: string; username: string };

@Injectable()
export class PostsService {
  constructor(
    private prisma: PrismaService,
    private notify: NotifyService,
    private search: SearchService,
    private moderation: ModerationService,
  ) {}

  async list(opts: { page: number; take: number; tag?: string; category?: string; sort?: string; userId?: string }) {
    const where: any = { hidden: false };
    if (opts.tag) where.tags = { some: { slug: opts.tag } };
    if (opts.category) where.category = { slug: opts.category };
    const orderBy: any = opts.sort === 'top' ? [{ score: 'desc' }, { createdAt: 'desc' }] : [{ createdAt: 'desc' }];
    const state = opts.userId ? {
      votes: { where: { userId: opts.userId }, select: { type: true } },
      bookmarks: { where: { userId: opts.userId }, select: { id: true } },
    } : {};
    const include = { ...POST_INCLUDE, ...state };
    const total = await this.prisma.post.count({ where });
    const normalize = (rows: any[]) => rows.map((row) => {
      const { votes, bookmarks, ...post } = row;
      return opts.userId ? { ...post, myVote: votes?.[0]?.type ?? null, bookmarked: !!bookmarks?.length } : post;
    });

    if (opts.sort === 'hot') {
      const candidates = await this.prisma.post.findMany({ where, orderBy: { createdAt: 'desc' }, take: 500, include });
      const ranked = normalize(candidates).sort((a, b) => {
        const score = (p: any) => Math.sign(p.score) * Math.log10(Math.max(Math.abs(p.score), 1)) + new Date(p.createdAt).getTime() / 45_000_000;
        return score(b) - score(a);
      });
      const offset = (opts.page - 1) * opts.take;
      return { items: ranked.slice(offset, offset + opts.take), total, page: opts.page, pageSize: opts.take };
    }

    const rows = await this.prisma.post.findMany({
      where, orderBy, skip: (opts.page - 1) * opts.take, take: opts.take, include,
    });
    return { items: normalize(rows), total, page: opts.page, pageSize: opts.take };
  }

  async get(id: string, userId?: string) {
    const post = await this.prisma.post.findFirst({
      where: { id, hidden: false },
      include: {
        ...POST_INCLUDE,
        ...(userId ? {
          votes: { where: { userId }, select: { type: true } },
          bookmarks: { where: { userId }, select: { id: true } },
        } : {}),
      },
    });
    if (!post) throw new NotFoundException('Post not found');
    const { votes, bookmarks, ...result } = post as any;
    return userId ? { ...result, myVote: votes?.[0]?.type ?? null, bookmarked: !!bookmarks?.length } : result;
  }

  async create(actor: Actor, dto: { title: string; contentMd: string; categoryId: string; tags?: string[] }) {
    const category = await this.prisma.category.findUnique({ where: { id: dto.categoryId } });
    if (!category) throw new BadRequestException('Unknown category');
    const slugs = [...new Set((dto.tags ?? []).map(slugify).filter(Boolean))].slice(0, 5);
    const post = await this.prisma.post.create({
      data: {
        authorId: actor.sub,
        categoryId: dto.categoryId,
        title: dto.title.trim(),
        contentMd: dto.contentMd,
        tags: { connectOrCreate: slugs.map((s) => ({ where: { slug: s }, create: { name: s, slug: s } })) },
      },
      include: POST_INCLUDE,
    });
    // Side effects never block or fail the request.
    await Promise.allSettled([
      this.moderation.screen(`${post.title}\n${post.contentMd}`, { postId: post.id }),
      this.search.indexPost(post),
      this.notify.mentions(`${post.title}\n${post.contentMd}`, { id: actor.sub, username: actor.username }, { postId: post.id, title: post.title }),
      this.notify.emit('post.created', { id: post.id, title: post.title, author: actor.username }),
    ]);
    return post;
  }

  private async mustOwnOrMod(actor: Actor, id: string) {
    const post = await this.prisma.post.findUnique({ where: { id } });
    if (!post) throw new NotFoundException('Post not found');
    if (post.authorId !== actor.sub && actor.role === 'MEMBER') throw new ForbiddenException('Not your post');
    return post;
  }

  async update(actor: Actor, id: string, dto: { title?: string; contentMd?: string }) {
    await this.mustOwnOrMod(actor, id);
    const post = await this.prisma.post.update({ where: { id }, data: dto, include: POST_INCLUDE });
    await this.search.indexPost(post);
    return post;
  }

  async remove(actor: Actor, id: string) {
    await this.mustOwnOrMod(actor, id);
    await this.prisma.post.delete({ where: { id } });
    await this.search.removePost(id);
    return { ok: true };
  }

  async toggleBookmark(userId: string, postId: string) {
    await this.get(postId);
    const existing = await this.prisma.bookmark.findUnique({ where: { userId_postId: { userId, postId } } });
    if (existing) {
      await this.prisma.bookmark.delete({ where: { id: existing.id } });
      return { bookmarked: false };
    }
    await this.prisma.bookmark.create({ data: { userId, postId } });
    return { bookmarked: true };
  }

  bookmarks(userId: string) {
    return this.prisma.bookmark
      .findMany({ where: { userId, post: { hidden: false } }, orderBy: { createdAt: 'desc' }, include: { post: { include: POST_INCLUDE } } })
      .then((rows) => rows.map((r) => r.post));
  }
}
