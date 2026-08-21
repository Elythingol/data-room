import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { FoldersService } from '../folders/folders.service';
import { AccessResolverService } from '../sharing/access-resolver.service';
import { Actor } from '../sharing/access-resolver.types';
import { DEFAULT_DATA_ROOM_NAME } from '../common/constants';

@Injectable()
export class DataRoomsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly folders: FoldersService,
    private readonly accessResolver: AccessResolverService,
  ) {}

  /** Idempotently creates the caller's single default Data Room on first bootstrap. */
  async getOrCreateDefault(userId: string) {
    const existing = await this.prisma.dataRoom.findFirst({
      where: { ownerUserId: userId, isDefault: true },
    });
    if (existing) return existing;

    try {
      return await this.prisma.$transaction(async (tx) => {
        const dataRoom = await tx.dataRoom.create({
          data: { ownerUserId: userId, name: DEFAULT_DATA_ROOM_NAME, isDefault: true },
        });
        await tx.dataRoomStats.create({ data: { dataRoomId: dataRoom.id } });
        await tx.ownerUsage.upsert({
          where: { ownerUserId: userId },
          create: { ownerUserId: userId, activeFolderCount: 0 },
          update: {},
        });
        return dataRoom;
      });
    } catch (err) {
      // Concurrent first-bootstrap race: the partial unique index rejected a
      // second default room. The winning transaction's room is now visible.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        const winner = await this.prisma.dataRoom.findFirst({
          where: { ownerUserId: userId, isDefault: true },
        });
        if (winner) return winner;
      }
      throw err;
    }
  }

  async getRootDetail(dataRoomId: string, actor: Actor) {
    const access = await this.accessResolver.resolveRootAccess(dataRoomId, actor);
    if (!access.authorized) throw new NotFoundException('Data Room not available');

    const dataRoom = await this.prisma.dataRoom.findUnique({ where: { id: dataRoomId } });
    if (!dataRoom) throw new NotFoundException('Data Room not available');

    const stats = await this.prisma.dataRoomStats.findUnique({ where: { dataRoomId } });
    const page = await this.folders.listChildren(null, undefined, actor, dataRoomId);

    return {
      id: dataRoom.id,
      name: dataRoom.name,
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
}
