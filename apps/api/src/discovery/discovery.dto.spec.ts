import { ValidationPipe } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { CandidateQueryDto } from './discovery.dto';

const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  transformOptions: { enableImplicitConversion: false },
  stopAtFirstError: false
});

async function transform(query: Record<string, string>) {
  return pipe.transform(query, { type: 'query', metatype: CandidateQueryDto });
}

describe('CandidateQueryDto pagination', () => {
  it('uses shared defaults without pagination parameters', async () => {
    await expect(transform({})).resolves.toMatchObject({ page: 1, pageSize: 25 });
  });

  it('explicitly transforms page and pageSize', async () => {
    await expect(transform({ page: '2', pageSize: '50' })).resolves.toMatchObject({ page: 2, pageSize: 50 });
  });

  it.each([
    { page: '0' },
    { pageSize: '0' },
    { pageSize: '101' },
    { page: 'invalid' },
    { pageSize: 'invalid' }
  ])('rejects invalid pagination values: %o', async (query) => {
    await expect(transform(query)).rejects.toThrow();
  });

  it('preserves filters while transforming pagination', async () => {
    await expect(transform({ page: '2', pageSize: '50', q: 'فارسی', status: 'REVIEW', imported: 'false' }))
      .resolves.toMatchObject({ page: 2, pageSize: 50, q: 'فارسی', status: 'REVIEW', imported: false });
  });
});
