export type Actor =
  { type: 'user'; userId: string } | { type: 'public'; token: string } | { type: 'none' };

export interface AncestorRow {
  id: string;
  parentNodeId: string | null;
  dataRoomId: string;
  kind: 'FOLDER' | 'FILE';
  name: string;
  blocksInheritedShares: boolean;
  depth: number; // 0 = target node, increasing toward the Data Room root
}

export interface ResolvedNodeAccess {
  authorized: boolean;
  isOwner: boolean;
  /** Node the caller's access effectively starts at; null means the Data Room root (owner or Data Room-wide grant). */
  effectiveScopeNodeId: string | null;
  grantId?: string;
  /** Ancestor chain for the target node, ordered target(depth 0) -> root ancestor. Empty for Data Room-root checks. */
  ancestorChain: AncestorRow[];
}

export interface ResolvedRootAccess {
  authorized: boolean;
  isOwner: boolean;
  grantId?: string;
}
