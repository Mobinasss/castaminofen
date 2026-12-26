import { Injectable } from '@nestjs/common';
import { SignJWT } from 'jose';

@Injectable()
export class JwtService {
  async signAccessToken(userId: string, sessionId: string): Promise<string> {
    const secret = process.env.JWT_ACCESS_SECRET;
    if (!secret || Buffer.byteLength(secret) < 32) throw new Error('JWT_ACCESS_SECRET must contain at least 32 bytes');
    return new SignJWT({ sid: sessionId })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(userId)
      .setIssuer('castaminofen-api')
      .setAudience('castaminofen-web')
      .setIssuedAt()
      .setExpirationTime('10m')
      .sign(new TextEncoder().encode(secret));
  }
}
