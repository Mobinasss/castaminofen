import { Catch, HttpException, HttpStatus, Logger, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import type { Request, Response } from 'express';

type RequestWithId = Request & { requestId?: string };

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const request = context.getRequest<RequestWithId>();
    const response = context.getResponse<Response>();
    const status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const raw = exception instanceof HttpException ? exception.getResponse() : null;
    const rawMessage = typeof raw === 'object' && raw !== null && 'message' in raw ? raw.message : raw;
    const details = Array.isArray(rawMessage) ? rawMessage : undefined;
    const message = status >= 500 ? 'An unexpected server error occurred' :
      typeof rawMessage === 'string' ? rawMessage : details ? 'Request validation failed' : 'Request failed';
    const structuredCode = typeof raw === 'object' && raw !== null && 'code' in raw ? String((raw as { code?: unknown }).code) : null;
    const code = structuredCode ?? (HttpStatus[status] ?? 'ERROR');
    const structuredFeature = typeof raw === 'object' && raw !== null && 'feature' in raw ? (raw as { feature?: unknown }).feature : undefined;

    if (status >= 400 && status < 500 && process.env.NODE_ENV !== 'production') {
      this.logger.warn(
        `${request.method} ${request.path} ${status} requestId=${request.requestId ?? 'unknown'} details=${JSON.stringify(details ?? [])}`
      );
    }

    if (status >= 500) {
		const error = exception instanceof Error
		? exception
		: new Error(String(exception));

		this.logger.error(
			`${request.method} ${request.path} ${status} requestId=${request.requestId ?? 'unknown'} exception=${error.name}: ${error.message}`,
			error.stack,
		);
	}
    response.status(status).json({
      error: { code, message, ...(details ? { details } : {}), ...(structuredFeature ? { feature: structuredFeature } : {}) },
      meta: { requestId: request.requestId ?? null, timestamp: new Date().toISOString() }
    });
  }
}
