import axios from 'axios';
import type {
  FileViewDetail,
  FolderDetail,
  PaginatedResult,
  NodeSummary,
  PublicResolveResult,
} from '../types/api';

const publicClient = axios.create({ baseURL: import.meta.env.VITE_API_BASE_URL as string });

export async function resolvePublicToken(token: string): Promise<PublicResolveResult> {
  const { data } = await publicClient.get<PublicResolveResult>(`/public/${token}`);
  return data;
}

export async function fetchPublicRoot(
  token: string,
  cursor?: string,
): Promise<PaginatedResult<NodeSummary> & { dataRoomName: string }> {
  const { data } = await publicClient.get(`/public/${token}/root`, {
    params: cursor ? { cursor } : undefined,
  });
  return data;
}

export async function fetchPublicFolder(token: string, nodeId: string): Promise<FolderDetail> {
  const { data } = await publicClient.get<FolderDetail>(`/public/${token}/folders/${nodeId}`);
  return data;
}

export async function fetchPublicFolderChildren(
  token: string,
  nodeId: string,
  cursor?: string,
): Promise<PaginatedResult<NodeSummary>> {
  const { data } = await publicClient.get(`/public/${token}/folders/${nodeId}/children`, {
    params: cursor ? { cursor } : undefined,
  });
  return data;
}

export async function fetchPublicFile(token: string, nodeId: string): Promise<FileViewDetail> {
  const { data } = await publicClient.get<FileViewDetail>(`/public/${token}/files/${nodeId}`);
  return data;
}
