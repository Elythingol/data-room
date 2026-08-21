import { httpClient } from './http-client';
import type { FileViewDetail, UploadSessionResult } from '../types/api';

export async function createUploadSession(input: {
  dataRoomId: string;
  parentNodeId?: string;
  fileName: string;
  declaredSize: number;
  declaredType: string;
}): Promise<UploadSessionResult> {
  const { data } = await httpClient.post<UploadSessionResult>('/files/upload-sessions', input);
  return data;
}

export async function completeUpload(
  uploadSessionId: string,
): Promise<{ fileNodeId: string; status: string }> {
  const { data } = await httpClient.post(`/files/upload-sessions/${uploadSessionId}/complete`);
  return data;
}

export async function cancelUpload(uploadSessionId: string): Promise<void> {
  await httpClient.post(`/files/upload-sessions/${uploadSessionId}/cancel`);
}

export async function fetchFileView(fileId: string): Promise<FileViewDetail> {
  const { data } = await httpClient.get<FileViewDetail>(`/files/${fileId}`);
  return data;
}

export async function renameFile(fileId: string, name: string): Promise<void> {
  await httpClient.patch(`/files/${fileId}`, { name });
}

export async function moveFile(fileId: string, destinationParentNodeId?: string): Promise<void> {
  await httpClient.patch(`/files/${fileId}/move`, { destinationParentNodeId });
}

export async function deleteFile(fileId: string): Promise<void> {
  await httpClient.delete(`/files/${fileId}`);
}
