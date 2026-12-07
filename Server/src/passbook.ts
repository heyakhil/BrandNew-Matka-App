import { settlesOnOpen, type BetRequest, type Slip } from "./matka-rules/index.ts";
import type { Bet, WalletEntry, WithdrawalRequest } from "./db.ts";

const clampParticulars = (value: string): string =>
  value.length > 495 ? `${value.slice(0, 492)}...` : value;

export const formatPassbookTimestamp = (
  date: Date,
  timezone = "Asia/Kolkata"
): string => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const part = (type: string): string =>
    parts.find((item) => item.type === type)?.value ?? "00";
  return `${part("year")}-${part("month")}-${part("day")} ${part("hour")}:${part("minute")}:${part("second")}`;
};

export const formatGameLabel = (request: BetRequest): string => {
  switch (request.game) {
    case "single":
      return "Single Digit";
    case "singleBulk":
      return "Single Digit Bulk";
    case "jodi":
      return "Jodi";
    case "jodiBulk":
      return "Jodi Bulk";
    case "sp":
      return "Single Panna";
    case "spBulk":
      return "Single Panna Bulk";
    case "dp":
      return "Double Panna";
    case "dpBulk":
      return "Double Panna Bulk";
    case "tp":
      return "Triple Panna";
    case "tpBulk":
      return "Triple Panna Bulk";
    case "spMotor":
      return "SP Motor";
    case "dpMotor":
      return "DP Motor";
    case "sdDpTp":
      return "SD/DP/TP";
    case "redJodi":
      return "Red Bracket";
    case "jodiFamily":
      return "Group Jodi";
    case "pannaFamily":
      return "Choice Panna";
    case "cyclePatti":
      return "Cycle Patti";
    case "halfSangam":
      return request.variant === "openAnkClosePanna"
        ? "Half Sangam B"
        : "Half Sangam A";
    case "fullSangam":
      return "Full Sangam";
  }
};

export const formatSlipNumber = (slip: Slip): string => {
  switch (slip.type) {
    case "single":
      return String(slip.ank);
    case "jodi":
      return slip.jodi;
    case "panna":
      return slip.panna;
    case "halfSangam":
      return `${slip.panna}-${slip.ank}`;
    case "fullSangam":
      return `${slip.openPanna}-${slip.closePanna}`;
  }
};

const summarizeUnique = (values: string[], limit: number): string => {
  const unique = Array.from(new Set(values.map((item) => item.trim()).filter(Boolean)));
  if (unique.length === 0) return "";
  if (unique.length <= limit) return unique.join(", ");
  return `${unique.slice(0, limit).join(", ")} (+${unique.length - limit} more)`;
};

export const formatBetParticulars = (
  createdAt: Date,
  marketName: string,
  bets: ReadonlyArray<Pick<Bet, "request" | "slips">>,
  timezone = "Asia/Kolkata"
): string => {
  const ts = formatPassbookTimestamp(createdAt, timezone);
  const games = summarizeUnique(
    bets.map((bet) => formatGameLabel(bet.request)),
    3
  ) || "Bet";
  const sides = summarizeUnique(
    bets.flatMap((bet) =>
      bet.slips.map((item) => ("side" in item.slip ? item.slip.side : ""))
    ),
    2
  );
  const sideSegment = sides ? ` : ${sides}` : "";
  const numbers = summarizeUnique(
    bets.flatMap((bet) => bet.slips.map((item) => formatSlipNumber(item.slip))),
    5
  );
  return clampParticulars(
    `Game ( ${ts} : ${marketName} : ${games}${sideSegment} )${numbers ? ` : ${numbers}` : ""}`
  );
};

export const formatWinParticulars = (
  createdAt: Date,
  marketName: string,
  side: "open" | "close",
  bets: ReadonlyArray<{ request: BetRequest; slips: Slip[] }>,
  timezone = "Asia/Kolkata"
): string => {
  const ts = formatPassbookTimestamp(createdAt, timezone);
  const games = summarizeUnique(
    bets.map((bet) => formatGameLabel(bet.request)),
    3
  );
  const numbers = summarizeUnique(
    bets.flatMap((bet) => bet.slips.map((slip) => formatSlipNumber(slip))),
    5
  );
  const gameSegment = games ? ` : ${games}` : "";
  return clampParticulars(
    `Win ( ${ts} : ${marketName}${gameSegment} : ${side} )${numbers ? ` : ${numbers}` : ""}`
  );
};

export const formatReversalParticulars = (
  createdAt: Date,
  marketName: string,
  side: "open" | "close",
  bets: ReadonlyArray<{ request: BetRequest; slips: Slip[] }>,
  timezone = "Asia/Kolkata"
): string => {
  const ts = formatPassbookTimestamp(createdAt, timezone);
  const numbers = summarizeUnique(
    bets.flatMap((bet) => bet.slips.map((slip) => formatSlipNumber(slip))),
    5
  );
  return clampParticulars(
    `Reversal ( ${ts} : ${marketName} : ${side} result reversed )${numbers ? ` : ${numbers}` : ""}`
  );
};

export const formatRefundParticulars = (
  createdAt: Date,
  marketName: string,
  date: string,
  bets: ReadonlyArray<{ request: BetRequest; slips: Slip[] }>,
  timezone = "Asia/Kolkata"
): string => {
  const ts = formatPassbookTimestamp(createdAt, timezone);
  const numbers = summarizeUnique(
    bets.flatMap((bet) => bet.slips.map((slip) => formatSlipNumber(slip))),
    5
  );
  return clampParticulars(
    `Refund ( ${ts} : ${marketName} : ${date} cancelled )${numbers ? ` : ${numbers}` : ""}`
  );
};

