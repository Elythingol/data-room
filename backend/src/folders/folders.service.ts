import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { StorageService } from '../storage/storage.service';
import { AccessResolverService } from '../sharing/access-resolver.service';
import { Actor } from '../sharing/access-resolver.types';
import { toNameKey } from '../common/name-key.util';
import { buildBreadcrumb } from '../common/breadcrumb.util';
import { decodeCursor, encodeCursor, NodeListCursor } from '../common/cursor.util';
import { PaginatedResult } from '../common/dto/paginated-result';
import {
  applyAncestorCounterDelta,
  lockDataRoomStats,
  lockFolderStats,
  lockOwnerUsage,
} from '../common/counters.util';
import { getSubtreeMembers, summarizeSubtree } from '../common/subtree.util';
import {
  DEFAULT_PAGE_SIZE,
  MAX_ACTIVE_FOLDERS_PER_OWNER,
  MAX_DIRECT_FOLDERS_PER_FOLDER,
  MAX_FOLDER_DEPTH,
} from '../common/constants';
import { NodeKind } from '@prisma/client';

export interface NodeSummary {
  id: string;
  kind: NodeKind;
  name: string;
  createdAt: Date;
  sizeBytes: string | null;
}

@Injectable()
export class FoldersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accessResolver: AccessResolverService,
    private readonly storage: StorageService,
  ) {}

  /**
   * Direct children only, folders first then READY files, keyset-paginated.
   * dataRoomId is required only for root listing (parentNodeId null); for a
   * nested folder it is derived from the resolved, access-checked node itself.
   */
  async listChildren(
    parentNodeId: string | null,
    cursor: string | undefined,
    actor: Actor,
    dataRoomId?: string,
  ): Promise<PaginatedResult<NodeSummary>> {
    let resolvedDataRoomId: string;
    if (parentNodeId === null) {
      if (!dataRoomId) throw new BadRequestException('dataRoomId is required for root listing');
      const access = await this.accessResolver.resolveRootAccess(dataRoomId, actor);
      if (!access.authorized) throw new NotFoundException('Data Room not available');
      resolvedDataRoomId = dataRoomId;
    } else {
      const access = await this.accessResolver.resolveNodeAccess(parentNodeId, actor);
      const target = access.ancestorChain[0];
      if (!access.authorized || !target || target.kind !== 'FOLDER') {
        throw new NotFoundException('Folder not available');
      }
      resolvedDataRoomId = target.dataRoomId;
    }

    const decoded: NodeListCursor | null = cursor ? decodeCursor(cursor) : null;
    const cursorFilter = decoded
      ? {
          OR: [
            { kind: { gt: decoded.kind } },
            { kind: decoded.kind, nameKey: { gt: decoded.nameKey } },
            { kind: decoded.kind, nameKey: decoded.nameKey, id: { gt: decoded.id } },
          ],
        }
      : {};

    const rows = await this.prisma.node.findMany({
      where: {
        dataRoomId: resolvedDataRoomId,
        parentNodeId,
        ...cursorFilter,
        OR: [{ kind: NodeKind.FOLDER }, { kind: NodeKind.FILE, fileObject: { status: 'READY' } }],
      },
      include: { fileObject: true, folderStats: true },
      orderBy: [{ kind: 'asc' }, { nameKey: 'asc' }, { id: 'asc' }],
      take: DEFAULT_PAGE_SIZE + 1,
    });

    const hasMore = rows.length > DEFAULT_PAGE_SIZE;
    const page = rows.slice(0, DEFAULT_PAGE_SIZE);
    const items: NodeSummary[] = page.map((n) => ({
      id: n.id,
      kind: n.kind,
      name: n.name,
      createdAt: n.createdAt,
      // A folder reports its whole subtree, read from the maintained counter rather
      // than summed per row. Its stats row is written when the folder is created, so
      // a missing one means nothing has been counted yet.
      sizeBytes:
        n.kind === NodeKind.FOLDER
          ? (n.folderStats?.descendantSizeBytes.toString() ?? '0')
          : (n.fileObject?.sizeBytes.toString() ?? null),
    }));

    const last = page[page.length - 1];
    const nextCursor =
      hasMore && last
        ? encodeCursor({ kind: last.kind, nameKey: last.nameKey, id: last.id })
        : null;

    return { items, nextCursor };
  }

  async getFolderDetail(folderId: string, actor: Actor) {
    const access = await this.accessResolver.resolveNodeAccess(folderId, actor);
    if (!access.authorized || access.ancestorChain.length === 0) {
      throw new NotFoundException('Folder not available');
    }
    const target = access.ancestorChain[0];
    if (target.kind !== 'FOLDER') {
      throw new BadRequestException('Item is not a folder');
    }

    const breadcrumb = buildBreadcrumb(access.ancestorChain, access.effectiveScopeNodeId);
    const [stats, dataRoom, page] = await Promise.all([
      this.prisma.folderStats.findUnique({ where: { folderNodeId: folderId } }),
      this.prisma.dataRoom.findUnique({ where: { id: target.dataRoomId } }),
      this.listChildren(folderId, undefined, actor, target.dataRoomId),
    ]);

    return {
      id: target.id,
      name: target.name,
      dataRoomId: target.dataRoomId,
      dataRoomName: dataRoom?.name ?? '',
      breadcrumb,
      isOwner: access.isOwner,
      stats: stats
        ? {
            directFileCount: stats.directFileCount,
            directFolderCount: stats.directFolderCount,
            descendantFileCount: stats.descendantFileCount,
            descendantFolderCount: stats.descendantFolderCount,
            descendantSizeBytes: stats.descendantSizeBytes.toString(),
          }
        : null,
      page,
    };
  }

  private async folderDepth(parentNodeId: string | null): Promise<number> {
    if (parentNodeId === null) return 0;
    const chain = await this.accessResolver.getAncestorChain(parentNodeId);
    return chain.length;
  }

  async createFolder(
    dataRoomId: string,
    parentNodeId: string | null,
    name: string,
    userId: string,
  ): Promise<{ id: string }> {
    const dataRoom = await this.prisma.dataRoom.findUnique({ where: { id: dataRoomId } });
    if (!dataRoom) throw new NotFoundException('Data Room not found');
    if (dataRoom.ownerUserId !== userId) throw new ForbiddenException('Owner access required');

    if (parentNodeId) {
      const parent = await this.prisma.node.findFirst({ where: { id: parentNodeId, dataRoomId } });
      if (!parent || parent.kind !== NodeKind.FOLDER) {
        throw new NotFoundException('Parent folder not found');
      }
    }

    const trimmedName = name.trim();
    if (!trimmedName) throw new BadRequestException('Folder name is required');
    const nameKey = toNameKey(trimmedName);

    const newDepth = (await this.folderDepth(parentNodeId)) + 1;
    if (newDepth > MAX_FOLDER_DEPTH) {
      throw new BadRequestException(
        `Folders can be nested at most ${MAX_FOLDER_DEPTH} levels deep`,
      );
    }

    const conflict = await this.prisma.node.findFirst({
      where: { dataRoomId, parentNodeId, nameKey },
    });
    if (conflict) {
      throw new ConflictException('A file or folder with that name already exists here');
    }

    const nodeId = await this.prisma.$transaction(async (tx) => {
      const parentStats = parentNodeId
        ? await lockFolderStats(tx, parentNodeId)
        : await lockDataRoomStats(tx, dataRoomId);
      if (parentStats && parentStats.direct_folder_count >= MAX_DIRECT_FOLDERS_PER_FOLDER) {
        throw new ConflictException(
          `This folder already has the maximum of ${MAX_DIRECT_FOLDERS_PER_FOLDER} direct subfolders`,
        );
      }

      const ownerUsage = await lockOwnerUsage(tx, userId);
      if (ownerUsage && ownerUsage.active_folder_count >= MAX_ACTIVE_FOLDERS_PER_OWNER) {
        throw new ConflictException('Your account has reached its active-folder limit');
      }

      // Re-check the sibling conflict under lock to close a race with a concurrent create.
      const raceConflict = await tx.node.findFirst({
        where: { dataRoomId, parentNodeId, nameKey },
      });
      if (raceConflict) {
        throw new ConflictException('A file or folder with that name already exists here');
      }

      const created = await tx.node.create({
        data: {
          dataRoomId,
          parentNodeId,
          kind: NodeKind.FOLDER,
          name: trimmedName,
          nameKey,
          createdBy: userId,
        },
      });
      await tx.folderStats.create({ data: { folderNodeId: created.id } });

      await applyAncestorCounterDelta(tx, dataRoomId, parentNodeId, { folderDelta: 1 });

      await tx.ownerUsage.upsert({
        where: { ownerUserId: userId },
        create: { ownerUserId: userId, activeFolderCount: 1 },
        update: { activeFolderCount: { increment: 1 } },
      });

      return created.id;
    });

    return { id: nodeId };
  }

  async renameFolder(folderId: string, name: string, userId: string): Promise<void> {
    const node = await this.prisma.node.findUnique({
      where: { id: folderId },
      include: { dataRoom: true },
    });
    if (!node || node.kind !== NodeKind.FOLDER) throw new NotFoundException('Folder not found');
    if (node.dataRoom.ownerUserId !== userId) throw new ForbiddenException('Owner access required');

    const trimmedName = name.trim();
    if (!trimmedName) throw new BadRequestException('Folder name is required');
    const nameKey = toNameKey(trimmedName);

    const conflict = await this.prisma.node.findFirst({
      where: {
        dataRoomId: node.dataRoomId,
        parentNodeId: node.parentNodeId,
        nameKey,
        NOT: { id: folderId },
      },
    });
    if (conflict)
      throw new ConflictException('A file or folder with that name already exists here');

    await this.prisma.node.update({
      where: { id: folderId },
      data: { name: trimmedName, nameKey },
    });
  }

  async getDeleteImpact(folderId: string, userId: string) {
    const node = await this.prisma.node.findUnique({
      where: { id: folderId },
      include: { dataRoom: true },
    });
    if (!node || node.kind !== NodeKind.FOLDER) throw new NotFoundException('Folder not found');
    if (node.dataRoom.ownerUserId !== userId) throw new ForbiddenException('Owner access required');

    const members = await getSubtreeMembers(this.prisma, folderId);
    const impact = summarizeSubtree(members, folderId);
    return {
      descendantFolderCount: impact.descendantFolderCount,
      descendantFileCount: impact.descendantFileCount,
      descendantReadySizeBytes: impact.descendantReadySizeBytes.toString(),
    };
  }

  async deleteFolder(folderId: string, userId: string): Promise<void> {
    const node = await this.prisma.node.findUnique({
      where: { id: folderId },
      include: { dataRoom: true },
    });
    if (!node || node.kind !== NodeKind.FOLDER) throw new NotFoundException('Folder not found');
    if (node.dataRoom.ownerUserId !== userId) throw new ForbiddenException('Owner access required');

    const members = await getSubtreeMembers(this.prisma, folderId);
    const impact = summarizeSubtree(members, folderId);
    // The folder itself also counts as one folder removed from the owner/ancestor counters.
    const removedFolders = impact.descendantFolderCount + 1;
    const removedFiles = impact.descendantFileCount;
    const removedBytes = impact.descendantReadySizeBytes;

    const fileObjectKeys = await this.prisma.fileObject.findMany({
      where: { nodeId: { in: impact.allNodeIds } },
      select: { objectKey: true },
    });

    await this.prisma.$transaction(async (tx) => {
      await applyAncestorCounterDelta(tx, node.dataRoomId, node.parentNodeId, {
        folderDelta: -removedFolders,
        fileDelta: -removedFiles,
        byteDelta: -removedBytes,
      });
      await tx.ownerUsage.update({
        where: { ownerUserId: userId },
        data: { activeFolderCount: { decrement: removedFolders } },
      });
      await tx.$executeRaw`DELETE FROM nodes WHERE id = ANY(${impact.allNodeIds}::uuid[])`;
    });

    // Best-effort Storage cleanup outside the transaction; failures are logged for manual retry.
    await Promise.all(fileObjectKeys.map(({ objectKey }) => this.storage.deleteObject(objectKey)));
  }
}
