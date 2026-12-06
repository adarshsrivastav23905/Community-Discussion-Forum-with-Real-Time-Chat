import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { TOXICITY_THRESHOLD, toxicityScore } from '../common/toxicity';
import { NotifyService } from '../notify/notify.service';
import { SearchService } from '../search/search.service';

@Injectable()
export class ModerationService {
  private log = new Logger('Moderation');
  constructor(private prisma: PrismaService, private notify: NotifyService, private search: SearchService) {}

  async flag(reporterId: string, dto: { postId?: string; commentId?: string; reason: string }) {
    if (!!dto.postId === !!dto.commentId) throw new BadRequestException('Provide exactly one of postId or commentId');
    const target = dto.postId
      ? await this.prisma.post.findUnique({ where: { id: dto.postId } })
      : await this.prisma.comment.findUnique({ where: { id: dto.commentId } });
    if (!target) throw new NotFoundException('Content not found');
    const dup = await this.prisma.flag.findFirst({
      where: { reporterId, status: 'PENDING', targetPostId: dto.postId ?? null, targetCommentId: dto.commentId ?? null },
    });
    if (dup) throw new ConflictException('You already flagged this');
    const flag = await this.prisma.flag.create({
      data: { reporterId, reason: dto.reason, targetPostId: dto.postId, targetCommentId: dto.commentId },
    });
    this.notify.emit('flag.created', { id: flag.id, reason: flag.reason, targetPostId: flag.targetPostId, targetCommentId: flag.targetCommentId })
      .catch((e) => this.log.warn(`flag webhook failed: ${e.message}`));
    return flag;
  }

  queue(status = 'PENDING') {
    return this.prisma.flag.findMany({
      where: { status },
      orderBy: [{ toxicityScore: 'desc' }, { createdAt: 'asc' }],
      take: 100,
      include: {
        reporter: { select: { username: true } },
        targetPost: { select: { id: true, title: true, contentMd: true, author: { select: { username: true } } } },
        targetComment: { select: { id: true, postId: true, contentMd: true, author: { select: { username: true } } } },
      },
    });
  }

  async stats() {
    const [pending, autoFlagged, removed] = await Promise.all([
      this.prisma.flag.count({ where: { status: 'PENDING' } }),
      this.prisma.flag.count({ where: { reporterId: null } }),
      this.prisma.flag.count({ where: { status: 'REJECTED' } }),
    ]);
    return { pending, autoFlagged, removed };
  }

  score(text: string) {
    return { score: toxicityScore(text), threshold: TOXICITY_THRESHOLD };
  }

  async triage() {
    const pending = await this.prisma.flag.findMany({
      where: { status: 'PENDING' },
      select: { id: true, targetPostId: true, targetCommentId: true, toxicityScore: true },
    });
    const groups = new Map<string, typeof pending>();
    for (const flag of pending) {
      const key = flag.targetPostId ? `post:${flag.targetPostId}` : `comment:${flag.targetCommentId}`;
      groups.set(key, [...(groups.get(key) ?? []), flag]);
    }
    let hidden = 0;
    for (const flags of groups.values()) {
      if (flags.length < 3 && Math.max(...flags.map((f) => f.toxicityScore)) < 0.9) continue;
      await this.resolve(flags[0].id, 'REJECTED');
      hidden += 1;
    }
    return { hidden };
  }

  /**
   * APPROVED = the content is fine (flag dismissed, content stays).
   * REJECTED = the flag is upheld (content is hidden and removed from search; author is told).
   * All other pending flags on the same target get the same verdict.
   */
  async resolve(id: string, status: 'APPROVED' | 'REJECTED') {
    const flag = await this.prisma.flag.findUnique({ where: { id } });
    if (!flag) throw new NotFoundException('Flag not found');
    if (flag.status !== 'PENDING') throw new ConflictException('Flag already resolved');
    await this.prisma.flag.updateMany({
      where: { status: 'PENDING', targetPostId: flag.targetPostId, targetCommentId: flag.targetCommentId },
      data: { status },
    });
    if (status === 'REJECTED') {
      if (flag.targetPostId) {
        const p = await this.prisma.post.update({ where: { id: flag.targetPostId }, data: { hidden: true } });
        await this.search.removePost(p.id);
        await this.notify.create(p.authorId, 'system', { message: 'A moderator removed your post.', title: p.title });
      } else if (flag.targetCommentId) {
        const c = await this.prisma.comment.update({ where: { id: flag.targetCommentId }, data: { hidden: true } });
        await this.search.removeComment(c.id);
        await this.notify.create(c.authorId, 'system', { message: 'A moderator removed your comment.', postId: c.postId });
      }
    }
    return { id, status };
  }

  async setBan(actor: { sub: string; role: string }, userId: string, banned: boolean) {
    if (userId === actor.sub) throw new BadRequestException('You cannot ban yourself');
    const target = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!target) throw new NotFoundException('User not found');
    if (target.role !== 'MEMBER' && actor.role !== 'ADMIN') throw new ForbiddenException('Only admins can ban staff');
    await this.prisma.user.update({ where: { id: userId }, data: { banned } });
    if (banned) await this.notify.revokeSockets(userId, 'Your account has been banned');
    return { id: userId, banned };
  }

  /** Auto-flag content that looks abusive or spammy (flagged, not removed: a human decides). */
  async screen(text: string, target: { postId?: string; commentId?: string }) {
    const score = toxicityScore(text);
    if (score < TOXICITY_THRESHOLD) return null;
    const flag = await this.prisma.flag.create({
      data: { reason: `auto: toxicity/spam score ${score.toFixed(2)}`, toxicityScore: score, targetPostId: target.postId, targetCommentId: target.commentId },
    });
    this.notify.emit('flag.created', { id: flag.id, reason: flag.reason, targetPostId: target.postId, targetCommentId: target.commentId })
      .catch((e) => this.log.warn(`auto-flag webhook failed: ${e.message}`));
    return flag;
  }
}
