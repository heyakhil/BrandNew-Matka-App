import type { BetRequest, Slip } from '../../../packages/matka-rules/src/index';
import { type FundLimits, resolveFundLimits } from '../constants/funds';
import { MARKET_GAME_OPTIONS } from '../data/mockData';
import type { PromoBanner } from '../types/banner';
import type {
  BankDetails,
  BidRecord,
  GameTypeId,
  MarketItem,
  UserProfile,
  WalletTransaction,
} from '../types/matka';
import { sortMarketsByOpenTime } from '../utils/matkaHelpers';
import { resolveApiUrl } from './apiConfig';
import {
  getRefreshToken,
  removeAuthToken,
  setAuthToken,
  setRefreshToken,
} from './storage';

interface Session {
  token: string;
  refreshToken?: string;
  user: { name: string; phone: string; balancePaise: number };
}

interface PlayerRegistration {
  name: string;
  phone: string;
  password: string;
  confirmPassword: string;
}
interface MarketResponse {
  id: string;
  name: string;
  openTime: string;
  closeTime: string;
  date?: string;
  timezone?: string;
  saturdayOpen?: boolean;
  sundayOpen?: boolean;
  openBidLastTime: string;
  closeBidLastTime: string;
  line: string;
  phase: 'preOpen' | 'afterOpenCutoff' | 'closed' | 'cancelled';
  jodiChartUrl?: string;
  pannaChartUrl?: string;
  recentChart: Array<{ date: string; result: string }>;
  rateCard: NonNullable<MarketItem['rateCard']>;
  limits: NonNullable<MarketItem['limits']>;
}
interface BetResponse {
  _id: string;
  marketId: string;
  marketName?: string;
  date: string;
  request: BetRequest;
  createdAt: string;
  slips: Array<{
    slip: Slip;
    status: 'pending' | 'won' | 'lost' | 'refunded';
    stakePaise: number;
    winningPaise: number;
    lockedRate: { numerator: number; denominator: number };
  }>;
}
interface EntryResponse {
  _id: string;
  amountPaise: number;
  balanceAfterPaise: number;
  kind: 'bet' | 'win' | 'reversal' | 'refund' | 'adjustment';
  referenceId?: string;
  particulars?: string;
  createdAt: string;
}

const inferTransactionMode = (
  particulars: string | undefined,
  kind: 'deposit' | 'withdraw' | 'bet' | 'win',
): string => {
  const text = (particulars ?? '').toLowerCase();
  if (text.includes('upi')) return 'Upi';
  if (text.includes('bank')) return 'Bank';
  if (text.includes('pay0') || text.includes('gateway')) return 'Online';
  if (text.includes('admin')) return 'Admin';
  if (text.includes('bonus')) return 'Bonus';
  return kind === 'withdraw' ? 'Upi' : 'Wallet';
};

const formatPassbookDateTime = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

const formatFallbackParticulars = (entry: EntryResponse): string => {
  const ts = formatPassbookDateTime(entry.createdAt);
  switch (entry.kind) {
    case 'bet':
      return `Game ( ${ts} : Bet Placed )`;
    case 'win':
      return `Win ( ${ts} : Market Win Credited )`;
    case 'refund':
      return `Refund ( ${ts} : Market Refund Credited )`;
    case 'reversal':
      return `Reversal ( ${ts} : Result Reversed )`;
    case 'adjustment':
      return entry.amountPaise >= 0
        ? `Deposit ( ${ts} : Wallet Credited )`
        : `Withdrawal ( ${ts} : Wallet Debited )`;
  }
};
interface WithdrawalRequestResponse {
  _id: string;
  amountPaise: number;
  method: 'bank' | 'upi';
  status: 'pending' | 'approved' | 'rejected';
  adminNote?: string;
  createdAt: string;
}

const requestError = (error: unknown): Error => {
  if (error instanceof TypeError && /network request failed|failed to fetch/i.test(error.message))
    return new Error('Cannot reach the Royal Club server. Check your connection and try again.');
  return error instanceof Error ? error : new Error('Request failed. Please try again.');
};

export interface SessionAuthHandlers {
  onTokenRefreshed?: (token: string) => void;
  onSessionExpired?: () => void;
}

let sessionHandlers: SessionAuthHandlers | null = null;
let refreshInFlight: Promise<string> | null = null;

