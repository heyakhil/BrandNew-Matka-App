export interface Market {
  _id: string;
  slug: string;
  name: string;
  openTime: string;
  closeTime: string;
  sessionDate?: string;
  openBidLastTime?: string;
  closeBidLastTime?: string;
  cutoffMinutes?: number;
  active: boolean;
  saturdayOpen?: boolean;
  sundayOpen?: boolean;
  jodiChartUrl?: string;
  pannaChartUrl?: string;
  rateCard: Record<
    "single" | "jodi" | "sp" | "dp" | "tp" | "halfSangam" | "fullSangam",
    { numerator: number; denominator: number }
  >;
  limits: { minPaise: number; maxPaise: number };
}

export interface User {
  _id: string;
  email?: string;
  name?: string;
  phone?: string;
  referralCode?: string;
  disabled: boolean;
  balancePaise: number;
  totalGameAmountPaise?: number;
  totalWonPaise?: number;
  totalWithdrawPaise?: number;
  totalBonusPaise?: number;
  createdAt: string;
}

export interface BankDetails {
  accountHolder: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  upiId: string;
  upiName: string;
}

export interface UserListResponse {
  users: User[];
  total: number;
  page: number;
  pageSize: number;
}

export interface WithdrawDetailsRow {
  _id: string;
  name?: string;
  phone?: string;
  email?: string;
  disabled: boolean;
  createdAt: string;
  bankDetails: BankDetails;
}

export interface WithdrawDetailsResponse {
  rows: WithdrawDetailsRow[];
  total: number;
  page: number;
  pageSize: number;
}

export interface UserStatusLogItem {
  _id: string;
  action: "block" | "unblock";
  reason: string;
  actorName: string;
  createdAt: string;
}

export interface UserPaymentOrderItem {
  _id: string;
  providerOrderId: string;
  amountPaise: number;
  status: "processing" | "paid" | "failed";
  createdAt: string;
}

export interface UserReferralMember {
  _id: string;
  name?: string;
  phone?: string;
  disabled?: boolean;
  createdAt?: string;
}

export interface UserReferralSummary {
  referralCode: string | null;
  referredBy: UserReferralMember | null;
  referredCount: number;
  referredUsers: UserReferralMember[];
}

