import { httpClient } from './http-client';
import type {
  DataRoomRootDetail,
  DataRoomSummary,
  NodeSummary,
  PaginatedResult,
} from '../types/api';

export async function fetchDataRooms(): Promise<DataRoomSummary[]> {
  const { data } = await httpClient.get<DataRoomSummary[]>('/data-rooms');
  return data;
}

export async function fetchDataRoomRoot(dataRoomId: string): Promise<DataRoomRootDetail> {
  const { data } = await httpClient.get<DataRoomRootDetail>(`/data-rooms/${dataRoomId}/root`);
  return data;
}

export async function fetchDataRoomRootChildren(
  dataRoomId: string,
  cursor?: string,
): Promise<PaginatedResult<NodeSummary>> {
  const { data } = await httpClient.get<PaginatedResult<NodeSummary>>(
    `/data-rooms/${dataRoomId}/root/children`,
    {
      params: cursor ? { cursor } : undefined,
    },
  );
  return data;
}