export const formatDepositParticulars = (
  createdAt: Date,
  source: string,
  referenceId: string,
  timezone = "Asia/Kolkata"
): string =>
  clampParticulars(
    `Deposit ( ${formatPassbookTimestamp(createdAt, timezone)} : ${source} ) : ${referenceId}`
  );

export const formatWithdrawalParticulars = (
  createdAt: Date,
  detail: string,
  referenceId: string,
  timezone = "Asia/Kolkata"
): string =>
  clampParticulars(
    `Withdrawal ( ${formatPassbookTimestamp(createdAt, timezone)} : ${detail} ) : ${referenceId}`
  );

export const formatWithdrawalRefundParticulars = (
  createdAt: Date,
  detail: string,
  referenceId: string,
  timezone = "Asia/Kolkata"
): string =>
  clampParticulars(
    `Withdrawal Refund ( ${formatPassbookTimestamp(createdAt, timezone)} : ${detail} ) : ${referenceId}`
  );

export interface LegacyParticularsContext {
  marketNames: Map<string, string>;
  marketTimezones: Map<string, string>;
  betIdsByBatchId: Map<string, string[]>;
  betsById: Map<string, Bet>;
  allUserBets: Bet[];
  withdrawalsById: Map<string, WithdrawalRequest>;
}

export const resolveEntryParticulars = (
  entry: WalletEntry,
  context: LegacyParticularsContext
): string => {
  if (entry.particulars && entry.particulars.trim()) return entry.particulars;

  const ts = formatPassbookTimestamp(entry.createdAt);

  if (entry.kind === "bet") {
    const betIds = context.betIdsByBatchId.get(entry.referenceId);
    let matchedBets: Bet[] = betIds
      ? betIds
          .map((id) => context.betsById.get(id))
          .filter((item): item is Bet => item !== undefined)
      : [];
    if (matchedBets.length === 0) {
      const entryTime = entry.createdAt.getTime();
      matchedBets = context.allUserBets.filter(
        (bet) => Math.abs(bet.createdAt.getTime() - entryTime) <= 3000
      );
    }
    if (matchedBets.length > 0) {
      const marketId = matchedBets[0].marketId.toHexString();
      const marketName = context.marketNames.get(marketId) ?? "Market";
      const tz = context.marketTimezones.get(marketId) ?? "Asia/Kolkata";
      return formatBetParticulars(entry.createdAt, marketName, matchedBets, tz);
    }
    return clampParticulars(
      `Game ( ${ts} : Bet Placed ) : Ref ${entry.referenceId.slice(-6).toUpperCase()}`
    );
  }

  if (entry.kind === "refund" && entry.referenceId.startsWith("WD-REFUND-")) {
    const reqId = entry.referenceId.slice(10);
    const req = context.withdrawalsById.get(reqId);
    const detail = req
      ? `${req.method.toUpperCase()} Rejected${req.adminNote ? ` : ${req.adminNote.trim()}` : ""}`
      : "Withdrawal Rejected";
    return formatWithdrawalRefundParticulars(
      entry.createdAt,
      detail,
      reqId.slice(-6).toUpperCase()
    );
  }

  if (entry.kind === "win" || entry.kind === "reversal" || entry.kind === "refund") {
    const [marketId, dateStr, sideRaw] = entry.referenceId.split(":");
    const marketName = context.marketNames.get(marketId) ?? "Market";
    const tz = context.marketTimezones.get(marketId) ?? "Asia/Kolkata";
    const side = sideRaw === "close" ? "close" : "open";
    const relevantBets = context.allUserBets.filter(
      (bet) => bet.marketId.toHexString() === marketId && bet.date === dateStr
    );
    if (entry.kind === "win") {
      const winningBets = relevantBets
        .map((bet) => ({
          request: bet.request,
          slips: bet.slips
            .filter(
              (item) =>
                item.status === "won" &&
                (side === "open") === settlesOnOpen(item.slip)
            )
            .map((item) => item.slip),
        }))
        .filter((item) => item.slips.length > 0);
      return formatWinParticulars(entry.createdAt, marketName, side, winningBets, tz);
    }
    if (entry.kind === "reversal") {
      return formatReversalParticulars(entry.createdAt, marketName, side, [], tz);
    }
    const refundedBets = relevantBets
      .map((bet) => ({
        request: bet.request,
        slips: bet.slips
          .filter((item) => item.status === "refunded")
          .map((item) => item.slip),
      }))
      .filter((item) => item.slips.length > 0);
    return formatRefundParticulars(
      entry.createdAt,
      marketName,
      dateStr || "",
      refundedBets,
      tz
    );
  }

  if (entry.referenceId.startsWith("pay0:")) {
    return formatDepositParticulars(
      entry.createdAt,
      "Online Pay0",
      entry.referenceId.slice(5)
    );
  }
  if (entry.referenceId.startsWith("WD-")) {
    const reqId = entry.referenceId.slice(3);
    const req = context.withdrawalsById.get(reqId);
    const detail = req
      ? `${req.method.toUpperCase()} Approved${req.adminNote ? ` : ${req.adminNote.trim()}` : ""}`
      : "Withdrawal Approved";
    return formatWithdrawalParticulars(
      entry.createdAt,
      detail,
      reqId.slice(-6).toUpperCase()
    );
  }
  if (entry.amountPaise >= 0) {
    return formatDepositParticulars(entry.createdAt, "Admin Credit", entry.referenceId);
  }
  return formatWithdrawalParticulars(entry.createdAt, "Admin Debit", entry.referenceId);
};
