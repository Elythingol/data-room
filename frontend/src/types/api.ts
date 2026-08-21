export type NodeKind = 'FOLDER' | 'FILE';

export interface NodeSummary {
  id: string;
  kind: NodeKind;
  name: string;
  createdAt: string;
  sizeBytes: string | null;
}

export interface PaginatedResult<T> {
  items: T[];
  nextCursor: string | null;
}

export interface BreadcrumbEntry {
  id: string;
  name: string;
  kind: NodeKind;
}

export interface FolderStatsSummary {
  directFileCount: number;
  directFolderCount: number;
  descendantFileCount: number;
  descendantFolderCount: number;
  descendantSizeBytes: string;
}

export interface DataRoomSummary {
  id: string;
  name: string;
  isDefault: boolean;
}

export interface DataRoomRootDetail {
  id: string;
  name: string;
  isOwner: boolean;
  stats: FolderStatsSummary | null;
  page: PaginatedResult<NodeSummary>;
}

export interface FolderDetail {
  id: string;
  name: string;
  dataRoomId: string;
  dataRoomName: string;
  breadcrumb: BreadcrumbEntry[];
  isOwner: boolean;
  stats: FolderStatsSummary | null;
  page: PaginatedResult<NodeSummary>;
}

export interface FileViewDetail {
  id: string;
  name: string;
  dataRoomId: string;
  dataRoomName: string;
  breadcrumb: BreadcrumbEntry[];
  viewUrl: string;
  sizeBytes: string;
}

export interface DeleteImpact {
  descendantFolderCount: number;
  descendantFileCount: number;
  descendantReadySizeBytes: string;
}

export interface ShareRecipient {
  grantId: string;
  userId: string;
  displayName: string | null;
  email: string;
}

export interface ShareState {
  publicLink: { grantId: string; url: string } | null;
  recipients: ShareRecipient[];
}

export interface SharedByMeGroup {
  dataRoomId: string;
  scopeNodeId: string | null;
  name: string;
  kind: 'DATA_ROOM' | NodeKind;
  publicLink: { grantId: string; url: string } | null;
  recipients: ShareRecipient[];
}

export interface SharedWithMeEntry {
  grantId: string;
  dataRoomId: string;
  dataRoomName: string;
  ownerDisplayName: string;
  scopeNodeId: string | null;
  kind: 'DATA_ROOM' | NodeKind;
  name: string;
}

export interface MakePrivateImpact {
  descendantFolderCount: number;
  descendantFileCount: number;
  activeGrantsToRevoke: number;
}

export interface SearchResultItem {
  nodeId: string;
  kind: NodeKind;
  name: string;
  dataRoomId: string;
  dataRoomName: string;
  breadcrumb: { id: string; name: string }[];
}

export interface SearchResponse {
  items: SearchResultItem[];
  truncated: boolean;
}

export interface UploadSessionResult {
  fileNodeId: string;
  uploadSessionId: string;
  signedUrl: string;
  uploadToken: string;
}

export interface PublicResolveResult {
  dataRoomId: string;
  dataRoomName: string;
  nodeId: string | null;
  kind: 'DATA_ROOM' | NodeKind;
}
