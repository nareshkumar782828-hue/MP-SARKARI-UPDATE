import { auth } from '../firebase';

let memorySessionToken: string | null = null;

export function setMemorySessionToken(token: string | null): void {
  memorySessionToken = token && token.trim() ? token.trim() : null;
}

export function getMemorySessionToken(): string | null {
  return memorySessionToken;
}

export async function getAdminRequestHeaders(
  includeContentType = true
): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (includeContentType) {
    headers['Content-Type'] = 'application/json';
  }

  if (memorySessionToken) {
    headers['X-Admin-Session'] = memorySessionToken;
  }

  const fbUser = auth.currentUser;
  if (fbUser) {
    try {
      const idToken = await fbUser.getIdToken();
      headers.Authorization = `Bearer ${idToken}`;
      return headers;
    } catch {
      // Fall through to in-memory session token
    }
  }

  if (memorySessionToken) {
    headers.Authorization = `Bearer ${memorySessionToken}`;
  }

  return headers;
}
