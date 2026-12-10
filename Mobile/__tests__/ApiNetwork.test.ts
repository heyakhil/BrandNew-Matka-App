import {
  fetchMyBetsPage,
  loadAccount,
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

test('loads published banners with account data and tolerates a banner service outage', async () => {
  const banners = [{
    _id: 'banner-1', title: 'Offer', imageData: 'data:image/png;base64,AAAA',
    active: true, sortOrder: 0, linkUrl: '',
  }];
  let failBanners = false;
  globalThis.fetch = jest.fn((input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/banners') && failBanners) {
      return Promise.reject(new TypeError('Network request failed'));
    }
    const payload: unknown = url.endsWith('/banners') ? banners
      : url.endsWith('/me') ? { name: 'Player', phone: '9876543210', balancePaise: 50000 }
      : url.endsWith('/settings') ? {} : [];
    return Promise.resolve({
      status: 200, ok: true, json: () => Promise.resolve(payload),
    } as Response);
  }) as typeof fetch;
  try {
    const account = await loadAccount('token');
    expect(account.banners).toEqual(banners);
    expect(account.balanceRupees).toBe(500);
    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/banners$/),
      expect.objectContaining({ method: 'GET', headers: { 'Content-Type': 'application/json' } }),
    );

    failBanners = true;
    const refreshed = await loadAccount('token');
    expect(refreshed.banners).toBeUndefined();
    expect(refreshed.balanceRupees).toBe(500);
  } catch (error) {
    throw error;
  }
});

test('shows a server error when the API is reachable', async () => {
  globalThis.fetch = jest.fn().mockResolvedValue({
    status: 503,
    ok: false,
    json: async () => ({ error: 'SMS verification is not configured.' }),
  }) as typeof fetch;
  await expect(startPlayerRegistration({
    name: 'Test Player', phone: '9876543210',
    password: 'password-123', confirmPassword: 'password-123',
  })).rejects.toThrow('SMS verification is not configured.');
});

test('maps held withdrawal wallet entries with live withdrawal status without duplicating rows', async () => {
  const createdAt = '2026-11-30T07:00:00.000Z';
  globalThis.fetch = jest.fn((input: RequestInfo | URL) => {
    const url = String(input);
    const payload: unknown = url.endsWith('/me/passbook')
      ? [
          {
            _id: 'entry-1',
            amountPaise: -50000,
            balanceAfterPaise: 50000,
            kind: 'adjustment',
            referenceId: 'WD-wd123',
            particulars: 'Withdrawal ( 2026-11-30 12:30:00 : UPI Pending ) : WD123',
            createdAt,
          },
        ]
      : url.endsWith('/me/withdrawals')
      ? [
          {
            _id: 'wd123',
            amountPaise: 50000,
            method: 'upi',
            status: 'pending',
            createdAt,
          },
        ]
      : url.endsWith('/me')
      ? { name: 'Player', phone: '9876543210', balancePaise: 50000 }
      : url.endsWith('/settings')
      ? {}
      : [];
    return Promise.resolve({
      status: 200,
      ok: true,
      json: () => Promise.resolve(payload),
    } as Response);
  }) as typeof fetch;

  const account = await loadAccount('token');
  expect(account.balanceRupees).toBe(500);
  const withdrawTxs = account.transactions.filter(t => t.type === 'withdraw');
  expect(withdrawTxs).toHaveLength(1);
  expect(withdrawTxs[0]).toMatchObject({
    status: 'Pending',
    amountRupees: 500,
    transactionId: 'wd123',
    mode: 'Upi',
    beforeBalance: 1000,
    afterBalance: 500,
  });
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

test('preserves bet marketName for inactive markets and maps admin deposit/withdrawal limits', async () => {
  globalThis.fetch = jest.fn((input: RequestInfo | URL) => {
    const url = String(input);
    const payload: unknown = url.includes('/me/bets')
      ? [
          {
            _id: 'bet-1',
            marketId: 'archived-market-id',
            marketName: 'MAIN BAZAR',
            date: '2026-11-28',
            request: { game: 'tp', side: 'close', panna: '999', stakePaise: 1000 },
            createdAt: '2026-11-28T18:23:00.000Z',
            slips: [
              {
                slip: { type: 'panna', side: 'close', panna: '999' },
                status: 'refunded',
                stakePaise: 1000,
                winningPaise: 0,
                lockedRate: { numerator: 700, denominator: 1 },
              },
            ],
          },
        ]
      : url.endsWith('/me')
      ? { name: 'Player', phone: '9876543210', balancePaise: 50000 }
      : url.endsWith('/settings')
      ? {
          minDepositPaise: 30000,
          minWithdrawalPaise: 25000,
          maxWithdrawalPaise: 1000000,
        }
      : [];
    return Promise.resolve({
      status: 200,
      ok: true,
      json: () => Promise.resolve(payload),
    } as Response);
  }) as typeof fetch;

  const account = await loadAccount('token');
  expect(account.bids).toHaveLength(1);
  expect(account.bids[0].marketName).toBe('MAIN BAZAR');
  expect(account.limits).toEqual({
    minDepositRupees: 300,
    minWithdrawRupees: 250,
    maxWithdrawRupees: 10000,
  });
});

test('fetches paginated /me/bets pages smoothly', async () => {
  globalThis.fetch = jest.fn((input: RequestInfo | URL) => {
    const url = String(input);
    expect(url).toContain('/me/bets?page=2&limit=50');
    return Promise.resolve({
      status: 200,
      ok: true,
      json: () =>
        Promise.resolve({
          items: [
            {
              _id: 'bet-page-2',
              marketId: 'kalyan',
              marketName: 'KALYAN',
              date: '2026-11-28',
              request: { game: 'sd', side: 'open', digit: '5', stakePaise: 2000 },
              createdAt: '2026-11-28T10:00:00.000Z',
              slips: [
                {
                  slip: { type: 'digit', side: 'open', digit: '5' },
                  status: 'pending',
                  stakePaise: 2000,
                  winningPaise: 0,
                  lockedRate: { numerator: 95, denominator: 10 },
                },
              ],
            },
          ],
          total: 51,
          page: 2,
          limit: 50,
          totalPages: 2,
          hasMore: false,
        }),
    } as Response);
  }) as typeof fetch;

  const page2 = await fetchMyBetsPage('token', 2, 50);
  expect(page2.page).toBe(2);
  expect(page2.total).toBe(51);
  expect(page2.hasMore).toBe(false);
  expect(page2.bids).toHaveLength(1);
  expect(page2.bids[0].marketName).toBe('KALYAN');
});
