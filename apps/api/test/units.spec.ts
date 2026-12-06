import { extractMentions } from '../src/common/mentions';
import { slugify } from '../src/common/slug';
import { toxicityScore, TOXICITY_THRESHOLD } from '../src/common/toxicity';
import { ChatService } from '../src/chat/chat.service';
import { CommentsService } from '../src/comments/comments.service';
import { SearchService } from '../src/search/search.service';

// Import the pure helper without pulling in Prisma at runtime.
jest.mock('@prisma/client', () => ({ PrismaClient: class {} }));
import { voteDelta } from '../src/votes/votes.service';

describe('voteDelta', () => {
  it('first vote adds/subtracts one', () => {
    expect(voteDelta(null, 'UP')).toEqual({ delta: 1, result: 'UP' });
    expect(voteDelta(null, 'DOWN')).toEqual({ delta: -1, result: 'DOWN' });
  });
  it('repeating a vote undoes it', () => {
    expect(voteDelta('UP', 'UP')).toEqual({ delta: -1, result: null });
    expect(voteDelta('DOWN', 'DOWN')).toEqual({ delta: 1, result: null });
  });
  it('flipping a vote moves the score by two', () => {
    expect(voteDelta('UP', 'DOWN')).toEqual({ delta: -2, result: 'DOWN' });
    expect(voteDelta('DOWN', 'UP')).toEqual({ delta: 2, result: 'UP' });
  });
});

describe('mentions', () => {
  it('finds unique lowercase usernames', () => {
    expect(extractMentions('hi @Alice and @bob_1, ping @alice again')).toEqual(['alice', 'bob_1']);
  });
  it('ignores email addresses', () => {
    expect(extractMentions('mail me at x@example.com')).toEqual([]);
  });
});

describe('toxicity stub', () => {
  it('passes normal text', () => expect(toxicityScore('Great post, thanks!')).toBeLessThan(TOXICITY_THRESHOLD));
  it('flags abusive text', () => expect(toxicityScore('you are an idiot and stupid')).toBeGreaterThanOrEqual(TOXICITY_THRESHOLD));
  it('flags link spam', () =>
    expect(toxicityScore('http://a.co http://b.co http://c.co http://d.co http://e.co')).toBeGreaterThanOrEqual(TOXICITY_THRESHOLD));
});

describe('slugify', () => {
  it('normalises', () => expect(slugify('  Hello, World! ')).toBe('hello-world'));
});

describe('chat history pagination', () => {
  it('returns chronological items and a cursor when an older page exists', async () => {
    const rows = [
      { id: 'newest', createdAt: new Date('2025-01-03T00:00:00.000Z') },
      { id: 'middle', createdAt: new Date('2025-01-02T00:00:00.000Z') },
      { id: 'older', createdAt: new Date('2025-01-01T00:00:00.000Z') },
    ];
    const prisma = {
      room: { findUnique: jest.fn().mockResolvedValue({ id: 'room', kind: 'CHANNEL', members: [] }) },
      roomMember: { upsert: jest.fn() },
      message: { findMany: jest.fn().mockResolvedValue(rows) },
    };
    const service = new ChatService(prisma as any, {} as any);
    const page = await service.messages('user', 'room', undefined, 2);
    expect(page.items.map((item) => item.id)).toEqual(['middle', 'newest']);
    expect(page.nextCursor).toBe('2025-01-02T00:00:00.000Z');
    expect(prisma.message.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 3, orderBy: { createdAt: 'desc' } }));
  });
});

describe('comment thread validation', () => {
  it('does not allow replies to a soft-deleted parent', async () => {
    const prisma = {
      post: { findFirst: jest.fn().mockResolvedValue({ id: 'post', authorId: 'owner' }) },
      comment: { findUnique: jest.fn().mockResolvedValue({ id: 'parent', postId: 'post', hidden: false, deletedAt: new Date(), authorId: 'owner' }), create: jest.fn() },
    };
    const service = new CommentsService(prisma as any, {} as any, {} as any, {} as any);
    await expect(service.add({ sub: 'user', role: 'MEMBER', username: 'user' }, { postId: 'post', parentId: 'parent', contentMd: 'reply' }))
      .rejects.toThrow('Invalid parent comment');
    expect(prisma.comment.create).not.toHaveBeenCalled();
  });
});

describe('search empty-index fallback', () => {
  it('uses PostgreSQL results and safe marker highlights when Meilisearch has no hits', async () => {
    const post = {
      id: 'post', title: 'Welcome home', contentMd: 'A welcome message', category: { name: 'General', slug: 'general' },
      tags: [], author: { username: 'alice' }, score: 2, createdAt: new Date('2025-01-01T00:00:00.000Z'),
    };
    const prisma = {
      post: { findMany: jest.fn().mockResolvedValue([post]) },
      comment: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new SearchService(prisma as any);
    (service as any).client = { index: () => ({ search: async () => ({ hits: [] }) }) };
    const result = await service.search('welcome');
    expect(result.engine).toBe('postgres');
    expect(result.posts[0]._formatted.title).toContain('\u0001Welcome\u0002');
    expect(prisma.post.findMany).toHaveBeenCalled();
  });
});
