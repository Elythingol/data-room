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
import { toNameKey, isValidPdfFileName } from '../common/name-key.util';
import { buildBreadcrumb } from '../common/breadcrumb.util';
import {
  applyAncestorCounterDelta,
  lockDataRoomStats,
  lockFolderStats,
  lockOwnerUsage,
  readOwnerStorageUsage,
} from '../common/counters.util';
import { formatBytes } from '../common/format.util';
import {
  ALLOWED_MEDIA_TYPE,
  MAX_ACCOUNT_STORAGE_BYTES,
  MAX_DIRECT_FILES_PER_FOLDER,
  MAX_FILE_SIZE_BYTES,
  UPLOAD_SESSION_TTL_MS,
} from '../common/constants';
import { FileStatus, NodeKind, UploadSessionStatus } from '@prisma/client';

@Injectable()
export class FilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly accessResolver: AccessResolverService,
  ) {}

  async createUploadSession(
    dataRoomId: string,
    parentNodeId: string | null,
    fileName: string,
    declaredSize: number,
    declaredType: string,
    userId: string,
  ) {
    const dataRoom = await this.prisma.dataRoom.findUnique({ where: { id: dataRoomId } });
    if (!dataRoom) throw new NotFoundException('Data Room not found');
    if (dataRoom.ownerUserId !== userId) throw new ForbiddenException('Owner access required');

    if (parentNodeId) {
      const parent = await this.prisma.node.findFirst({ where: { id: parentNodeId, dataRoomId } });
      if (!parent || parent.kind !== NodeKind.FOLDER) {
        throw new NotFoundException('Target folder not found');
      }
    }

    if (declaredType !== ALLOWED_MEDIA_TYPE || !isValidPdfFileName(fileName)) {
      throw new BadRequestException('Only PDF files are accepted');
    }
    if (declaredSize <= 0 || declaredSize > MAX_FILE_SIZE_BYTES) {
      throw new BadRequestException(
        `File size must be between 1 byte and ${MAX_FILE_SIZE_BYTES} bytes`,
      );
    }

    const trimmedName = fileName.trim();
    const nameKey = toNameKey(trimmedName);

    const conflict = await this.prisma.node.findFirst({
      where: { dataRoomId, parentNodeId, nameKey },
    });
    if (conflict) {
      throw new ConflictException('A file or folder with that name already exists here');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const parentStats = parentNodeId
        ? await lockFolderStats(tx, parentNodeId)
        : await lockDataRoomStats(tx, dataRoomId);
      if (parentStats && parentStats.direct_file_count >= MAX_DIRECT_FILES_PER_FOLDER) {
        throw new ConflictException(
          `This folder already has the maximum of ${MAX_DIRECT_FILES_PER_FOLDER} active files`,
        );
      }

      // Account-wide storage quota. The owner_usage row lock serializes concurrent
      // uploads for this account so parallel reservations cannot both pass the check.
      await lockOwnerUsage(tx, userId);
      const usage = await readOwnerStorageUsage(tx, userId);
      const committed = usage.storedBytes + usage.reservedBytes;
      if (committed + BigInt(declaredSize) > MAX_ACCOUNT_STORAGE_BYTES) {
        const remaining = MAX_ACCOUNT_STORAGE_BYTES - committed;
        throw new ConflictException(
          `This upload would exceed your ${formatBytes(MAX_ACCOUNT_STORAGE_BYTES)} account storage limit. ` +
            `${formatBytes(usage.storedBytes)} stored` +
            (usage.reservedBytes > 0n
              ? `, ${formatBytes(usage.reservedBytes)} reserved by uploads in progress`
              : '') +
            `; ${remaining > 0n ? `${formatBytes(remaining)} available` : 'no space available'}. ` +
            `Delete some files to free up space.`,
        );
      }

      const raceConflict = await tx.node.findFirst({
        where: { dataRoomId, parentNodeId, nameKey },
      });
      if (raceConflict) {
        throw new ConflictException('A file or folder with that name already exists here');
      }

      const fileNode = await tx.node.create({
        data: {
          dataRoomId,
          parentNodeId,
          kind: NodeKind.FILE,
          name: trimmedName,
          nameKey,
          createdBy: userId,
        },
      });

      const uploadSessionId = this.storage.newUploadSessionId();
      const objectKey = this.storage.buildObjectKey(fileNode.id, uploadSessionId);

      await tx.fileObject.create({
        data: {
          nodeId: fileNode.id,
          objectKey,
          mediaType: declaredType,
          sizeBytes: BigInt(declaredSize),
          status: FileStatus.PENDING,
        },
      });

      await tx.uploadSession.create({
        data: {
          id: uploadSessionId,
          fileNodeId: fileNode.id,
          createdBy: userId,
          expectedSize: BigInt(declaredSize),
          expectedType: declaredType,
          status: UploadSessionStatus.PENDING,
          expiresAt: new Date(Date.now() + UPLOAD_SESSION_TTL_MS),
        },
      });

      await applyAncestorCounterDelta(tx, dataRoomId, parentNodeId, { fileDelta: 1 });

      return { fileNodeId: fileNode.id, uploadSessionId, objectKey };
    });

    const target = await this.storage.createSignedUploadUrl(result.objectKey);
    return {
      fileNodeId: result.fileNodeId,
      uploadSessionId: result.uploadSessionId,
      signedUrl: target.signedUrl,
      uploadToken: target.token,
    };
  }

  async completeUpload(uploadSessionId: string, userId: string) {
    const session = await this.prisma.uploadSession.findUnique({
      where: { id: uploadSessionId },
      include: { fileNode: { include: { fileObject: true } } },
    });
    if (!session) throw new NotFoundException('Upload session not found');
    if (session.createdBy !== userId) throw new ForbiddenException('Not your upload session');

    if (session.status === UploadSessionStatus.COMPLETED) {
      // Idempotent: return the already-completed result without double-counting.
      return { fileNodeId: session.fileNodeId, status: 'READY' as const };
    }
    if (session.status !== UploadSessionStatus.PENDING) {
      throw new ConflictException('Upload session is no longer active');
    }
    if (session.expiresAt.getTime() < Date.now()) {
      await this.failUploadSession(session.id, session.fileNodeId, session.createdBy);
      throw new ConflictException('Upload session expired');
    }

    const fileObject = session.fileNode.fileObject;
    if (!fileObject) throw new NotFoundException('File metadata not found');

    const observed = await this.storage.getObjectMetadata(fileObject.objectKey);
    if (!observed) {
      throw new ConflictException('Uploaded object was not found in Storage');
    }
    if (observed.sizeBytes !== Number(session.expectedSize)) {
      // Discard the object rather than leaving it in the bucket: an under-declared
      // reservation must not be able to park bytes outside the account quota.
      await this.failUploadSession(session.id, session.fileNodeId, session.createdBy);
      throw new ConflictException('Uploaded file size does not match the reservation');
    }

    const node = session.fileNode;
    await this.prisma.$transaction(async (tx) => {
      await tx.fileObject.update({
        where: { nodeId: node.id },
        data: { status: FileStatus.READY, sizeBytes: BigInt(observed.sizeBytes) },
      });
      await tx.uploadSession.update({
        where: { id: session.id },
        data: { status: UploadSessionStatus.COMPLETED, completedAt: new Date() },
      });
      await applyAncestorCounterDelta(tx, node.dataRoomId, node.parentNodeId, {
        byteDelta: BigInt(observed.sizeBytes),
      });
    });

    return { fileNodeId: node.id, status: 'READY' as const };
  }

  private async failUploadSession(
    sessionId: string,
    fileNodeId: string,
    userId: string,
  ): Promise<void> {
    const node = await this.prisma.node.findUnique({
      where: { id: fileNodeId },
      include: { fileObject: true },
    });
    if (!node) return;
    await this.prisma.$transaction(async (tx) => {
      await tx.uploadSession.update({
        where: { id: sessionId },
        data: { status: UploadSessionStatus.FAILED },
      });
      await applyAncestorCounterDelta(tx, node.dataRoomId, node.parentNodeId, { fileDelta: -1 });
      await tx.node.delete({ where: { id: fileNodeId } });
    });
    if (node.fileObject) {
      await this.storage.deleteObject(node.fileObject.objectKey);
    }
    void userId; // reserved for future audit logging
  }

  async cancelUpload(uploadSessionId: string, userId: string): Promise<void> {
    const session = await this.prisma.uploadSession.findUnique({ where: { id: uploadSessionId } });
    if (!session) throw new NotFoundException('Upload session not found');
    if (session.createdBy !== userId) throw new ForbiddenException('Not your upload session');
    if (session.status !== UploadSessionStatus.PENDING) return;
    await this.failUploadSession(session.id, session.fileNodeId, userId);
  }

  async getFileView(fileId: string, actor: Actor) {
    const access = await this.accessResolver.resolveNodeAccess(fileId, actor);
    const target = access.ancestorChain[0];
    if (!access.authorized || !target || target.kind !== 'FILE') {
      throw new NotFoundException('File not available');
    }

    const fileObject = await this.prisma.fileObject.findUnique({ where: { nodeId: fileId } });
    if (!fileObject || fileObject.status !== FileStatus.READY) {
      throw new NotFoundException('File not available');
    }

    const [viewUrl, dataRoom] = await Promise.all([
      this.storage.createSignedViewUrl(fileObject.objectKey),
      this.prisma.dataRoom.findUnique({ where: { id: target.dataRoomId } }),
    ]);
    return {
      id: target.id,
      name: target.name,
      dataRoomId: target.dataRoomId,
      dataRoomName: dataRoom?.name ?? '',
      breadcrumb: buildBreadcrumb(access.ancestorChain, access.effectiveScopeNodeId),
      viewUrl,
      sizeBytes: fileObject.sizeBytes.toString(),
    };
  }

  async renameFile(fileId: string, name: string, userId: string): Promise<void> {
    const node = await this.prisma.node.findUnique({
      where: { id: fileId },
      include: { dataRoom: true },
    });
    if (!node || node.kind !== NodeKind.FILE) throw new NotFoundException('File not found');
    if (node.dataRoom.ownerUserId !== userId) throw new ForbiddenException('Owner access required');

    const trimmedName = name.trim();
    if (!isValidPdfFileName(trimmedName)) {
      throw new BadRequestException('File name must end in .pdf');
    }
    const nameKey = toNameKey(trimmedName);

    const conflict = await this.prisma.node.findFirst({
      where: {
        dataRoomId: node.dataRoomId,
        parentNodeId: node.parentNodeId,
        nameKey,
        NOT: { id: fileId },
      },
    });
    if (conflict)
      throw new ConflictException('A file or folder with that name already exists here');

    await this.prisma.node.update({ where: { id: fileId }, data: { name: trimmedName, nameKey } });
  }

  async deleteFile(fileId: string, userId: string): Promise<void> {
    const node = await this.prisma.node.findUnique({
      where: { id: fileId },
      include: { dataRoom: true, fileObject: true },
    });
    if (!node || node.kind !== NodeKind.FILE) throw new NotFoundException('File not found');
    if (node.dataRoom.ownerUserId !== userId) throw new ForbiddenException('Owner access required');

    const wasReady = node.fileObject?.status === FileStatus.READY;
    const sizeBytes = wasReady ? node.fileObject!.sizeBytes : 0n;

    await this.prisma.$transaction(async (tx) => {
      await applyAncestorCounterDelta(tx, node.dataRoomId, node.parentNodeId, {
        fileDelta: -1,
        byteDelta: -sizeBytes,
      });
      await tx.node.delete({ where: { id: fileId } });
    });

    if (node.fileObject) {
      await this.storage.deleteObject(node.fileObject.objectKey);
    }
  }

  async moveFile(
    fileId: string,
    destinationParentNodeId: string | null,
    userId: string,
  ): Promise<void> {
    const node = await this.prisma.node.findUnique({
      where: { id: fileId },
      include: { dataRoom: true, fileObject: true },
    });
    if (!node || node.kind !== NodeKind.FILE) throw new NotFoundException('File not found');
    if (node.dataRoom.ownerUserId !== userId) throw new ForbiddenException('Owner access required');
    if (node.fileObject?.status !== FileStatus.READY) {
      throw new ConflictException('Only a ready file can be moved');
    }
    if (destinationParentNodeId === node.parentNodeId) {
      throw new BadRequestException('File is already in that folder');
    }

    if (destinationParentNodeId) {
      const destination = await this.prisma.node.findFirst({
        where: { id: destinationParentNodeId, dataRoomId: node.dataRoomId },
      });
      if (!destination || destination.kind !== NodeKind.FOLDER) {
        throw new NotFoundException('Destination folder not found');
      }
    }

    const nameKey = node.nameKey;
    const sizeBytes = node.fileObject.sizeBytes;

    await this.prisma.$transaction(async (tx) => {
      const destStats = destinationParentNodeId
        ? await lockFolderStats(tx, destinationParentNodeId)
        : await lockDataRoomStats(tx, node.dataRoomId);
      if (destStats && destStats.direct_file_count >= MAX_DIRECT_FILES_PER_FOLDER) {
        throw new ConflictException(
          `The destination already has the maximum of ${MAX_DIRECT_FILES_PER_FOLDER} active files`,
        );
      }

      const conflict = await tx.node.findFirst({
        where: {
          dataRoomId: node.dataRoomId,
          parentNodeId: destinationParentNodeId,
          nameKey,
          NOT: { id: fileId },
        },
      });
      if (conflict)
        throw new ConflictException(
          'A file or folder with that name already exists at the destination',
        );

      await applyAncestorCounterDelta(tx, node.dataRoomId, node.parentNodeId, {
        fileDelta: -1,
        byteDelta: -sizeBytes,
      });
      await applyAncestorCounterDelta(tx, node.dataRoomId, destinationParentNodeId, {
        fileDelta: 1,
        byteDelta: sizeBytes,
      });
      await tx.node.update({
        where: { id: fileId },
        data: { parentNodeId: destinationParentNodeId },
      });
    });
  }
}
