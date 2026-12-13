import { auth } from './firebaseAuth';

import { apiFetch, readApiJson } from './apiEndpoint';
export { apiBase } from './apiEndpoint';
const REQUEST_TIMEOUT_MS = 30_000;

export async function callServer<T = Record<string, unknown>>(path: string, body: unknown, expectedUid?:string): Promise<T> {
  const user = auth.currentUser;
  if (!user) throw new Error('Требуется авторизация');
  if(expectedUid&&user.uid!==expectedUid)throw new Error('Аккаунт изменился');
  const token = await user.getIdToken();
  if(expectedUid&&auth.currentUser?.uid!==expectedUid)throw new Error('Аккаунт изменился');
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await apiFetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
      signal: controller.signal
    });
    const payload = await readApiJson(response);
    if(expectedUid&&auth.currentUser?.uid!==expectedUid)throw new Error('Аккаунт изменился');
    if (!response.ok) {
      const error = new Error(String(payload.error || `HTTP ${response.status}`));
      (error as Error & { status?: number; code?: string }).status = response.status;
      (error as Error & { status?: number; code?: string }).code = typeof payload.code === 'string' ? payload.code : undefined;
      throw error;
    }
    return payload as T;
  } catch (error) {
    if (controller.signal.aborted) throw new Error('Сервер не ответил вовремя. Обновите данные перед повторным действием.');
    throw error;
  } finally {
    window.clearTimeout(timer);
  }
}
