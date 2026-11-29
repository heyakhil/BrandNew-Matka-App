import {
  loginPlayer,
  saveProfile,
  setSessionAuthHandlers,
  startPlayerRegistration,
} from '../src/services/api';
import { resolveApiUrl } from '../src/services/apiConfig';
import {
  getAuthToken,
  getRefreshToken,
  removeAuthToken,
  setAuthToken,
  setRefreshToken,
} from '../src/services/storage';

const originalFetch = globalThis.fetch;

afterEach(async () => {
  globalThis.fetch = originalFetch;
  setSessionAuthHandlers(null);
  await removeAuthToken();
});

test('uses the Metro host for development instead of the device localhost', () => {
  expect(resolveApiUrl('', true, 'http://192.168.1.20:8081/index.bundle', 'android'))
    .toBe('http://192.168.1.20:4000/api');
});

test('requires an HTTPS API URL for release builds', () => {
  expect(resolveApiUrl('https://api.royalclub.example/api/', false))
    .toBe('https://api.royalclub.example/api');
  expect(() => resolveApiUrl('', false)).toThrow(
    'Royal Club server URL is not configured for this app build.',
  );
});

test('explains an unreachable API', async () => {
  globalThis.fetch = jest.fn().mockRejectedValue(new TypeError('Network request failed')) as typeof fetch;
  await expect(loginPlayer('9876543210', 'password-123')).rejects.toThrow(
    'Cannot reach the Royal Club server. Check your connection and try again.',
  );
});

test('shows a server error when the API is reachable', async () => {
  globalThis.fetch = jest.fn().mockResolvedValue({
    status: 503,
    ok: false,
    json: async () => ({ error: 'SMS verification is not configured.' }),
  }) as typeof fetch;
  await expect(startPlayerRegistration({
    name: 'Test Player', phone: '9876543210', dob: '1995-04-12',
    password: 'password-123', confirmPassword: 'password-123',
  })).rejects.toThrow('SMS verification is not configured.');
});

test('automatically refreshes expired access token on 401 and retries once concurrently', async () => {
  await setAuthToken('expired-access-token');
  await setRefreshToken('valid-refresh-token');

  const onTokenRefreshed = jest.fn();
  const onSessionExpired = jest.fn();
  setSessionAuthHandlers({ onTokenRefreshed, onSessionExpired });

  let refreshCount = 0;
  globalThis.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const authHeader = (init?.headers as Record<string, string> | undefined)?.Authorization;
    if (url.endsWith('/auth/refresh')) {
      refreshCount += 1;
      return {
        status: 200,
        ok: true,
        json: async () => ({
          token: 'fresh-access-token',
          refreshToken: 'fresh-refresh-token',
        }),
      } as Response;
    }
    if (url.endsWith('/me')) {
      if (authHeader === 'Bearer expired-access-token') {
        return {
          status: 401,
          ok: false,
          json: async () => ({ error: 'Invalid or expired session.' }),
        } as Response;
      }
      return {
        status: 200,
        ok: true,
        json: async () => ({ name: 'Akhil', phone: '9876543210', email: '' }),
      } as Response;
    }
    throw new Error(`Unexpected URL: ${url}`);
  }) as typeof fetch;

  const [res1, res2] = await Promise.all([
    saveProfile('expired-access-token', { name: 'Akhil', phone: '9876543210', email: '' }),
    saveProfile('expired-access-token', { name: 'Akhil', phone: '9876543210', email: '' }),
  ]);

  expect(res1.name).toBe('Akhil');
  expect(res2.name).toBe('Akhil');
  expect(refreshCount).toBe(1);
  expect(await getAuthToken()).toBe('fresh-access-token');
  expect(await getRefreshToken()).toBe('fresh-refresh-token');
  expect(onTokenRefreshed).toHaveBeenCalledWith('fresh-access-token');
  expect(onSessionExpired).not.toHaveBeenCalled();
});

test('clears session and triggers onSessionExpired when refresh token is rejected', async () => {
  await setAuthToken('expired-access-token');
  await setRefreshToken('revoked-refresh-token');

  const onSessionExpired = jest.fn();
  setSessionAuthHandlers({ onSessionExpired });

  globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/auth/refresh')) {
      return {
        status: 401,
        ok: false,
        json: async () => ({ error: 'Invalid or expired refresh token.' }),
      } as Response;
    }
    return {
      status: 401,
      ok: false,
      json: async () => ({ error: 'Invalid or expired session.' }),
    } as Response;
  }) as typeof fetch;

  await expect(
    saveProfile('expired-access-token', { name: 'Akhil', phone: '9876543210', email: '' }),
  ).rejects.toThrow('Invalid or expired refresh token.');

  expect(onSessionExpired).toHaveBeenCalledTimes(1);
  expect(await getAuthToken()).toBeNull();
  expect(await getRefreshToken()).toBeNull();
});
