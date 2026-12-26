import { describe, expect, it, vi } from 'vitest';
import { seedCommunityContent } from '../../scripts/seed-community-content';

describe('starter community seed', () => {
  it('creates six categorized groups and 18 stable, non-destructive discussion prompts', async () => {
    const tx = {
      category: {
        upsert: vi.fn(async ({ where }: { where: { slug: string } }) => ({ id: `category-${where.slug}` }))
      },
      communityGroup: {
        upsert: vi.fn(async ({ where, create }: { where: { slug: string }; create: { ownerId: string; coverImageUrl: string } }) => ({
          id: `group-${where.slug}`,
          ownerId: create.ownerId,
          coverImageUrl: create.coverImageUrl
        })),
        update: vi.fn()
      },
      communityGroupMember: { createMany: vi.fn() },
      communityGroupPost: {
        upsert: vi.fn(async ({ where }: {
          where: { id: string };
          create: { authorId: string; body: string; groupId: string };
          update: Record<string, never>;
        }) => ({ id: where.id }))
      }
    };

    await seedCommunityContent(tx as never, 'real-admin-id');

    expect(tx.category.upsert).toHaveBeenCalledTimes(6);
    expect(tx.communityGroup.upsert).toHaveBeenCalledTimes(6);
    expect(tx.communityGroupPost.upsert).toHaveBeenCalledTimes(18);
    expect(tx.communityGroupMember.createMany).toHaveBeenCalledTimes(6);
    expect(tx.communityGroupPost.upsert.mock.calls.every(([input]) => input.update && Object.keys(input.update).length === 0)).toBe(true);
    expect(tx.communityGroupPost.upsert.mock.calls[0]?.[0].create).toMatchObject({
      authorId: 'real-admin-id',
      body: expect.stringContaining('\n\n')
    });

    const firstRunIds = tx.communityGroupPost.upsert.mock.calls.map(([input]) => input.where.id);
    tx.communityGroupPost.upsert.mockClear();
    await seedCommunityContent(tx as never, 'real-admin-id');
    expect(tx.communityGroupPost.upsert.mock.calls.map(([input]) => input.where.id)).toEqual(firstRunIds);
  });
});
