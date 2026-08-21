import { PrismaService } from '../database/prisma.service';

export interface SubtreeMember {
  id: string;
  kind: 'FOLDER' | 'FILE';
  sizeBytes: bigint;
  status: string | null;
}

/** Target node plus every descendant, any depth, via a recursive CTE. */
export async function getSubtreeMembers(
  prisma: PrismaService,
  nodeId: string,
): Promise<SubtreeMember[]> {
  const rows = await prisma.$queryRaw<
    Array<{ id: string; kind: 'FOLDER' | 'FILE'; size_bytes: bigint | null; status: string | null }>
  >`
    WITH RECURSIVE subtree AS (
      SELECT id, kind FROM nodes WHERE id = ${nodeId}::uuid
      UNION ALL
      SELECT n.id, n.kind FROM nodes n JOIN subtree s ON n.parent_node_id = s.id
    )
    SELECT s.id, s.kind, fo.size_bytes, fo.status
    FROM subtree s
    LEFT JOIN file_objects fo ON fo.node_id = s.id;
  `;
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    sizeBytes: r.size_bytes ?? 0n,
    status: r.status,
  }));
}

export interface SubtreeImpact {
  descendantFolderCount: number;
  descendantFileCount: number;
  descendantReadySizeBytes: bigint;
  allNodeIds: string[];
}

export function summarizeSubtree(members: SubtreeMember[], rootId: string): SubtreeImpact {
  const descendants = members.filter((m) => m.id !== rootId);
  return {
    descendantFolderCount: descendants.filter((m) => m.kind === 'FOLDER').length,
    descendantFileCount: descendants.filter((m) => m.kind === 'FILE').length,
    descendantReadySizeBytes: members
      .filter((m) => m.status === 'READY')
      .reduce((sum, m) => sum + m.sizeBytes, 0n),
    allNodeIds: members.map((m) => m.id),
  };
}
