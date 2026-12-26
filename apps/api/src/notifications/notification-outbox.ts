import type { Prisma } from '../generated/prisma/client';
// ثبت رویداد اعلان در همان تراکنش عملیات اصلی؛ Worker بعداً آن را پردازش می‌کند.
export async function enqueueNotification(tx: Prisma.TransactionClient, event: { recipientId: string; actorId?: string | null; type: string; entityType: string; entityId: string; dedupeKey: string }) {
  await tx.notificationOutbox.upsert({ where: { dedupeKey: event.dedupeKey }, create: { eventType: event.type, dedupeKey: event.dedupeKey, payload: { recipientId: event.recipientId, actorId: event.actorId ?? null, type: event.type, entityType: event.entityType, entityId: event.entityId } }, update: { status: 'PENDING', attempts: 0, availableAt: new Date(), lockedAt: null, processedAt: null, lastError: null } });
}
