import { Inject, Injectable, UnauthorizedException, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { jwtVerify } from 'jose';
import type { Request } from 'express';
import { PrismaService } from '../../database/prisma.service';

export interface AuthPrincipal {
  userId: string;
  sessionId: string;
}

export type AuthenticatedRequest = Request & { auth: AuthPrincipal };

@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    if (!authorization?.startsWith('Bearer ')) throw new UnauthorizedException('Authentication required');

    const secret = process.env.JWT_ACCESS_SECRET;
    if (!secret || Buffer.byteLength(secret) < 32) throw new Error('JWT_ACCESS_SECRET must contain at least 32 bytes');

    let principal: AuthPrincipal;
    try {
      const { payload } = await jwtVerify(authorization.slice(7), new TextEncoder().encode(secret), {
        issuer: 'castaminofen-api', audience: 'castaminofen-web', algorithms: ['HS256']
      });
      if (typeof payload.sub !== 'string' || typeof payload.sid !== 'string') {
        throw new UnauthorizedException('Invalid access token');
      }
      principal = { userId: payload.sub, sessionId: payload.sid };
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }

    // A DB-backed session check makes logout, password changes and administrator revocation immediate.
    const activeSession = await this.prisma.accountSession.findFirst({
      where: {
        id: principal.sessionId, userId: principal.userId, revokedAt: null, expiresAt: { gt: new Date() },
        user: { is: { status: 'ACTIVE', deletedAt: null } }
      },
      select: { id: true, lastSeenAt: true }
    });
    if (!activeSession) throw new UnauthorizedException('Session is no longer active');
    // Heartbeat at most once per minute: keeps online/active lists useful without writing on every API call.
    const now = new Date();
    if (now.getTime() - activeSession.lastSeenAt.getTime() >= 60_000) {
      await this.prisma.accountSession.updateMany({ where: { id: activeSession.id, revokedAt: null }, data: { lastSeenAt: now } });
    }
    request.auth = principal;
    return true;
  }
}
