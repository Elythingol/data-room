import { httpClient } from './http-client';
import type {
  MakePrivateImpact,
  SharedByMeGroup,
  SharedWithMeEntry,
  ShareState,
} from '../types/api';

export interface ShareScope {
  dataRoomId: string;
  scopeNodeId?: string;
}

export async function fetchShareState(scope: ShareScope): Promise<ShareState> {
  const { data } = await httpClient.get<ShareState>('/sharing/state', { params: scope });
  return data;
}

export async function createPublicLink(
  scope: ShareScope,
): Promise<{ grantId: string; url: string }> {
  const { data } = await httpClient.post('/sharing/public-links', scope);
  return data;
}

export async function revokePublicLink(grantId: string): Promise<void> {
  await httpClient.delete(`/sharing/public-links/${grantId}`);
}

export async function createUserShares(
  scope: ShareScope,
  recipientEmails: string[],
): Promise<ShareState> {
  const { data } = await httpClient.post<ShareState>('/sharing/user-shares', {
    ...scope,
    recipientEmails,
  });
  return data;
}

export async function revokeUserShare(grantId: string): Promise<void> {
  await httpClient.delete(`/sharing/user-shares/${grantId}`);
}

export async function fetchMakePrivateImpact(scope: ShareScope): Promise<MakePrivateImpact> {
  const { data } = await httpClient.get<MakePrivateImpact>('/sharing/make-private/impact', {
    params: scope,
  });
  return data;
}

export async function makePrivate(scope: ShareScope): Promise<void> {
  await httpClient.post('/sharing/make-private', scope);
}

export async function fetchSharedByMe(): Promise<SharedByMeGroup[]> {
  const { data } = await httpClient.get<SharedByMeGroup[]>('/sharing/mine');
  return data;
}

export async function fetchSharedWithMe(): Promise<SharedWithMeEntry[]> {
  const { data } = await httpClient.get<SharedWithMeEntry[]>('/sharing/shared-with-me');
  return data;
}
