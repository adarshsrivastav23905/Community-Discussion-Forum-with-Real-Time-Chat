import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { ModerationService } from '../moderation/moderation.service';
import { NotifyService } from '../notify/notify.service';
import { SearchService } from '../search/search.service';

type Actor = { sub: string; role: string; username: string };
const AUTHOR = { select: { id: true, username: true, name: true, avatarUrl: true } };

@Injectable()
export class CommentsService {
  constructor(
    private prisma: PrismaService,
    private notify: NotifyService,
    private search: SearchService,
    private moderation: ModerationService,
  ) {}

  /** Flat list, oldest first; the client nests by parentId. */
  async list(postId: string) {
    const comments = await this.prisma.comment.findMany({ where: { postId }, orderBy: { createdAt: 'asc' }, include: { author: AUTHOR } });
    return comments.map((comment) => comment.hidden || comment.deletedAt
      ? { ...comment, contentMd: '[removed]', author: { ...comment.author, username: 'deleted', name: null, avatarUrl: null } }
      : comment);
  }

  async add(actor: Actor, dto: { postId: string; contentMd: string; parentId?: string }) {
    const post = await this.prisma.post.findFirst({ where: { id: dto.postId, hidden: false } });
    if (!post) throw new NotFoundException('Post not found');
    let parent = null;
    if (dto.parentId) {
      parent = await this.prisma.comment.findUnique({ where: { id: dto.parentId } });
      if (!parent || parent.hidden || parent.deletedAt || parent.postId !== dto.postId) throw new BadRequestException('Invalid parent comment');
      let ancestor = parent;
      let parentDepth = 0;
      while (ancestor) {
        parentDepth += 1;
        if (parentDepth > 6) throw new BadRequestException('Comment threads are limited to 6 levels');
        ancestor = ancestor.parentId
          ? await this.prisma.comment.findUnique({ where: { id: ancestor.parentId }, select: { parentId: true } })
          : null;
      }
      if (parentDepth >= 6) throw new BadRequestException('Comment threads are limited to 6 levels');
    }
    const comment = await this.prisma.$transaction(async (tx) => {
      const created = await tx.comment.create({
        data: { postId: dto.postId, authorId: actor.sub, contentMd: dto.contentMd, parentId: dto.parentId },
        include: { author: AUTHOR },
      });
      await tx.post.update({ where: { id: post.id }, data: { commentCount: { increment: 1 } } });
      return created;
    });

    const snippet = dto.contentMd.slice(0, 120);
    const mentioned = await this.notify.mentions(dto.contentMd, { id: actor.sub, username: actor.username }, { postId: post.id, commentId: comment.id, snippet }).catch(() => [] as string[]);
    const replyTo = parent ? parent.authorId : post.authorId;
    if (replyTo !== actor.sub && !mentioned.includes(replyTo)) {
      await this.notify.create(replyTo, 'reply', { postId: post.id, commentId: comment.id, by: actor.username, snippet }).catch(() => null);
    }
    await Promise.allSettled([
      this.moderation.screen(dto.contentMd, { commentId: comment.id }),
      this.search.indexComment(comment),
      this.notify.emit('comment.created', { id: comment.id, postId: post.id, author: actor.username }),
    ]);
    return comment;
  }

  async remove(actor: Actor, id: string) {
    const c = await this.prisma.comment.findUnique({ where: { id } });
    if (!c) throw new NotFoundException('Comment not found');
    if (c.authorId !== actor.sub && actor.role === 'MEMBER') throw new ForbiddenException('Not your comment');
    if (c.deletedAt) throw new BadRequestException('Comment already deleted');
    await this.prisma.$transaction(async (tx) => {
      await tx.comment.update({ where: { id }, data: { deletedAt: new Date(), contentMd: '' } });
      await tx.post.update({ where: { id: c.postId }, data: { commentCount: { decrement: 1 } } });
    });
    await this.search.removeComment(id);
    return { ok: true };
  }
}
