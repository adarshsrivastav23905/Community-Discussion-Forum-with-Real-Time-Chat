import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../common/prisma.service';
import { LoginDto, RegisterDto } from './dto';

const publicUser = (u: any) => ({ id: u.id, email: u.email, username: u.username, name: u.name, avatarUrl: u.avatarUrl, role: u.role });

@Injectable()
export class AuthService {
  constructor(private prisma: PrismaService, private jwt: JwtService) {}

  sign(user: { id: string; role: string; username: string }) {
    // Payload is read by both the API guard and the WS gateway.
    return this.jwt.sign({ sub: user.id, role: user.role, username: user.username }, { expiresIn: '7d' });
  }

  async register(dto: RegisterDto) {
    const exists = await this.prisma.user.findFirst({
      where: { OR: [{ email: dto.email.toLowerCase() }, { username: { equals: dto.username, mode: 'insensitive' } }] },
    });
    if (exists) throw new ConflictException('Email or username already in use');
    const user = await this.prisma.user.create({
      data: { email: dto.email.toLowerCase(), username: dto.username, name: dto.name, password: await bcrypt.hash(dto.password, 10) },
    });
    return { token: this.sign(user), user: publicUser(user) };
  }

  async validate(identity: { email?: string; username?: string }, password: string) {
    const email = identity.email?.trim().toLowerCase();
    const username = identity.username?.trim();
    if (!email && !username) throw new UnauthorizedException('Enter your email or username');
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [
          ...(email ? [{ email }] : []),
          ...(username ? [{ username: { equals: username, mode: 'insensitive' as const } }] : []),
        ],
      },
    });
    if (!user || !(await bcrypt.compare(password, user.password))) throw new UnauthorizedException('Invalid email or password');
    if (user.banned) throw new UnauthorizedException('This account is banned');
    return user;
  }

  async login(dto: LoginDto) {
    const user = await this.validate(dto, dto.password);
    return { token: this.sign(user), user: publicUser(user) };
  }

  async me(userId: string) {
    return publicUser(await this.prisma.user.findUnique({ where: { id: userId } }));
  }

  /** Issue a fresh token for a still-valid one (simple rotation). */
  async refresh(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.banned) throw new UnauthorizedException('This account is not available');
    return { token: this.sign(user), user: publicUser(user) };
  }
}
