import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { VoteType } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';

/** Pure helper (unit tested): how a user's cast changes a score, given their existing vote. */
export function voteDelta(existing: VoteType | null, cast: VoteType): { delta: number; result: VoteType | null } {
  const v = cast === 'UP' ? 1 : -1;
  if (!existing) return { delta: v, result: cast };
  if (existing === cast) return { delta: -v, result: null }; // same vote again = undo
  return { delta: 2 * v, result: cast }; // flip
}

@Injectable()
export class VotesService {
  constructor(private prisma: PrismaService) {}

  async cast(userId: string, target: { postId?: string; commentId?: string }, type: VoteType) {
    if (!!target.postId === !!target.commentId) throw new BadRequestException('Provide exactly one of postId or commentId');
    const isPost = !!target.postId;
    const exists = isPost
      ? await this.prisma.post.findFirst({ where: { id: target.postId, hidden: false }, select: { id: true } })
      : await this.prisma.comment.findFirst({ where: { id: target.commentId, hidden: false }, select: { id: true } });
    if (!exists) throw new NotFoundException('Content not found');

    return this.prisma.$transaction(async (tx) => {
      const where = isPost ? { userId, postId: target.postId } : { userId, commentId: target.commentId };
      const existing = await tx.vote.findFirst({ where });
      const { delta, result } = voteDelta(existing?.type ?? null, type);

      if (!existing) await tx.vote.create({ data: { ...where, type } });
      else if (result === null) await tx.vote.delete({ where: { id: existing.id } });
      else await tx.vote.update({ where: { id: existing.id }, data: { type } });

      const updated = isPost
        ? await tx.post.update({ where: { id: target.postId }, data: { score: { increment: delta } }, select: { score: true } })
        : await tx.comment.update({ where: { id: target.commentId }, data: { score: { increment: delta } }, select: { score: true } });
      return { score: updated.score, myVote: result };
    });
  }
}
