import { httpClient } from './http-client';

export async function requestPasswordRecovery(email: string): Promise<void> {
  await httpClient.post('/auth/password-recovery-requests', { email });
}

export async function completePasswordRecovery(requestId: string): Promise<void> {
  await httpClient.post(`/auth/password-recovery-requests/${requestId}/complete`);
}
