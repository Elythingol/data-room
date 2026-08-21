import { AncestorRow } from '../sharing/access-resolver.types';

export interface BreadcrumbEntry {
  id: string;
  name: string;
  kind: 'FOLDER' | 'FILE';
}

/**
 * Ancestors of the target, truncated at the caller's effective scope root, oldest first.
 *
 * The target itself is excluded. `chain[0]` is the requested node (depth 0), and callers
 * render the current item separately from its trail, so including it here would print the
 * name twice.
 */
export function buildBreadcrumb(
  chain: AncestorRow[],
  effectiveScopeNodeId: string | null,
): BreadcrumbEntry[] {
  const cutoffIndex = effectiveScopeNodeId
    ? chain.findIndex((a) => a.id === effectiveScopeNodeId)
    : -1;
  const visible = cutoffIndex >= 0 ? chain.slice(0, cutoffIndex + 1) : chain;
  return visible
    .slice(1)
    .reverse()
    .map((a) => ({ id: a.id, name: a.name, kind: a.kind }));
}
