import { AncestorRow } from '../sharing/access-resolver.types';

export interface BreadcrumbEntry {
  id: string;
  name: string;
  kind: 'FOLDER' | 'FILE';
}

/** Ancestor chain (target..root) truncated at the caller's effective scope root, oldest first. */
export function buildBreadcrumb(
  chain: AncestorRow[],
  effectiveScopeNodeId: string | null,
): BreadcrumbEntry[] {
  const cutoffIndex = effectiveScopeNodeId
    ? chain.findIndex((a) => a.id === effectiveScopeNodeId)
    : -1;
  const visible = cutoffIndex >= 0 ? chain.slice(0, cutoffIndex + 1) : chain;
  return [...visible].reverse().map((a) => ({ id: a.id, name: a.name, kind: a.kind }));
}
