import { httpClient } from './http-client';
import type { SearchResponse } from '../types/api';

export async function search(q: string, signal?: AbortSignal): Promise<SearchResponse> {
  const { data } = await httpClient.get<SearchResponse>('/search', { params: { q }, signal });
  return data;
}
