import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { AccessResolverService } from '../sharing/access-resolver.service';
import { escapeLikePattern, toNameKey } from '../common/name-key.util';
import { buildBreadcrumb } from '../common/breadcrumb.util';
import { SEARCH_RESULT_CAP } from '../common/constants';

export interface SearchResultItem {
  nodeId: string;
  kind: 'FOLDER' | 'FILE';
  name: string;
  dataRoomId: string;
  dataRoomName: string;
  breadcrumb: { id: string; name: string }[];
}

// Fetch more raw candidates than the public cap: authorization is verified
// per-candidate below (same resolver used everywhere else), which can drop
// some rows that matched by name but fall outside the caller's actual scope.
const CANDIDATE_FETCH_LIMIT = 200;

@Injectable()
export class SearchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accessResolver: AccessResolverService,
  ) {}

  async search(
    rawQuery: string,
    userId: string,
  ): Promise<{ items: SearchResultItem[]; truncated: boolean }> {
    const trimmed = rawQuery.trim();
    if (trimmed.replace(/\s/g, '').length < 2) {
      return { items: [], truncated: false };
    }
    const nameKey = toNameKey(trimmed);
    const pattern = `%${escapeLikePattern(nameKey)}%`;

    // Rooms the caller can reach at all: owned, or holding any active grant.
    const accessibleDataRoomIds = await this.prisma.$queryRaw<Array<{ data_room_id: string }>>`
      SELECT id AS data_room_id FROM data_rooms WHERE owner_user_id = ${userId}::uuid
      UNION
      SELECT data_room_id FROM share_grants
      WHERE subject_type = 'USER' AND recipient_user_id = ${userId}::uuid AND revoked_at IS NULL
        AND (expires_at IS NULL OR expires_at > now());
    `;
    if (accessibleDataRoomIds.length === 0) {
      return { items: [], truncated: false };
    }
    const roomIds = accessibleDataRoomIds.map((r) => r.data_room_id);

    const candidates = await this.prisma.$queryRaw<
      Array<{
        id: string;
        kind: 'FOLDER' | 'FILE';
        name: string;
        name_key: string;
        data_room_id: string;
        data_room_name: string;
      }>
    >`
      SELECT n.id, n.kind, n.name, n.name_key, n.data_room_id, dr.name AS data_room_name
      FROM nodes n
      JOIN data_rooms dr ON dr.id = n.data_room_id
      LEFT JOIN file_objects fo ON fo.node_id = n.id
      WHERE n.name_key ILIKE ${pattern} ESCAPE '\\'
        AND n.data_room_id = ANY(${roomIds}::uuid[])
        AND (n.kind = 'FOLDER' OR (n.kind = 'FILE' AND fo.status = 'READY'))
      ORDER BY
        (n.name_key = ${nameKey}) DESC,
        (n.name_key LIKE ${escapeLikePattern(nameKey) + '%'}) DESC,
        n.name_key ASC,
        n.id ASC
      LIMIT ${CANDIDATE_FETCH_LIMIT};
    `;

    const items: SearchResultItem[] = [];
    for (const candidate of candidates) {
      if (items.length >= SEARCH_RESULT_CAP) break;
      const access = await this.accessResolver.resolveNodeAccess(candidate.id, {
        type: 'user',
        userId,
      });
      if (!access.authorized) continue;

      const breadcrumb = buildBreadcrumb(access.ancestorChain, access.effectiveScopeNodeId);
      items.push({
        nodeId: candidate.id,
        kind: candidate.kind,
        name: candidate.name,
        dataRoomId: candidate.data_room_id,
        dataRoomName: candidate.data_room_name,
        breadcrumb,
      });
    }

    const truncated =
      candidates.length >= CANDIDATE_FETCH_LIMIT && items.length >= SEARCH_RESULT_CAP;
    return { items, truncated };
  }
}
