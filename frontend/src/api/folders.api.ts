import { httpClient } from './http-client';
import type { DeleteImpact, FolderDetail, PaginatedResult, NodeSummary } from '../types/api';

export async function fetchFolderDetail(folderId: string): Promise<FolderDetail> {
  const { data } = await httpClient.get<FolderDetail>(`/folders/${folderId}`);
  return data;
}

export async function fetchFolderChildren(
  folderId: string,
  cursor?: string,
): Promise<PaginatedResult<NodeSummary>> {
  const { data } = await httpClient.get<PaginatedResult<NodeSummary>>(
    `/folders/${folderId}/children`,
    {
      params: cursor ? { cursor } : undefined,
    },
  );
  return data;
}

export async function createFolder(input: {
  dataRoomId: string;
  parentNodeId?: string;
  name: string;
}): Promise<{ id: string }> {
  const { data } = await httpClient.post<{ id: string }>('/folders', input);
  return data;
}

export async function renameFolder(folderId: string, name: string): Promise<void> {
  await httpClient.patch(`/folders/${folderId}`, { name });
}

export async function fetchFolderDeleteImpact(folderId: string): Promise<DeleteImpact> {
  const { data } = await httpClient.get<DeleteImpact>(`/folders/${folderId}/delete-impact`);
  return data;
}

export async function deleteFolder(folderId: string): Promise<void> {
  await httpClient.delete(`/folders/${folderId}`);
}
