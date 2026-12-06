import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException, mixin, Type } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../common/prisma.service';

const RANK = { MEMBER: 0, MOD: 1, ADMIN: 2 } as const;
export type RoleName = keyof typeof RANK;

@Injectable()
export class JwtGuard implements CanActivate {
  constructor(protected jwt: JwtService, protected prisma: PrismaService) {}

  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    const header: string = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw new UnauthorizedException('Missing token');
    let payload: any;
    try {
      payload = this.jwt.verify(token);
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
    // Re-read role/ban state so demotions and bans take effect immediately.
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub }, select: { id: true, role: true, banned: true, username: true } });
    if (!user) throw new UnauthorizedException('Unknown user');
    if (user.banned) throw new ForbiddenException('This account is banned');
    req.user = { sub: user.id, role: user.role, username: user.username };
    return true;
  }
}

@Injectable()
export class OptionalJwtGuard extends JwtGuard {
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    if (!req.headers.authorization) return true;
    return super.canActivate(ctx);
  }
}

/** RoleGuard('MOD') allows MOD and ADMIN. It also authenticates, so no separate JwtGuard is needed. */
export function RoleGuard(min: RoleName): Type<CanActivate> {
  @Injectable()
  class RoleGuardMixin extends JwtGuard {
    async canActivate(ctx: ExecutionContext) {
      await super.canActivate(ctx);
      const { role } = ctx.switchToHttp().getRequest().user;
      if (RANK[role as RoleName] < RANK[min]) throw new ForbiddenException(`Requires ${min} role`);
      return true;
    }
  }
  return mixin(RoleGuardMixin);
}