export interface UserWithdrawalItem {
  _id: string;
  amountPaise: number;
  method: "bank" | "upi";
  paymentDetails: BankDetails;
  status: "pending" | "approved" | "rejected";
  adminNote: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface UserBidItem {
  _id: string;
  marketName: string;
  date: string;
  game: string;
  slipsCount: number;
  totalStakePaise: number;
  winningPaise: number;
  status: "won" | "lost" | "pending" | "refunded";
  createdAt: string;
}

export interface UserTransactionItem {
  _id: string;
  amountPaise: number;
  balanceAfterPaise: number;
  kind: "bet" | "win" | "reversal" | "refund" | "adjustment";
  direction: "credit" | "debit";
  referenceId: string;
  particulars: string;
  createdAt: string;
}

export interface UserProfileData {
  user: User;
  statusHistory: UserStatusLogItem[];
  paymentInfo: {
    savedDetails: BankDetails;
    paymentOrders: UserPaymentOrderItem[];
  };
  referral: UserReferralSummary;
  stats: {
    todayBidPaise: number;
    totalBidPaise: number;
    totalWinPaise: number;
    depositsPaise: number;
    withdrawalsPaise: number;
  };
  withdrawalRequests: UserWithdrawalItem[];
  bids: UserBidItem[];
  transactions: UserTransactionItem[];
}

export interface ResultDay {
  _id: string;
  marketId: string;
  marketName?: string;
  date: string;
  openPanna?: string;
  closePanna?: string;
  line: string;
  cancelled: boolean;
  openDeclaredAt?: string;
  closeDeclaredAt?: string;
  createdAt?: string | null;
}

export interface Dashboard {
  users: number;
  todayUsers: number;
  markets: number;
  bets: number;
  results: number;
  todayBidPaise: number;
  todayDepositPaise: number;
  totalDepositPaise: number;
  todayWithdrawalPaise: number;
  walletBalancePaise: number;
  totalWinPaise: number;
  totalManualAddedPaise: number;
  totalOnlineDepositPaise: number;
  totalWithdrawalPaise: number;
}

export interface SidebarBadges {
  users: number;
  deposits: number;
  withdrawals: number;
}

export interface SingleAnkEntry {
  ank: number;
  totalBids: number;
  amountPaise: number;
}

export interface SingleAnkMarketOption {
  _id: string;
  name: string;
}

export interface SingleAnkSummary {
  date: string;
  marketId: string;
  side: "open" | "close";
  markets: SingleAnkMarketOption[];
  anks: SingleAnkEntry[];
}

export interface ProfitSummary {
  markets: SingleAnkMarketOption[];
  totalAmountPaise: number;
  totalWinAmountPaise: number;
  profitPaise: number;
}

export const adminPermissions = [
  "dashboard",
  "users",
  "users.manage",
  "users.wallet",
  "markets",
  "market.chart",
  "market.records",
  "results",
  "market.winners",
  "market.data",
  "reports",
  "transactions",
  "withdrawals.approve",
  "banners",
  "notifications",
  "appUpdate",
  "content",
  "settings",
  "staff",
] as const;
export type AdminPermission = (typeof adminPermissions)[number];

export interface PermissionOption {
  id: AdminPermission;
  label: string;
}

export interface PermissionGroup {
  section: string;
  options: readonly PermissionOption[];
}

export const permissionGroups: readonly PermissionGroup[] = [
  {
    section: "Overview",
    options: [{ id: "dashboard", label: "Dashboard & Single Ank" }],
  },
  {
    section: "Users",
    options: [
      { id: "users", label: "User Management (View & Profile)" },
      { id: "users.manage", label: "Block / Unblock Players" },
      { id: "users.wallet", label: "Add / Deduct Player Wallet" },
    ],
  },
  {
    section: "Market",
    options: [
      { id: "markets", label: "Markets & Market Rates" },
      { id: "market.chart", label: "Pana Chart" },
      { id: "market.records", label: "Market Records & Edit Slips" },
      { id: "results", label: "Declare & Revert Results" },
      { id: "market.winners", label: "Win History" },
      { id: "market.data", label: "Market Data" },
    ],
  },
  {
    section: "Reports & Finance",
    options: [
      { id: "reports", label: "Profit & Market Reports" },
      { id: "transactions", label: "Transactions, Deposits & Withdraw History" },
      { id: "withdrawals.approve", label: "Approve / Reject Withdrawals" },
    ],
  },
  {
    section: "Content",
    options: [
      { id: "banners", label: "Sliders & Banners" },
      { id: "notifications", label: "Push Notifications" },
      { id: "appUpdate", label: "App Update (APK)" },
    ],
  },
  {
    section: "Administration",
    options: [
      { id: "settings", label: "App, Bonus & Referral Settings" },
      { id: "staff", label: "Sub-admin Access" },
    ],
  },
];

export const permissionLabelById: Record<AdminPermission, string> = {
  dashboard: "Dashboard",
  users: "Users (View)",
  "users.manage": "Users (Block/Unblock)",
  "users.wallet": "Users (Wallet)",
  markets: "Markets & Rates",
  "market.chart": "Pana Chart",
  "market.records": "Market Records",
  results: "Results",
  "market.winners": "Win History",
  "market.data": "Market Data",
  reports: "Profit & Reports",
  transactions: "Transactions",
  "withdrawals.approve": "Approve Withdrawals",
  banners: "Banners",
  notifications: "Notifications",
  appUpdate: "App Update",
  content: "Content (Legacy)",
  settings: "Settings",
  staff: "Sub-admin Access",
};

export interface AdminSettings {
  _id: string;
  minDepositPaise: number;
  minWithdrawalPaise: number;
  maxWithdrawalPaise: number;
  withdrawalStart: string;
  withdrawalEnd: string;
  firstDepositBonusPercent: number;
  referralBonusPaise: number;
  whatsappNumber: string;
  telegramLink: string;
  withdrawTerms: string;
  noticeTickerText: string;
  noticeBoardHtml: string;
  withdrawEnabled: boolean;
  upiWithdrawEnabled: boolean;
  whatsappEnabled: boolean;
  telegramEnabled: boolean;
  maintenanceMode: boolean;
}

export interface Banner {
  _id: string;
  title: string;
  imageData: string;
  linkUrl?: string;
  active: boolean;
  sortOrder: number;
}

export interface LandingFaq {
  _id: string;
  question: string;
  answer: string;
  active: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface AppReleaseItem {
  _id: string;
  versionCode: number;
  versionName: string;
  releaseNotes: string;
  fileName: string;
  fileSizeBytes: number;
  sha256: string;
  forceUpdate: boolean;
  active: boolean;
  createdAt: string;
  firebaseLive?: boolean;
}

export interface MarketReport {
  marketId: string;
  marketName: string;
  bidPaise: number;
  winningPaise: number;
  profitPaise: number;
  winners: number;
}

export interface Winner {
  _id: string;
  displayId?: string;
  userName: string;
  userPhone: string;
  marketName: string;
  session?: string;
  amountPaise?: number;
  numberLabel?: string;
  date: string;
  winningPaise: number;
  createdAt?: string;
}

export interface ResultWinnerPreview {
  totalBiddingPaise: number;
  totalWinningPaise: number;
  winners: Winner[];
  requiresOpenPanna: boolean;
}

export interface PanaChartCell {
  panna: string;
  amountPaise: number;
}

export interface PanaChartRow {
  cells: PanaChartCell[];
  totalPaise: number;
}

export interface PanaChartSummary {
  date: string;
  marketId: string;
  session: "all" | "open" | "close";
  markets: SingleAnkMarketOption[];
  singlePana: PanaChartRow[];
  doublePana: PanaChartRow[];
  triplePana: PanaChartRow[];
}

export interface MarketRecordItem {
  betId: string;
  slipIndex: number;
  displayId: string;
  marketName: string;
  userName: string;
  userPhone: string;
  session: string;
  numberLabel: string;
  slipType: string;
  editable: boolean;
  editValue: string;
  editHint?: string;
  amountPaise: number;
  winningPaise: number | null;
  status: string;
  createdAt: string;
}

export interface MarketRecordsResponse {
  rows: MarketRecordItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface MarketDataCell {
  number: string;
  amountPaise: number;
}

export interface MarketDataResponse {
  date: string;
  marketId: string;
  side: "open" | "close";
  markets: SingleAnkMarketOption[];
  columns: {
    jodiDigit: MarketDataCell[];
    halfSangamA: MarketDataCell[];
    halfSangamB: MarketDataCell[];
    fullSangam: MarketDataCell[];
    singleDigit: MarketDataCell[];
    singlePana: MarketDataCell[];
    doublePana: MarketDataCell[];
    triplePana: MarketDataCell[];
  };
}

export interface Transaction {
  _id: string;
  userId?: string;
  userName: string;
  phone?: string;
  previousAmountPaise: number;
  amountPaise: number;
  balanceAfterPaise: number;
  kind: string;
  typeLabel: string;
  details: string;
  referenceId: string;
  createdAt: string;
  category: "deposit" | "withdrawal" | "credit" | "bet";
}

export interface TransactionListResponse {
  rows: Transaction[];
  total: number;
  page: number;
  pageSize: number;
  todayTotalPaise: number;
}

export interface WithdrawalPaymentDetails {
  accountHolder?: string;
  bankName?: string;
  accountNumber?: string;
  ifscCode?: string;
  upiId?: string;
  upiName?: string;
}

export interface WithdrawalRequestItem {
  _id: string;
  userId: string;
  userName: string;
  userPhone: string;
  userEmail: string;
  userBalancePaise: number;
  amountPaise: number;
  method: "bank" | "upi";
  paymentDetails: WithdrawalPaymentDetails;
  status: "pending" | "approved" | "rejected";
  adminNote: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface WithdrawHistoryItem {
  _id: string;
  displayId: string;
  userId: string;
  userName: string;
  userPhone: string;
  userEmail: string;
  userBalancePaise: number;
  amountPaise: number;
  payableAmountPaise: number;
  requestType: string;
  method: "bank" | "upi";
  upiName: string;
  upiId: string;
  bankName: string;
  bankNumber: string;
  bankIfsc: string;
  status: "pending" | "approved" | "rejected";
  statusLabel: string;
  failedReason: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface WithdrawHistoryResponse {
  rows: WithdrawHistoryItem[];
  total: number;
  page: number;
  pageSize: number;
  todayTotalPaise: number;
}

export interface StaffMember {
  _id: string;
  email?: string;
  name?: string;
  adminPermissions?: AdminPermission[] | null;
  disabled: boolean;
  createdAt: string;
}

export const baseUrl = import.meta.env.VITE_API_URL ?? "http://localhost:4000/api";

export async function uploadAppRelease(
  file: File,
  metadata: {
    versionCode: number;
    versionName: string;
    releaseNotes: string;
    forceUpdate: boolean;
  },
  onProgress?: (percent: number) => void
): Promise<AppReleaseItem> {
  try {
    const query = new URLSearchParams({
      versionCode: String(metadata.versionCode),
      versionName: metadata.versionName,
      releaseNotes: metadata.releaseNotes,
      fileName: file.name,
      forceUpdate: String(metadata.forceUpdate),
    });
    return await new Promise<AppReleaseItem>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${baseUrl}/admin/app-releases/upload?${query.toString()}`);
      xhr.withCredentials = true;
      xhr.setRequestHeader("Content-Type", "application/octet-stream");
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && onProgress) {
          onProgress(Math.round((event.loaded / event.total) * 100));
        }
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            resolve(JSON.parse(xhr.responseText) as AppReleaseItem);
          } catch {
            reject(new Error("Invalid server response after APK upload."));
          }
          return;
        }
        try {
          const parsed = JSON.parse(xhr.responseText) as { error?: string };
          reject(new Error(parsed.error ?? `Upload failed (${xhr.status})`));
        } catch {
          reject(new Error(`Upload failed (${xhr.status})`));
        }
      };
      xhr.onerror = () => reject(new Error("Network error while uploading APK."));
      xhr.send(file);
    });
  } catch (error) {
    throw error;
  }
}

export async function api<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  try {
    const response = await fetch(`${baseUrl}${path}`, {
      credentials: "include",
      ...options,
      headers: { "Content-Type": "application/json", ...options.headers },
    });
    if (!response.ok) {
      const body: { error?: string } = await response.json().catch(() => ({}));
      throw new Error(body.error ?? `Request failed (${response.status})`);
    }
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  } catch (error) {
    throw error;
  }
}

export function rupees(paise: number): string {
  return `₹${(paise / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function timeMinutes(time24: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time24.trim());
  if (!match) return Number.MAX_SAFE_INTEGER;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function formatTime12h(time24: string): string {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time24.trim());
  if (!match) return time24;
  const hours24 = Number(match[1]);
  const minutes = match[2];
  const period = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 || 12;
  return `${String(hours12).padStart(2, "0")}:${minutes} ${period}`;
}

export function subtractMinutes24(time24: string, mins = 10): string {
  const total = timeMinutes(time24);
  if (total === Number.MAX_SAFE_INTEGER) return time24;
  const shifted = (total - mins + 1440) % 1440;
  return `${String(Math.floor(shifted / 60)).padStart(2, "0")}:${String(
    shifted % 60
  ).padStart(2, "0")}`;
}
