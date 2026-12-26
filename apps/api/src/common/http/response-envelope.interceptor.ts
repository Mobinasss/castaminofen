import { Injectable, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common';
import { map, type Observable } from 'rxjs';
import type { Request } from 'express';

type RequestWithId = Request & { requestId?: string };

@Injectable()
export class ResponseEnvelopeInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<RequestWithId>();
    return next.handle().pipe(map((data: unknown) => ({
      data,
      meta: { requestId: request.requestId ?? null, timestamp: new Date().toISOString() }
    })));
  }
}
