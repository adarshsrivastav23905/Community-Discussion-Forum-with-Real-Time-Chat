import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function main() {
  const hash = await bcrypt.hash('password123', 10);
  const mk = (username: string, role: Role) =>
    prisma.user.upsert({
      where: { email: `${username}@example.com` },
      update: {},
      create: { email: `${username}@example.com`, username, name: username, password: hash, role },
    });
  const [admin, mod, member] = await Promise.all([mk('admin', 'ADMIN'), mk('mod', 'MOD'), mk('alice', 'MEMBER')]);

  const cats = await Promise.all(
    ['General', 'Help & Support', 'Showcase'].map((name) =>
      prisma.category.upsert({ where: { slug: slug(name) }, update: {}, create: { name, slug: slug(name) } }),
    ),
  );

  for (const name of ['general', 'random', 'help']) {
    await prisma.room.upsert({
      where: { slug: name },
      update: {},
      create: { kind: 'CHANNEL', name: `#${name}`, slug: name },
    });
  }

  if ((await prisma.post.count()) === 0) {
    const post = await prisma.post.create({
      data: {
        authorId: admin.id,
        categoryId: cats[0].id,
        title: 'Welcome to the community',
        contentMd: '## Hello!\n\nIntroduce yourself below, then hop into **#general** for live chat.\n\nTip: mention people with `@alice`.',
        tags: { connectOrCreate: [{ where: { slug: 'welcome' }, create: { name: 'welcome', slug: 'welcome' } }] },
      },
    });
    await prisma.comment.create({ data: { postId: post.id, authorId: member.id, contentMd: 'Glad to be here! 👋' } });
  }
  console.log('Seeded. Users: admin / mod / alice  (password: password123)', { mod: mod.id });
}

main().finally(() => prisma.$disconnect());
