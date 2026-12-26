import 'reflect-metadata';
import dotenv from 'dotenv';
import { resolve } from 'node:path';
dotenv.config({ path: resolve(process.cwd(), '../../.env') });
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';
import { randomUUID } from 'node:crypto';
import { ValidationPipe } from '@nestjs/common';
import { ApiExceptionFilter } from './common/http/api-exception.filter';
import { ResponseEnvelopeInterceptor } from './common/http/response-envelope.interceptor';
import { requestIdMiddleware } from './common/http/request-id.middleware';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { Request, Response, NextFunction } from 'express';
import { AppModule } from './modules/app.module';

function validateEnvironment(): void {
  if (!['development', 'test', 'production'].includes(process.env.NODE_ENV ?? '')) throw new Error('NODE_ENV must be explicitly set to development, test, or production');
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) throw new Error('JWT_ACCESS_SECRET must be configured with at least 32 bytes');
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  if (process.env.NODE_ENV === 'production') {
    let databaseUrl: URL;
    try { databaseUrl = new URL(process.env.DATABASE_URL); } catch { throw new Error('Production DATABASE_URL must be a valid PostgreSQL URL'); }
    if (!['postgres:', 'postgresql:'].includes(databaseUrl.protocol)) throw new Error('DATABASE_URL must use PostgreSQL');
    if (!['require', 'verify-ca', 'verify-full'].includes(databaseUrl.searchParams.get('sslmode') ?? '')) throw new Error('Production DATABASE_URL must require TLS with sslmode=require, verify-ca, or verify-full');
  }
  if (process.env.NODE_ENV === 'production') {
    const ipSecret = process.env.IP_HASH_SECRET;
    const redisUrl = process.env.REDIS_URL;
    try { if (!redisUrl || new URL(redisUrl).protocol !== 'rediss:') throw new Error(); } catch { throw new Error('Production REDIS_URL must use rediss:// TLS'); }
    const origins = (process.env.WEB_ORIGIN ?? '').split(',').map((item) => item.trim()).filter(Boolean);
    if (!ipSecret || Buffer.byteLength(ipSecret) < 32 || ipSecret.includes('development-only') || ipSecret === secret) throw new Error('Production IP_HASH_SECRET must be independent and at least 32 bytes');
    if (secret.includes('development-only')) throw new Error('Production JWT_ACCESS_SECRET must not use a development secret');
    const validOrigins = origins.length > 0 && origins.every((origin) => {
      try { const parsed = new URL(origin); return parsed.protocol === 'https:' && parsed.origin === origin; } catch { return false; }
    });
    if (!validOrigins) throw new Error('Production WEB_ORIGIN must contain exact HTTPS origins without paths');
    const storageEndpoint = process.env.S3_ENDPOINT;
    if (!storageEndpoint || !process.env.S3_BUCKET || !process.env.S3_ACCESS_KEY || !process.env.S3_SECRET_KEY) throw new Error('Production object storage settings (S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY, S3_SECRET_KEY) are required');
    try { if (new URL(storageEndpoint).protocol !== 'https:') throw new Error(); } catch { throw new Error('Production S3_ENDPOINT must be a valid HTTPS URL'); }
    if (process.env.S3_PUBLIC_ENDPOINT) { try { if (new URL(process.env.S3_PUBLIC_ENDPOINT).protocol !== 'https:') throw new Error(); } catch { throw new Error('Production S3_PUBLIC_ENDPOINT must be a valid HTTPS URL'); } }
    if (process.env.API_METRICS_TOKEN && Buffer.byteLength(process.env.API_METRICS_TOKEN) < 32) throw new Error('API_METRICS_TOKEN must contain at least 32 bytes when configured');
  }
}

async function bootstrap(): Promise<void> {
  validateEnvironment();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true, bodyParser: false });
  // پشت reverse proxy فقط در صورت تنظیم صریح، هدرهای forwarded مورد اعتماد هستند.
  if (process.env.TRUST_PROXY === 'true') app.set('trust proxy', 1);
  // API ورودی JSON محدود دارد؛ بدنه‌های بزرگ نباید حافظه سرویس را مصرف کنند.
  app.useBodyParser('json', { limit: '256kb' });
  app.setGlobalPrefix('api/v1');
  app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
  app.use(cookieParser());
  app.use(requestIdMiddleware);
  app.use((request: Request, response: Response, next: NextFunction) => {
    if (request.path.startsWith('/api/v1/')) {
      response.setHeader('Cache-Control', 'no-store, private');
      response.setHeader('Pragma', 'no-cache');
    }
    next();
  });
  app.use(pinoHttp({
    level: process.env.LOG_LEVEL ?? 'info',
    redact: { paths: ['req.headers.authorization', 'req.headers.cookie', 'req.headers["x-csrf-token"]', 'req.headers["x-metrics-token"]', 'res.headers[\"set-cookie\"]', 'req.body.password', 'req.body.currentPassword', 'req.body.newPassword', 'req.body.token', 'req.body.refreshToken', 'req.body.accessToken', 'req.body.secret', 'req.body.code', 'req.body.verificationToken', 'req.body.resetToken'], censor: '[REDACTED]' },
    genReqId: (request) => (request as typeof request & { requestId?: string }).requestId ?? randomUUID(),
    customProps: (request) => ({ requestId: (request as typeof request & { requestId?: string }).requestId ?? null }),
    customLogLevel: (request, response, error) => { void request; return error || response.statusCode >= 500 ? 'error' : response.statusCode >= 400 ? 'warn' : 'info'; }
  }));
  const origins = (process.env.WEB_ORIGIN ?? 'http://localhost:3000').split(',').map((item) => item.trim()).filter(Boolean);
  app.enableCors({
    origin: origins,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
    maxAge: 600,
    exposedHeaders: ['x-request-id']
  });
  app.useGlobalFilters(new ApiExceptionFilter());
  app.useGlobalInterceptors(new ResponseEnvelopeInterceptor());
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: false },
    stopAtFirstError: false
  }));

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Castaminofen API')
    .setDescription('Versioned API for Castaminofen audio and creator platform')
    .setVersion('1.0.0')
    .addBearerAuth()
    .build();
  // مستندات تعاملی API در Production به‌صورت عمومی منتشر نمی‌شوند.
  if (process.env.NODE_ENV !== 'production' || process.env.ENABLE_PRODUCTION_API_DOCS === 'true') {
    SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, swaggerConfig), {
      jsonDocumentUrl: '/api/openapi.json', swaggerOptions: { persistAuthorization: false }
    });
  }

  app.enableShutdownHooks();
  const port = Number(process.env.API_PORT ?? 4000);
  await app.listen(port, '0.0.0.0');
}

void bootstrap();
