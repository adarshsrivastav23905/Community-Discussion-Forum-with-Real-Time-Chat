// Smoke test: boots the real AppModule (DI, guards, validation, routing) with Prisma and Redis stubbed,
// so it runs without Postgres/Redis. Full-stack behaviour is covered by the Playwright flow in apps/web/e2e.
process.env.DISABLE_JOBS = 'true';
process.env.JWT_SECRET = 'test-secret';

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma.service';
import { REDIS } from '../src/common/redis';

const member = { id: 'u1', role: 'MEMBER', banned: false, username: 'alice', email: 'a@x.io', name: null, avatarUrl: null };
const prismaStub: any = {
  $connect: async () => undefined,
  category: { findMany: async () => [{ id: 'c1', name: 'General', slug: 'general', _count: { posts: 0 } }] },
  room: { upsert: async () => ({}) },
  webhook: { findMany: async () => [] },
  user: {
    findUnique: async () => member,
    findFirst: async () => null,
    create: async ({ data }) => ({ ...member, ...data }),
  },
};

describe('API smoke', () => {
  let app: INestApplication;
  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService).useValue(prismaStub)
      .overrideProvider(REDIS).useValue({ publish: async () => 0 })
      .compile();
    app = mod.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });
  afterAll(() => app.close());

  it('lists categories publicly', async () => {
    const r = await request(app.getHttpServer()).get('/api/categories').expect(200);
    expect(r.body[0].name).toBe('General');
  });

  it('rejects invalid registration (DTO validation)', async () => {
    await request(app.getHttpServer()).post('/api/auth/register').send({ email: 'nope', username: 'x', password: '1' }).expect(400);
  });

  it('registers and returns a token usable on protected routes', async () => {
    const reg = await request(app.getHttpServer()).post('/api/auth/register')
      .send({ email: 'a@x.io', username: 'alice', password: 'password123' }).expect(201);
    expect(reg.body.token).toBeTruthy();
    await request(app.getHttpServer()).get('/api/auth/me').expect(401);
    await request(app.getHttpServer()).get('/api/auth/me').set('Authorization', `Bearer ${reg.body.token}`).expect(200);
  });

  it('enforces roles: a MEMBER cannot read the mod queue', async () => {
    const reg = await request(app.getHttpServer()).post('/api/auth/register')
      .send({ email: 'b@x.io', username: 'bobby', password: 'password123' });
    await request(app.getHttpServer()).get('/api/moderation/queue').set('Authorization', `Bearer ${reg.body.token}`).expect(403);
  });

  it('requires a search query', async () => {
    await request(app.getHttpServer()).get('/api/search').expect(400);
  });

  it('rejects an invalid vote type before touching the database', async () => {
    const reg = await request(app.getHttpServer()).post('/api/auth/register')
      .send({ email: 'c@x.io', username: 'carol', password: 'password123' });
    await request(app.getHttpServer()).post('/api/votes').set('Authorization', `Bearer ${reg.body.token}`).send({ postId: 'p1', type: 'SIDEWAYS' }).expect(400);
  });
});
