import { Prisma, UploadSessionStatus } from '@prisma/client';

export interface CounterDelta {
  fileDelta?: number;
  folderDelta?: number;
  byteDelta?: bigint;
}

/**
 * Applies a direct+descendant counter delta to one folder (or the Data Room
 * root when parentNodeId is null) and propagates the descendant-only delta up
 * every ancestor in O(depth). Must run inside the same transaction as the
 * metadata mutation it accompanies.
 */
export async function applyAncestorCounterDelta(
  tx: Prisma.TransactionClient,
  dataRoomId: string,
  parentNodeId: string | null,
  delta: CounterDelta,
): Promise<void> {
  const fileDelta = delta.fileDelta ?? 0;
  const folderDelta = delta.folderDelta ?? 0;
  const byteDelta = delta.byteDelta ?? 0n;
  if (fileDelta === 0 && folderDelta === 0 && byteDelta === 0n) return;

  if (parentNodeId === null) {
    await tx.$executeRaw`
      UPDATE data_room_stats
      SET direct_file_count = direct_file_count + ${fileDelta},
          direct_folder_count = direct_folder_count + ${folderDelta},
          descendant_file_count = descendant_file_count + ${fileDelta},
          descendant_folder_count = descendant_folder_count + ${folderDelta},
          descendant_size_bytes = descendant_size_bytes + ${byteDelta},
          revision = revision + 1
      WHERE data_room_id = ${dataRoomId}::uuid;
    `;
    return;
  }

  await tx.$executeRaw`
    UPDATE folder_stats
    SET direct_file_count = direct_file_count + ${fileDelta},
        direct_folder_count = direct_folder_count + ${folderDelta},
        descendant_file_count = descendant_file_count + ${fileDelta},
        descendant_folder_count = descendant_folder_count + ${folderDelta},
        descendant_size_bytes = descendant_size_bytes + ${byteDelta},
        revision = revision + 1
    WHERE folder_node_id = ${parentNodeId}::uuid;
  `;

  await tx.$executeRaw`
    WITH RECURSIVE up AS (
      SELECT parent_node_id AS id FROM nodes WHERE id = ${parentNodeId}::uuid
      UNION ALL
      SELECT n.parent_node_id FROM nodes n JOIN up ON n.id = up.id
    )
    UPDATE folder_stats
    SET descendant_file_count = descendant_file_count + ${fileDelta},
        descendant_folder_count = descendant_folder_count + ${folderDelta},
        descendant_size_bytes = descendant_size_bytes + ${byteDelta},
        revision = revision + 1
    WHERE folder_node_id IN (SELECT id FROM up WHERE id IS NOT NULL);
  `;

  await tx.$executeRaw`
    UPDATE data_room_stats
    SET descendant_file_count = descendant_file_count + ${fileDelta},
        descendant_folder_count = descendant_folder_count + ${folderDelta},
        descendant_size_bytes = descendant_size_bytes + ${byteDelta},
        revision = revision + 1
    WHERE data_room_id = ${dataRoomId}::uuid;
  `;
}

export async function lockFolderStats(tx: Prisma.TransactionClient, folderNodeId: string) {
  const rows = await tx.$queryRaw<
    Array<{ direct_file_count: number; direct_folder_count: number }>
  >`SELECT direct_file_count, direct_folder_count FROM folder_stats WHERE folder_node_id = ${folderNodeId}::uuid FOR UPDATE`;
  return rows[0] ?? null;
}

export async function lockDataRoomStats(tx: Prisma.TransactionClient, dataRoomId: string) {
  const rows = await tx.$queryRaw<
    Array<{ direct_file_count: number; direct_folder_count: number }>
  >`SELECT direct_file_count, direct_folder_count FROM data_room_stats WHERE data_room_id = ${dataRoomId}::uuid FOR UPDATE`;
  return rows[0] ?? null;
}

export interface OwnerStorageUsage {
  /** READY bytes across every Data Room the account owns. */
  storedBytes: bigint;
  /** Bytes held by upload reservations that have neither completed nor expired. */
  reservedBytes: bigint;
}

/**
 * Account-wide storage usage, derived rather than counted: `storedBytes` reuses the
 * maintained per-room descendant totals, and `reservedBytes` sums live upload sessions.
 * Expired or abandoned reservations fall out of the sum on their own, so the number
 * cannot drift the way a stored counter would.
 *
 * Call `lockOwnerUsage` first when the result gates a write, so concurrent uploads for
 * the same account serialize behind one row lock.
 */
export async function readOwnerStorageUsage(
  tx: Prisma.TransactionClient,
  ownerUserId: string,
): Promise<OwnerStorageUsage> {
  const [stored, reserved] = await Promise.all([
    tx.dataRoomStats.aggregate({
      _sum: { descendantSizeBytes: true },
      where: { dataRoom: { ownerUserId } },
    }),
    tx.uploadSession.aggregate({
      _sum: { expectedSize: true },
      where: {
        createdBy: ownerUserId,
        status: UploadSessionStatus.PENDING,
        expiresAt: { gt: new Date() },
      },
    }),
  ]);

  return {
    storedBytes: stored._sum.descendantSizeBytes ?? 0n,
    reservedBytes: reserved._sum.expectedSize ?? 0n,
  };
}

export async function lockOwnerUsage(tx: Prisma.TransactionClient, ownerUserId: string) {
  const rows = await tx.$queryRaw<
    Array<{ active_folder_count: number }>
  >`SELECT active_folder_count FROM owner_usage WHERE owner_user_id = ${ownerUserId}::uuid FOR UPDATE`;
  return rows[0] ?? null;
}
