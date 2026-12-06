import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { MeiliSearch } from 'meilisearch';
import { PrismaService } from '../common/prisma.service';

export const toPostDoc = (p: any) => ({
  id: p.id,
  title: p.title,
  contentMd: p.contentMd,
  category: p.category?.name,
  categorySlug: p.category?.slug,
  tags: (p.tags ?? []).map((t) => t.name),
  tagSlugs: (p.tags ?? []).map((t) => t.slug),
  author: p.author?.username,
  score: p.score,
  createdAt: new Date(p.createdAt).getTime(),
});

export const toCommentDoc = (c: any) => ({
  id: c.id,
  postId: c.postId,
  contentMd: c.contentMd,
  author: c.author?.username,
  createdAt: new Date(c.createdAt).getTime(),
});

@Injectable()
export class SearchService implements OnModuleInit {
  private log = new Logger('Search');
  private client = new MeiliSearch({ host: process.env.MEILI_HOST ?? 'http://localhost:7700', apiKey: process.env.MEILI_KEY || undefined });

  constructor(private prisma: PrismaService) {}

  async onModuleInit() {
    await this.safe(async () => {
      await this.client.createIndex('posts', { primaryKey: 'id' });
      await this.client.createIndex('comments', { primaryKey: 'id' });
      await this.client.index('posts').updateSettings({
        searchableAttributes: ['title', 'tags', 'contentMd', 'author', 'category'],
        filterableAttributes: ['tagSlugs', 'categorySlug', 'author'],
        sortableAttributes: ['createdAt', 'score'],
      });
      await this.client.index('comments').updateSettings({ searchableAttributes: ['contentMd', 'author'] });
    });
  }

  /** Search must never take the forum down: log and carry on. */
  private async safe<T>(fn: () => Promise<T>): Promise<T | undefined> {
    try {
      return await fn();
    } catch (e: any) {
      this.log.warn(`Meilisearch unavailable: ${e.message}`);
    }
  }

  indexPost(p: any) { return this.safe(() => this.client.index('posts').addDocuments([toPostDoc(p)])); }
  removePost(id: string) { return this.safe(() => this.client.index('posts').deleteDocument(id)); }
  indexComment(c: any) { return this.safe(() => this.client.index('comments').addDocuments([toCommentDoc(c)])); }
  removeComment(id: string) { return this.safe(() => this.client.index('comments').deleteDocument(id)); }

  private markerHighlight(text: string, q: string) {
    const index = text.toLocaleLowerCase().indexOf(q.toLocaleLowerCase());
    if (index < 0) return text.slice(0, 180);
    const start = Math.max(0, index - 70);
    const end = Math.min(text.length, index + q.length + 110);
    return `${start ? '…' : ''}${text.slice(start, index)}\u0001${text.slice(index, index + q.length)}\u0002${text.slice(index + q.length, end)}${end < text.length ? '…' : ''}`;
  }

  private async postgresSearch(q: string, filters: { category?: string; tag?: string }) {
    const posts = await this.prisma.post.findMany({
      where: {
        hidden: false,
        ...(filters.category ? { category: { slug: filters.category } } : {}),
        ...(filters.tag ? { tags: { some: { slug: filters.tag } } } : {}),
        OR: [
          { title: { contains: q, mode: 'insensitive' } },
          { contentMd: { contains: q, mode: 'insensitive' } },
          { tags: { some: { name: { contains: q, mode: 'insensitive' } } } },
        ],
      },
      orderBy: [{ score: 'desc' }, { createdAt: 'desc' }],
      take: 25,
      include: { category: true, tags: true, author: { select: { username: true } } },
    });
    const comments = await this.prisma.comment.findMany({
      where: {
        hidden: false,
        deletedAt: null,
        post: { hidden: false, ...(filters.category ? { category: { slug: filters.category } } : {}) },
        ...(filters.tag ? { post: { hidden: false, tags: { some: { slug: filters.tag } }, ...(filters.category ? { category: { slug: filters.category } } : {}) } } : {}),
        contentMd: { contains: q, mode: 'insensitive' },
      },
      orderBy: { createdAt: 'desc' },
      take: 15,
      include: { author: { select: { username: true } } },
    });
    return {
      posts: posts.map((p) => ({ ...toPostDoc(p), _formatted: { title: this.markerHighlight(p.title, q), contentMd: this.markerHighlight(p.contentMd, q) } })),
      comments: comments.map((c) => ({ ...toCommentDoc(c), _formatted: { contentMd: this.markerHighlight(c.contentMd, q) } })),
    };
  }

  async search(q: string, filters: { category?: string; tag?: string } = {}) {
    const started = Date.now();
    const filter = [
      ...(filters.category ? [`categorySlug = ${JSON.stringify(filters.category)}`] : []),
      ...(filters.tag ? [`tagSlugs = ${JSON.stringify(filters.tag)}`] : []),
    ];
    const [postResults, commentResults] = await Promise.all([
      this.safe(() => this.client.index('posts').search(q, {
        limit: 25, filter, attributesToHighlight: ['title', 'contentMd'],
        highlightPreTag: '\u0001', highlightPostTag: '\u0002',
      })),
      this.safe(() => this.client.index('comments').search(q, {
        limit: 15, attributesToHighlight: ['contentMd'],
        highlightPreTag: '\u0001', highlightPostTag: '\u0002',
      })),
    ]);
    if (postResults && commentResults && (postResults.hits.length > 0 || commentResults.hits.length > 0)) {
      return { posts: postResults.hits, comments: commentResults.hits, degraded: false, engine: 'meilisearch', tookMs: Date.now() - started };
    }
    const fallback = await this.postgresSearch(q, filters);
    return { ...fallback, degraded: !postResults || !commentResults, engine: 'postgres', tookMs: Date.now() - started };
  }

  async searchPosts(q: string, filters: { category?: string; tag?: string } = {}) {
    return (await this.search(q, filters)).posts;
  }

  async searchComments(q: string) {
    return (await this.search(q)).comments;
  }

  /** Rebuild both indexes from Postgres. */
  async reindex() {
    const posts = await this.prisma.post.findMany({ where: { hidden: false }, include: { category: true, tags: true, author: true } });
    const comments = await this.prisma.comment.findMany({ where: { hidden: false, deletedAt: null }, include: { author: true } });
    await this.safe(async () => {
      await this.client.index('posts').addDocuments(posts.map(toPostDoc));
      await this.client.index('comments').addDocuments(comments.map(toCommentDoc));
    });
    return { posts: posts.length, comments: comments.length };
  }
}
