import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { PrismaService } from '../database/prisma.service';
import {
  Actor,
  AncestorRow,
  ResolvedNodeAccess,
  ResolvedRootAccess,
} from './access-resolver.types';

@Injectable()
export class AccessResolverService {
  constructor(private readonly prisma: PrismaService) {}

  hashPublicToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  /** Ordered target(depth 0) -> root ancestor(highest depth). */
  async getAncestorChain(nodeId: string): Promise<AncestorRow[]> {
    const rows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        parent_node_id: string | null;
        data_room_id: string;
        kind: 'FOLDER' | 'FILE';
        name: string;
        blocks_inherited_shares: boolean;
        depth: number;
      }>
    >`
      WITH RECURSIVE ancestors AS (
        SELECT id, parent_node_id, data_room_id, kind, name, blocks_inherited_shares, 0 AS depth
        FROM nodes WHERE id = ${nodeId}::uuid
        UNION ALL
        SELECT n.id, n.parent_node_id, n.data_room_id, n.kind, n.name, n.blocks_inherited_shares, a.depth + 1
        FROM nodes n
        JOIN ancestors a ON n.id = a.parent_node_id
      )
      SELECT * FROM ancestors ORDER BY depth ASC;
    `;
    return rows.map((r) => ({
      id: r.id,
      parentNodeId: r.parent_node_id,
      dataRoomId: r.data_room_id,
      kind: r.kind,
      name: r.name,
      blocksInheritedShares: r.blocks_inherited_shares,
      depth: r.depth,
    }));
  }

  /**
   * Owner check, then nearest-barrier-aware grant resolution per ADR-004
   * "Sharing and authorization queries". Independent per requested node.
   */
  async resolveNodeAccess(nodeId: string, actor: Actor): Promise<ResolvedNodeAccess> {
    const ancestorChain = await this.getAncestorChain(nodeId);
    if (ancestorChain.length === 0) {
      return { authorized: false, isOwner: false, effectiveScopeNodeId: null, ancestorChain: [] };
    }
    const dataRoomId = ancestorChain[0].dataRoomId;

    if (actor.type === 'user') {
      const dataRoom = await this.prisma.dataRoom.findUnique({ where: { id: dataRoomId } });
      if (dataRoom?.ownerUserId === actor.userId) {
        return { authorized: true, isOwner: true, effectiveScopeNodeId: null, ancestorChain };
      }
    }

    const barrier = ancestorChain.find((a) => a.blocksInheritedShares);
    const validScopeNodeIds = barrier
      ? ancestorChain.filter((a) => a.depth <= barrier.depth).map((a) => a.id)
      : ancestorChain.map((a) => a.id);
    const allowDataRoomWide = !barrier;

    const grant = await this.findBestGrant(dataRoomId, validScopeNodeIds, allowDataRoomWide, actor);
    if (!grant) {
      return { authorized: false, isOwner: false, effectiveScopeNodeId: null, ancestorChain };
    }

    return {
      authorized: true,
      isOwner: false,
      effectiveScopeNodeId: grant.scopeNodeId,
      grantId: grant.id,
      ancestorChain,
    };
  }

  /** Data Room root access: owner, or an active Data Room-wide grant (scope_node_id IS NULL). */
  async resolveRootAccess(dataRoomId: string, actor: Actor): Promise<ResolvedRootAccess> {
    if (actor.type === 'user') {
      const dataRoom = await this.prisma.dataRoom.findUnique({ where: { id: dataRoomId } });
      if (dataRoom?.ownerUserId === actor.userId) {
        return { authorized: true, isOwner: true };
      }
    }
    const grant = await this.findBestGrant(dataRoomId, [], true, actor);
    if (!grant) {
      return { authorized: false, isOwner: false };
    }
    return { authorized: true, isOwner: false, grantId: grant.id };
  }

  private async findBestGrant(
    dataRoomId: string,
    validScopeNodeIds: string[],
    allowDataRoomWide: boolean,
    actor: Actor,
  ): Promise<{ id: string; scopeNodeId: string | null } | null> {
    if (actor.type === 'none') return null;

    const scopeCondition = allowDataRoomWide
      ? { OR: [{ scopeNodeId: { in: validScopeNodeIds } }, { scopeNodeId: null }] }
      : { scopeNodeId: { in: validScopeNodeIds } };

    const subjectCondition =
      actor.type === 'user'
        ? { subjectType: 'USER' as const, recipientUserId: actor.userId }
        : { subjectType: 'LINK' as const, tokenHash: this.hashPublicToken(actor.token) };

    const grants = await this.prisma.shareGrant.findMany({
      where: {
        dataRoomId,
        revokedAt: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        ...subjectCondition,
        ...scopeCondition,
      },
      select: { id: true, scopeNodeId: true },
    });

    if (grants.length === 0) return null;

    // Prefer the most specific (deepest / closest-to-target) scope; a null scope (Data Room-wide) is least specific.
    const depthOf = (scopeNodeId: string | null) => {
      if (scopeNodeId === null) return Number.POSITIVE_INFINITY;
      const idx = validScopeNodeIds.indexOf(scopeNodeId);
      return idx === -1 ? Number.POSITIVE_INFINITY : idx;
    };
    grants.sort((a, b) => depthOf(a.scopeNodeId) - depthOf(b.scopeNodeId));
    return grants[0];
  }
}
