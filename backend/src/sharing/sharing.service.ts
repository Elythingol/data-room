import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac } from 'node:crypto';
import { PrismaService } from '../database/prisma.service';
import { AccessResolverService } from './access-resolver.service';
import { getSubtreeMembers, summarizeSubtree } from '../common/subtree.util';
import { toNameKey } from '../common/name-key.util';
import { ShareSubjectType } from '@prisma/client';

export interface ShareStateRecipient {
  grantId: string;
  userId: string;
  displayName: string | null;
  email: string;
}

export interface ShareState {
  publicLink: { grantId: string; url: string } | null;
  recipients: ShareStateRecipient[];
}

@Injectable()
export class SharingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly accessResolver: AccessResolverService,
  ) {}

  private derivePublicToken(grantId: string): string {
    return createHmac('sha256', this.config.getOrThrow<string>('SUPABASE_SECRET_KEY'))
      .update(`public-link:${grantId}`)
      .digest('base64url');
  }

  private buildPublicUrl(grantId: string): string {
    const token = this.derivePublicToken(grantId);
    return `${this.config.getOrThrow<string>('APP_BASE_URL')}/public/${token}`;
  }

  private async assertOwnerAndScope(
    dataRoomId: string,
    scopeNodeId: string | undefined,
    userId: string,
  ): Promise<void> {
    const dataRoom = await this.prisma.dataRoom.findUnique({ where: { id: dataRoomId } });
    if (!dataRoom) throw new NotFoundException('Data Room not found');
    if (dataRoom.ownerUserId !== userId) throw new ForbiddenException('Owner access required');

    if (scopeNodeId) {
      const node = await this.prisma.node.findFirst({ where: { id: scopeNodeId, dataRoomId } });
      if (!node) throw new NotFoundException('Item not found');
    }
  }

  async getShareState(
    dataRoomId: string,
    scopeNodeId: string | undefined,
    userId: string,
  ): Promise<ShareState> {
    await this.assertOwnerAndScope(dataRoomId, scopeNodeId, userId);

    const grants = await this.prisma.shareGrant.findMany({
      where: { dataRoomId, scopeNodeId: scopeNodeId ?? null, revokedAt: null },
      include: { recipient: true },
    });

    const linkGrant = grants.find((g) => g.subjectType === ShareSubjectType.LINK);
    const userGrants = grants.filter((g) => g.subjectType === ShareSubjectType.USER && g.recipient);

    return {
      publicLink: linkGrant
        ? { grantId: linkGrant.id, url: this.buildPublicUrl(linkGrant.id) }
        : null,
      recipients: userGrants.map((g) => ({
        grantId: g.id,
        userId: g.recipientUserId as string,
        displayName: g.recipient?.displayName ?? null,
        email: g.recipient?.email ?? '',
      })),
    };
  }

  async createPublicLink(dataRoomId: string, scopeNodeId: string | undefined, userId: string) {
    await this.assertOwnerAndScope(dataRoomId, scopeNodeId, userId);

    const existing = await this.prisma.shareGrant.findFirst({
      where: {
        dataRoomId,
        scopeNodeId: scopeNodeId ?? null,
        subjectType: ShareSubjectType.LINK,
        revokedAt: null,
      },
    });
    const grant =
      existing ??
      (await this.prisma.shareGrant.create({
        data: {
          dataRoomId,
          scopeNodeId: scopeNodeId ?? null,
          subjectType: ShareSubjectType.LINK,
          createdBy: userId,
        },
      }));

    // Persist the hash now that we have a stable grant id to derive the token from.
    const tokenHash = this.accessResolver.hashPublicToken(this.derivePublicToken(grant.id));
    if (grant.tokenHash !== tokenHash) {
      await this.prisma.shareGrant.update({ where: { id: grant.id }, data: { tokenHash } });
    }

    return { grantId: grant.id, url: this.buildPublicUrl(grant.id) };
  }

  async revokePublicLink(grantId: string, userId: string): Promise<void> {
    await this.revokeGrant(grantId, userId, ShareSubjectType.LINK);
  }

  async revokeUserShare(grantId: string, userId: string): Promise<void> {
    await this.revokeGrant(grantId, userId, ShareSubjectType.USER);
  }

  private async revokeGrant(
    grantId: string,
    userId: string,
    expectedType: ShareSubjectType,
  ): Promise<void> {
    const grant = await this.prisma.shareGrant.findUnique({
      where: { id: grantId },
      include: { dataRoom: true },
    });
    if (!grant || grant.subjectType !== expectedType)
      throw new NotFoundException('Share not found');
    if (grant.dataRoom.ownerUserId !== userId)
      throw new ForbiddenException('Owner access required');
    if (grant.revokedAt) return;
    await this.prisma.shareGrant.update({
      where: { id: grantId },
      data: { revokedAt: new Date() },
    });
  }

  async createUserShares(
    dataRoomId: string,
    scopeNodeId: string | undefined,
    recipientEmails: string[],
    userId: string,
  ): Promise<ShareState> {
    await this.assertOwnerAndScope(dataRoomId, scopeNodeId, userId);

    const owner = await this.prisma.appUser.findUniqueOrThrow({ where: { id: userId } });
    const normalizedKeys = [...new Set(recipientEmails.map((e) => toNameKey(e)))];

    if (normalizedKeys.includes(owner.emailKey)) {
      throw new BadRequestException('You cannot share an item with yourself');
    }

    const resolvedUsers = await this.prisma.appUser.findMany({
      where: { emailKey: { in: normalizedKeys } },
    });
    const resolvedByKey = new Map(resolvedUsers.map((u) => [u.emailKey, u]));
    const unknown = normalizedKeys.filter((key) => !resolvedByKey.has(key));
    if (unknown.length > 0) {
      throw new BadRequestException(`No account exists for: ${unknown.join(', ')}`);
    }

    await this.prisma.$transaction(async (tx) => {
      for (const recipient of resolvedUsers) {
        const existing = await tx.shareGrant.findFirst({
          where: {
            dataRoomId,
            scopeNodeId: scopeNodeId ?? null,
            subjectType: ShareSubjectType.USER,
            recipientUserId: recipient.id,
            revokedAt: null,
          },
        });
        if (!existing) {
          await tx.shareGrant.create({
            data: {
              dataRoomId,
              scopeNodeId: scopeNodeId ?? null,
              subjectType: ShareSubjectType.USER,
              recipientUserId: recipient.id,
              createdBy: userId,
            },
          });
        }
      }
    });

    return this.getShareState(dataRoomId, scopeNodeId, userId);
  }

  async getMakePrivateImpact(dataRoomId: string, scopeNodeId: string | undefined, userId: string) {
    await this.assertOwnerAndScope(dataRoomId, scopeNodeId, userId);

    if (!scopeNodeId) {
      const [stats, activeGrants] = await Promise.all([
        this.prisma.dataRoomStats.findUnique({ where: { dataRoomId } }),
        this.prisma.shareGrant.count({ where: { dataRoomId, revokedAt: null } }),
      ]);
      return {
        descendantFolderCount: stats?.descendantFolderCount ?? 0,
        descendantFileCount: stats?.descendantFileCount ?? 0,
        activeGrantsToRevoke: activeGrants,
      };
    }

    const members = await getSubtreeMembers(this.prisma, scopeNodeId);
    const impact = summarizeSubtree(members, scopeNodeId);
    const activeGrants = await this.prisma.shareGrant.count({
      where: { dataRoomId, scopeNodeId: { in: impact.allNodeIds }, revokedAt: null },
    });
    return {
      descendantFolderCount: impact.descendantFolderCount,
      descendantFileCount: impact.descendantFileCount,
      activeGrantsToRevoke: activeGrants,
    };
  }

  async makePrivate(
    dataRoomId: string,
    scopeNodeId: string | undefined,
    userId: string,
  ): Promise<void> {
    await this.assertOwnerAndScope(dataRoomId, scopeNodeId, userId);

    if (!scopeNodeId) {
      await this.prisma.shareGrant.updateMany({
        where: { dataRoomId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return;
    }

    const members = await getSubtreeMembers(this.prisma, scopeNodeId);
    const subtreeIds = members.map((m) => m.id);

    await this.prisma.$transaction([
      this.prisma.shareGrant.updateMany({
        where: { dataRoomId, scopeNodeId: { in: subtreeIds }, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
      this.prisma.node.update({
        where: { id: scopeNodeId },
        data: { blocksInheritedShares: true },
      }),
    ]);
  }

  /** Active shares the current owner has created, grouped by resource, for Settings > Shared by me. */
  async listSharedByMe(userId: string) {
    const grants = await this.prisma.shareGrant.findMany({
      where: { dataRoom: { ownerUserId: userId }, revokedAt: null },
      include: { dataRoom: true, scopeNode: true, recipient: true },
      orderBy: { createdAt: 'desc' },
    });

    const groups = new Map<
      string,
      {
        dataRoomId: string;
        scopeNodeId: string | null;
        name: string;
        kind: 'DATA_ROOM' | 'FOLDER' | 'FILE';
        publicLink: { grantId: string; url: string } | null;
        recipients: ShareStateRecipient[];
      }
    >();

    for (const grant of grants) {
      const key = `${grant.dataRoomId}:${grant.scopeNodeId ?? 'root'}`;
      if (!groups.has(key)) {
        groups.set(key, {
          dataRoomId: grant.dataRoomId,
          scopeNodeId: grant.scopeNodeId,
          name: grant.scopeNode?.name ?? grant.dataRoom.name,
          kind: grant.scopeNode ? grant.scopeNode.kind : 'DATA_ROOM',
          publicLink: null,
          recipients: [],
        });
      }
      const group = groups.get(key)!;
      if (grant.subjectType === ShareSubjectType.LINK) {
        group.publicLink = { grantId: grant.id, url: this.buildPublicUrl(grant.id) };
      } else if (grant.recipient) {
        group.recipients.push({
          grantId: grant.id,
          userId: grant.recipient.id,
          displayName: grant.recipient.displayName,
          email: grant.recipient.email,
        });
      }
    }

    return [...groups.values()];
  }

  /** Resolves a raw public token to its grant scope, for the unauthenticated public routes. */
  async resolvePublicToken(token: string) {
    const tokenHash = this.accessResolver.hashPublicToken(token);
    const grant = await this.prisma.shareGrant.findFirst({
      where: {
        tokenHash,
        subjectType: ShareSubjectType.LINK,
        revokedAt: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      include: { scopeNode: true, dataRoom: true },
    });
    if (!grant) throw new NotFoundException('This link is invalid or no longer available');

    return {
      dataRoomId: grant.dataRoomId,
      dataRoomName: grant.dataRoom.name,
      nodeId: grant.scopeNodeId,
      kind: grant.scopeNode ? grant.scopeNode.kind : ('DATA_ROOM' as const),
    };
  }

  /** Active incoming shares' entry points for the current user, for My Files > Shared With Me. */
  async listSharedWithMe(userId: string) {
    const grants = await this.prisma.shareGrant.findMany({
      where: {
        subjectType: ShareSubjectType.USER,
        recipientUserId: userId,
        revokedAt: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      include: { dataRoom: { include: { owner: true } }, scopeNode: true },
      orderBy: { createdAt: 'desc' },
    });

    return grants.map((grant) => ({
      grantId: grant.id,
      dataRoomId: grant.dataRoomId,
      dataRoomName: grant.dataRoom.name,
      ownerDisplayName: grant.dataRoom.owner.displayName ?? grant.dataRoom.owner.email,
      scopeNodeId: grant.scopeNodeId,
      kind: grant.scopeNode ? grant.scopeNode.kind : ('DATA_ROOM' as const),
      name: grant.scopeNode?.name ?? grant.dataRoom.name,
    }));
  }
}