export function setSessionAuthHandlers(
  handlers: SessionAuthHandlers | null,
): void {
  sessionHandlers = handlers;
}

class AuthExpiredError extends Error {}

function decodeJwtExpSeconds(token: string): number | null {
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const normalized = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(
      normalized.length + ((4 - (normalized.length % 4)) % 4),
      '=',
    );
    const atobFn = (globalThis as { atob?: (s: string) => string }).atob;
    if (typeof atobFn !== 'function') return null;
    const parsed = JSON.parse(atobFn(padded)) as { exp?: unknown };
    return typeof parsed.exp === 'number' ? parsed.exp : null;
  } catch {
    return null;
  }
}

function isJwtExpiringSoon(token: string, bufferSeconds = 60): boolean {
  const expSeconds = decodeJwtExpSeconds(token);
  if (expSeconds === null) return false;
  return expSeconds * 1000 <= Date.now() + bufferSeconds * 1000;
}

export async function refreshAccessToken(): Promise<string> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async (): Promise<string> => {
    const storedRefreshToken = await getRefreshToken();
    if (!storedRefreshToken) {
      await removeAuthToken();
      sessionHandlers?.onSessionExpired?.();
      throw new AuthExpiredError('Session expired. Please log in again.');
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20_000);
    try {
      const response = await fetch(`${resolveApiUrl()}/auth/refresh`, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: storedRefreshToken }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        token?: string;
        refreshToken?: string;
        error?: string;
      };
      if (response.status === 401 || response.status === 403) {
        await removeAuthToken();
        sessionHandlers?.onSessionExpired?.();
        throw new AuthExpiredError(
          payload.error ?? 'Session expired. Please log in again.',
        );
      }
      if (!response.ok || !payload.token) {
        throw new Error(payload.error ?? 'Unable to refresh session.');
      }
      await setAuthToken(payload.token);
      if (payload.refreshToken) {
        await setRefreshToken(payload.refreshToken);
      }
      sessionHandlers?.onTokenRefreshed?.(payload.token);
      return payload.token;
    } catch (error) {
      if (error instanceof AuthExpiredError) throw error;
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error('The session refresh request timed out. Please try again.');
      }
      throw requestError(error);
    } finally {
      clearTimeout(timeout);
    }
  })();

  try {
    return await refreshInFlight;
  } finally {
    refreshInFlight = null;
  }
}

