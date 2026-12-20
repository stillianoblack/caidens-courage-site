import { browserRuntimeHeaders } from './supabaseRuntimeContext';

export async function postAdminFunction<T>(
  path: string,
  body: Record<string, unknown>,
): Promise<{ ok: boolean; status: number; payload: T | null }> {
  try {
    const response = await fetch(path, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...browserRuntimeHeaders(),
      },
      body: JSON.stringify(body),
    });
    const payload = (await response.json().catch(() => null)) as T | null;
    return { ok: response.ok, status: response.status, payload };
  } catch {
    return { ok: false, status: 0, payload: null };
  }
}
