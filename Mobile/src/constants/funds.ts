export const QUICK_ADD_AMOUNTS: number[] = [
  ...(__DEV__ ? [1] : []),
  110,
  200,
  300,
  500,
  1000,
  1500,
  2000,
];

export const MIN_DEPOSIT_RUPEES = 100;
export const MIN_WITHDRAW_RUPEES = 500;
export const MAX_WITHDRAW_RUPEES = 50000;

export interface FundLimits {
  minDepositRupees: number;
  minWithdrawRupees: number;
  maxWithdrawRupees: number;
}

export const DEFAULT_FUND_LIMITS: FundLimits = {
  minDepositRupees: MIN_DEPOSIT_RUPEES,
  minWithdrawRupees: MIN_WITHDRAW_RUPEES,
  maxWithdrawRupees: MAX_WITHDRAW_RUPEES,
};

function paiseToPositiveRupees(
  paise: number | undefined,
  fallback: number,
): number {
  if (typeof paise !== 'number' || !Number.isFinite(paise) || paise <= 0) {
    return fallback;
  }
  return Math.max(1, Math.round(paise / 100));
}

export function resolveFundLimits(
  settings?: {
    minDepositPaise?: number;
    minWithdrawalPaise?: number;
    maxWithdrawalPaise?: number;
  } | null,
): FundLimits {
  const minDepositRupees = paiseToPositiveRupees(
    settings?.minDepositPaise,
    MIN_DEPOSIT_RUPEES,
  );
  const minWithdrawRupees = paiseToPositiveRupees(
    settings?.minWithdrawalPaise,
    MIN_WITHDRAW_RUPEES,
  );
  const maxWithdrawRupees = Math.max(
    minWithdrawRupees,
    paiseToPositiveRupees(settings?.maxWithdrawalPaise, MAX_WITHDRAW_RUPEES),
  );
  return {
    minDepositRupees,
    minWithdrawRupees,
    maxWithdrawRupees,
  };
}

export const DEFAULT_NOTICE_TICKER =
  'LIMIT : Minimum Bid ₹10 • Maximum Bid ₹10000 • RoyalClubMatka never asks for your OTP';

export const WITHDRAW_TERMS: string[] = [
  'Minimum Withdraw is 500/- Rs.',
  'Maximum Withdraw Is 50,000/- Rs.',
  'Above 50k You Should Request Us Manually.',
  'Withdraw Request Timing is 09:00 AM to 11:59 PM.',
  'Process Time is 12-24 Hours',
  'Withdraw Is Available On All Days Except National Holidays',
];

export function parseWithdrawTerms(raw?: string): string[] {
  if (!raw?.trim()) return WITHDRAW_TERMS;
  const lines = raw
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);
  return lines.length > 0 ? lines : WITHDRAW_TERMS;
}