async function request<T>(
  path: string,
  token?: string,
  body?: object,
  method = 'POST',
  allowRetry = true,
): Promise<T> {
  let activeToken = token;
  if (activeToken && allowRetry && isJwtExpiringSoon(activeToken)) {
    const hasRefresh = await getRefreshToken();
    if (hasRefresh) {
      activeToken = await refreshAccessToken();
    }
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetch(`${resolveApiUrl()}${path}`, {
      method: body ? method : 'GET',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(activeToken ? { Authorization: `Bearer ${activeToken}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (response.status === 401 && activeToken && allowRetry) {
      clearTimeout(timeout);
      const nextToken = await refreshAccessToken();
      return await request<T>(path, nextToken, body, method, false);
    }
    if (response.status === 204) return undefined as T;
    const data: T | { error: string } = await response.json();
    if (!response.ok)
      throw new Error(
        'error' in (data as object)
          ? (data as { error: string }).error
          : 'Request failed.',
      );
    return data as T;
  } catch (error) {
    if (error instanceof AuthExpiredError) {
      throw error;
    }
    if (error instanceof Error && error.name === 'AbortError')
      throw new Error('The payment request timed out. Please try again.');
    throw requestError(error);
  } finally {
    clearTimeout(timeout);
  }
}

export const loginPlayer = async (
  phone: string,
  password: string,
): Promise<Session> => {
  try {
    const session = await request<Session>('/auth/login', undefined, {
      phone,
      password,
    });
    await setAuthToken(session.token);
    if (session.refreshToken) {
      await setRefreshToken(session.refreshToken);
    }
    return session;
  } catch (error) {
    throw error;
  }
};

export const startPlayerRegistration = (
  details: PlayerRegistration,
): Promise<{ challengeId: string }> =>
  request<{ challengeId: string }>('/auth/register/start', undefined, details);

export const verifyPlayerRegistration = async (
  challengeId: string,
  otp: string,
): Promise<Session> => {
  try {
    const session = await request<Session>('/auth/register/verify', undefined, {
      challengeId,
      otp,
    });
    await setAuthToken(session.token);
    if (session.refreshToken) {
      await setRefreshToken(session.refreshToken);
    }
    return session;
  } catch (error) {
    throw error;
  }
};

export const startPlayerPasswordReset = (
  phone: string,
): Promise<{ challengeId: string }> =>
  request<{ challengeId: string }>('/auth/password-reset/start', undefined, { phone });

export const verifyPlayerPasswordReset = (
  challengeId: string,
  otp: string,
): Promise<{ resetToken: string }> =>
  request<{ resetToken: string }>('/auth/password-reset/verify', undefined, { challengeId, otp });

export const resetPlayerPassword = (
  challengeId: string,
  resetToken: string,
  password: string,
  confirmPassword: string,
): Promise<void> =>
  request<void>('/auth/password-reset/finish', undefined, {
    challengeId, resetToken, password, confirmPassword,
  });

const codeByGame: Record<BetRequest['game'], GameTypeId> = {
  single: 'SD',
  singleBulk: 'SDB',
  jodi: 'JD',
  jodiBulk: 'JDB',
  sp: 'SP',
  spBulk: 'SPB',
  dp: 'DP',
  dpBulk: 'DPB',
  tp: 'TP',
  tpBulk: 'TP',
  spMotor: 'SPM',
  dpMotor: 'DPM',
  sdDpTp: 'SDT',
  redJodi: 'RB',
  jodiFamily: 'GJ',
  pannaFamily: 'CP',
  cyclePatti: 'TDP',
  halfSangam: 'HS',
  fullSangam: 'FS',
};

function slipNumber(slip: Slip): string {
  switch (slip.type) {
    case 'single':
      return String(slip.ank);
    case 'jodi':
      return slip.jodi;
    case 'panna':
      return slip.panna;
    case 'halfSangam':
      return `${slip.panna}-${slip.ank}`;
    case 'fullSangam':
      return `${slip.openPanna}-${slip.closePanna}`;
  }
}

export interface AppSettingsResponse {
  whatsappNumber?: string;
  telegramLink?: string;
  withdrawTerms?: string;
  noticeTickerText?: string;
  noticeBoardHtml?: string;
  minDepositPaise?: number;
  minWithdrawalPaise?: number;
  maxWithdrawalPaise?: number;
  withdrawEnabled?: boolean;
  upiWithdrawEnabled?: boolean;
  whatsappEnabled?: boolean;
  telegramEnabled?: boolean;
  maintenanceMode?: boolean;
}

export async function fetchAppSettings(): Promise<AppSettingsResponse> {
  try {
    return await request<AppSettingsResponse>('/settings');
  } catch (error) {
    throw requestError(error);
  }
}

export async function fetchBanners(): Promise<PromoBanner[]> {
  try {
    return await request<PromoBanner[]>('/banners');
  } catch (error) {
    throw requestError(error);
  }
}

export interface PaginatedBetsResponse {
  items: BetResponse[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasMore: boolean;
}

const DEFAULT_BETS_PAGE_SIZE = 50;

function mapBetRows(
  betRows: BetResponse[],
  nameById: Map<string, string>,
): BidRecord[] {
  return betRows.flatMap(bet =>
    bet.slips.map((priced, index) => ({
      id: `${bet._id}-${index}`,
      marketId: bet.marketId,
      marketName: bet.marketName?.trim() || nameById.get(bet.marketId) || 'Market',
      gameCode: codeByGame[bet.request.game],
      gameName:
        MARKET_GAME_OPTIONS.find(
          game => game.id === codeByGame[bet.request.game],
        )?.title ?? bet.request.game,
      side: 'side' in priced.slip ? priced.slip.side : 'full',
      number: slipNumber(priced.slip),
      stakeRupees: priced.stakePaise / 100,
      potentialWinRupees:
        priced.winningPaise > 0
          ? priced.winningPaise / 100
          : (priced.stakePaise * priced.lockedRate.numerator) /
            priced.lockedRate.denominator /
            100,
      dateLabel: bet.date,
      timeLabel: new Date(bet.createdAt).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      status:
        priced.status === 'won'
          ? 'Won'
          : priced.status === 'lost'
          ? 'Lost'
          : priced.status === 'refunded'
          ? 'Refunded'
          : 'Pending',
    })),
  );
}

export async function fetchMyBetsPage(
  token: string,
  page = 1,
  limit = DEFAULT_BETS_PAGE_SIZE,
  nameById: Map<string, string> = new Map(),
): Promise<{
  bids: BidRecord[];
  page: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}> {
  try {
    const payload = await request<PaginatedBetsResponse | BetResponse[]>(
      `/me/bets?page=${page}&limit=${limit}`,
      token,
    );
    if (Array.isArray(payload)) {
      const bids = mapBetRows(payload, nameById);
      return {
        bids,
        page,
        total: payload.length,
        totalPages: 1,
        hasMore: false,
      };
    }
    const rows = Array.isArray(payload.items) ? payload.items : [];
    return {
      bids: mapBetRows(rows, nameById),
      page: payload.page ?? page,
      total: payload.total ?? rows.length,
      totalPages: payload.totalPages ?? 1,
      hasMore: Boolean(payload.hasMore),
    };
  } catch (error) {
    throw requestError(error);
  }
}

export async function loadAccount(
  token: string,
): Promise<{
  markets: MarketItem[];
  banners?: PromoBanner[];
  bids: BidRecord[];
  bidsPage?: number;
  bidsHasMore?: boolean;
  transactions: WalletTransaction[];
  balanceRupees: number;
  profile: UserProfile;
  bankDetails: BankDetails;
  referralCode: string;
  support: {
    whatsappNumber: string;
    telegramLink: string;
  };
  appCopy?: {
    withdrawTerms?: string;
    noticeTickerText?: string;
    noticeBoardHtml?: string;
  };
  features?: {
    withdrawEnabled: boolean;
    upiWithdrawEnabled: boolean;
    whatsappEnabled: boolean;
    telegramEnabled: boolean;
    maintenanceMode: boolean;
  };
  limits?: FundLimits;
}> {
  try {
    const [marketRows, betPayload, entries, withdrawalRows, user, settings, banners] = await Promise.all([
      request<MarketResponse[]>('/markets'),
      request<PaginatedBetsResponse | BetResponse[]>(
        `/me/bets?page=1&limit=${DEFAULT_BETS_PAGE_SIZE}`,
        token,
      ),
      request<EntryResponse[]>('/me/passbook', token),
      request<WithdrawalRequestResponse[]>('/me/withdrawals', token).catch(() => []),
      request<{
        email: string;
        name: string;
        phone: string;
        referralCode: string;
        balancePaise: number;
        bankDetails?: Partial<BankDetails> | null;
      }>('/me', token),
      request<AppSettingsResponse | null>('/settings').catch(() => null),
      request<PromoBanner[]>('/banners').catch(() => undefined),
    ]);
    const markets: MarketItem[] = sortMarketsByOpenTime(
      marketRows.map(market => ({
        id: market.id,
        name: market.name,
        resultLine: market.line,
        openTime: market.openTime,
        closeTime: market.closeTime,
        date: market.date,
        timezone: market.timezone,
        saturdayOpen: market.saturdayOpen,
        sundayOpen: market.sundayOpen,
        openBidLastTime: market.openBidLastTime,
        closeBidLastTime: market.closeBidLastTime,
        status:
          market.phase === 'preOpen'
            ? 'open_running'
            : market.phase === 'afterOpenCutoff'
            ? 'close_running'
            : 'closed',
        category: 'main',
        jodiChartUrl: market.jodiChartUrl,
        pannaChartUrl: market.pannaChartUrl,
        recentChart: market.recentChart,
        rateCard: market.rateCard,
        limits: market.limits,
      })),
    );
    const nameById = new Map(markets.map(market => [market.id, market.name]));
    const betRows = Array.isArray(betPayload)
      ? betPayload
      : Array.isArray(betPayload.items)
      ? betPayload.items
      : [];
    const bidsPage = Array.isArray(betPayload) ? 1 : betPayload.page ?? 1;
    const bidsHasMore = Array.isArray(betPayload)
      ? false
      : Boolean(betPayload.hasMore);
    const bids: BidRecord[] = mapBetRows(betRows, nameById);
    const withdrawalById = new Map(
      withdrawalRows.map(item => [item._id, item]),
    );
    const wdEntryIds = new Set<string>();
    const entryTransactions: Array<WalletTransaction & { sortTime: number }> = entries.map(entry => {
      const txType: WalletTransaction['type'] =
        entry.kind === 'bet'
          ? 'bet'
          : entry.kind === 'win' || entry.kind === 'refund'
          ? 'win'
          : entry.amountPaise < 0
          ? 'withdraw'
          : 'deposit';
      const wdId =
        entry.referenceId?.startsWith('WD-') && !entry.referenceId.startsWith('WD-REFUND-')
          ? entry.referenceId.slice(3)
          : undefined;
      if (wdId) wdEntryIds.add(wdId);
      const matchedWithdrawal = wdId ? withdrawalById.get(wdId) : undefined;
      const status: WalletTransaction['status'] =
        matchedWithdrawal?.status === 'pending'
          ? 'Pending'
          : matchedWithdrawal?.status === 'rejected'
          ? 'Rejected'
          : 'Completed';
      return {
        id: entry._id,
        type: txType,
        title: entry.particulars?.trim() || formatFallbackParticulars(entry),
        amountRupees: Math.abs(entry.amountPaise) / 100,
        beforeBalance: (entry.balanceAfterPaise - entry.amountPaise) / 100,
        afterBalance: entry.balanceAfterPaise / 100,
        status,
        timestamp: new Date(entry.createdAt).toLocaleString('en-IN'),
        transactionId: matchedWithdrawal?._id || entry.referenceId?.trim() || entry._id,
        mode: matchedWithdrawal
          ? matchedWithdrawal.method === 'upi'
            ? 'Upi'
            : 'Bank'
          : inferTransactionMode(entry.particulars, txType),
        sortTime: new Date(entry.createdAt).getTime(),
      };
    });
    const pendingOrRejectedWithdrawals: Array<WalletTransaction & { sortTime: number }> =
      withdrawalRows
        .filter(item => item.status !== 'approved' && !wdEntryIds.has(item._id))
        .map(item => ({
          id: `wd-${item._id}`,
          type: 'withdraw',
          title:
            item.status === 'rejected'
              ? `Withdrawal ( ${formatPassbookDateTime(item.createdAt)} : ${item.method.toUpperCase()} Rejected${item.adminNote ? ` : ${item.adminNote}` : ''} )`
              : `Withdrawal Request ( ${formatPassbookDateTime(item.createdAt)} : ${item.method.toUpperCase()} Pending )`,
          amountRupees: item.amountPaise / 100,
          status: item.status === 'pending' ? 'Pending' : 'Rejected',
          timestamp: new Date(item.createdAt).toLocaleString('en-IN'),
          transactionId: item._id,
          mode: item.method === 'upi' ? 'Upi' : 'Bank',
          sortTime: new Date(item.createdAt).getTime(),
        }));
    const transactions: WalletTransaction[] = [
      ...pendingOrRejectedWithdrawals,
      ...entryTransactions,
    ]
      .sort((a, b) => b.sortTime - a.sortTime)
      .map(({ sortTime: _sortTime, ...tx }) => tx);
    return {
      markets,
      banners,
      bids,
      bidsPage,
      bidsHasMore,
      transactions,
      balanceRupees: user.balancePaise / 100,
      referralCode: user.referralCode,
      bankDetails: {
        accountHolder: user.bankDetails?.accountHolder ?? '',
        bankName: user.bankDetails?.bankName ?? '',
        accountNumber: user.bankDetails?.accountNumber ?? '',
        ifscCode: user.bankDetails?.ifscCode ?? '',
        upiId: user.bankDetails?.upiId ?? '',
        upiName: user.bankDetails?.upiName ?? '',
      },
      profile: {
        email: user.email ?? '',
        name: user.name || 'Royal Club Member',
        phone: user.phone,
      },
      support: {
        whatsappNumber: settings?.whatsappNumber ?? '',
        telegramLink: settings?.telegramLink ?? '',
      },
      appCopy: {
        withdrawTerms: settings?.withdrawTerms ?? '',
        noticeTickerText: settings?.noticeTickerText ?? '',
        noticeBoardHtml: settings?.noticeBoardHtml ?? '',
      },
      features: {
        withdrawEnabled: settings?.withdrawEnabled !== false,
        upiWithdrawEnabled: settings?.upiWithdrawEnabled !== false,
        whatsappEnabled: settings?.whatsappEnabled !== false,
        telegramEnabled: settings?.telegramEnabled !== false,
        maintenanceMode: Boolean(settings?.maintenanceMode),
      },
      limits: resolveFundLimits(settings),
    };
  } catch (error) {
    throw error;
  }
}

export async function saveBankDetailsApi(
  token: string,
  details: BankDetails,
): Promise<BankDetails> {
  try {
    const saved = await request<Partial<BankDetails>>(
      '/me/bank-details',
      token,
      details,
      'PATCH',
    );
    return {
      accountHolder: saved.accountHolder ?? '',
      bankName: saved.bankName ?? '',
      accountNumber: saved.accountNumber ?? '',
      ifscCode: saved.ifscCode ?? '',
      upiId: saved.upiId ?? '',
      upiName: saved.upiName ?? '',
    };
  } catch (error) {
    throw requestError(error);
  }
}

export async function submitWithdrawalRequest(
  token: string,
  amountRupees: number,
  method: 'bank' | 'upi',
): Promise<{ balancePaise?: number }> {
  try {
    const created = await request<
      WithdrawalRequestResponse & { balancePaise?: number }
    >('/me/withdrawals', token, {
      amountRupees,
      method,
    });
    return {
      balancePaise:
        typeof created?.balancePaise === 'number'
          ? created.balancePaise
          : undefined,
    };
  } catch (error) {
    throw requestError(error);
  }
}

export async function saveProfile(
  token: string,
  profile: UserProfile,
): Promise<UserProfile> {
  try {
    return await request<UserProfile>(
      '/me',
      token,
      { name: profile.name, phone: profile.phone },
      'PATCH',
    );
  } catch (error) {
    throw error;
  }
}

export interface PaymentOrder {
  orderId: string;
  amountPaise: number;
  status: 'processing' | 'paid' | 'failed';
}

export interface CreatedPaymentOrder extends PaymentOrder {
  paymentUrl: string;
}

export async function createPay0Payment(
  token: string,
  amountRupees: number,
): Promise<CreatedPaymentOrder> {
  try {
    const order = await request<{ providerOrderId: string; paymentUrl: string }>(
      '/me/payments/pay0',
      token,
      { amountRupees },
    );
    return {
      orderId: order.providerOrderId,
      amountPaise: amountRupees * 100,
      status: 'processing',
      paymentUrl: order.paymentUrl,
    };
  } catch (error) {
    throw requestError(error);
  }
}

export async function getPay0PaymentStatus(
  token: string,
  orderId: string,
): Promise<PaymentOrder> {
  try {
    return await request<PaymentOrder>(
      `/me/payments/pay0/${encodeURIComponent(orderId)}`,
      token,
    );
  } catch (error) {
    throw requestError(error);
  }
}

export async function submitBets(
  token: string,
  marketId: string,
  requests: BetRequest[],
  requestId: string,
): Promise<void> {
  try {
    await request<BetResponse[]>('/bets/batch', token, {
      marketId,
      requests,
      requestId,
    });
  } catch (error) {
    throw error;
  }
}

export async function changePassword(
  token: string,
  currentPassword: string,
  newPassword: string,
): Promise<string> {
  try {
    const body = await request<{ token: string; refreshToken?: string }>(
      '/me/password',
      token,
      { currentPassword, newPassword },
    );
    await setAuthToken(body.token);
    if (body.refreshToken) {
      await setRefreshToken(body.refreshToken);
    }
    return body.token;
  } catch (error) {
    throw requestError(error);
  }
}

export async function registerFcmTokenApi(
  fcmToken: string,
  authToken: string,
  platform = 'android',
): Promise<void> {
  try {
    await request<void>('/me/fcm-token', authToken, { token: fcmToken, platform });
  } catch (error) {
    throw requestError(error);
  }
}

export async function removeFcmTokenApi(
  fcmToken: string,
  authToken: string,
): Promise<void> {
  try {
    await request<void>('/me/fcm-token', authToken, { token: fcmToken }, 'DELETE');
  } catch (error) {
    throw requestError(error);
  }
}

export interface MarketChartEntry {
  date: string;
  result: string;
}

export async function fetchMarketChart(
  marketId: string,
): Promise<MarketChartEntry[]> {
  try {
    const data = await request<{ entries?: MarketChartEntry[] }>(
      `/markets/${encodeURIComponent(marketId)}/chart`,
    );
    return Array.isArray(data.entries) ? data.entries : [];
  } catch (error) {
    throw requestError(error);
  }
}
