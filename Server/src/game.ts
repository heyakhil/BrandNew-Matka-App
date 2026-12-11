import { ObjectId, type ClientSession } from "./db.ts";
import {
  acceptBet,
  assertDigit,
  buildFullResult,
  buildOpenResult,
  declareClose,
  declareOpen,
  normalizePanna,
  settleSlip,
  settlesOnOpen,
  type BetRequest,
  type BettingPhase,
  type MarketResult,
  type HalfSangamSlip,
  type FullSangamSlip,
  type Slip,
} from "./matka-rules/index.ts";
import {
  formatBetParticulars,
  formatDepositParticulars,
  formatRefundParticulars,
  formatReversalParticulars,
  formatWinParticulars,
  formatWithdrawalParticulars,
  formatWithdrawalRefundParticulars,
} from "./passbook.ts";
import {
  client,
  collections,
  type BankDetails,
  type Bet,
  type Market,
  type MarketDay,
  type StoredSlip,
  type User,
  type WalletEntry,
  type WithdrawalRequest,
} from "./db.ts";

type Data = ReturnType<typeof collections>;

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function editSangamSlip(
  slip: HalfSangamSlip | FullSangamSlip,
  value: string
): HalfSangamSlip | FullSangamSlip {
  if (slip.type === "fullSangam") {
    if (!/^\d{6}$/.test(value)) {
      throw new ApiError(400, "Full sangam requires two three-digit pannas.");
    }
    return {
      ...slip,
      openPanna: normalizePanna(value.slice(0, 3)),
      closePanna: normalizePanna(value.slice(3)),
    };
  }
  if (!/^\d{4}$/.test(value)) {
    throw new ApiError(400, "Half sangam requires a digit and a three-digit panna.");
  }
  const isAnkFirst = slip.variant === "openAnkClosePanna";
  const ank = Number(isAnkFirst ? value.slice(0, 1) : value.slice(3));
  assertDigit(ank, "Ank");
  return {
    ...slip,
    ank,
    panna: normalizePanna(isAnkFirst ? value.slice(1) : value.slice(0, 3)),
  };
}

function localParts(
  now: Date,
  timezone: string
): { date: string; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const value = (type: string): string =>
    parts.find((part) => part.type === type)?.value ?? "00";
  return {
    date: `${value("year")}-${value("month")}-${value("day")}`,
    minutes: Number(value("hour")) * 60 + Number(value("minute")),
  };
}

function minutes(time: string): number {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
}

export function marketDate(now: Date, market: Market): string {
  const local = localParts(now, market.timezone);
  const open = minutes(market.openTime);
  const close = minutes(market.closeTime);
  if (close <= open && local.minutes < close) {
    const previous = new Date(`${local.date}T00:00:00.000Z`);
    previous.setUTCDate(previous.getUTCDate() - 1);
    return previous.toISOString().slice(0, 10);
  }
  return local.date;
}

export function bettingPhase(
  now: Date,
  market: Market,
  day: MarketDay | null
): BettingPhase {
  if (!market.active || day?.cancelled) return "cancelled";
  const sessionDate = marketDate(now, market);
  const weekday = new Date(`${sessionDate}T12:00:00Z`).getUTCDay();
  if (
    (weekday === 6 && market.saturdayOpen === false) ||
    (weekday === 0 && market.sundayOpen === false)
  ) {
    return "cancelled";
  }
  if (day?.closePanna) return "closed";
  const local = localParts(now, market.timezone);
  const open = minutes(market.openTime);
  const close = minutes(market.closeTime);
  const isOvernight = close <= open;
  const elapsed =
    sessionDate === local.date ? local.minutes : local.minutes + 1440;
  const openCutoff = market.openBidLastTime
    ? (() => {
        const raw = minutes(market.openBidLastTime);
        return raw > open ? raw - 1440 : raw;
      })()
    : open - market.cutoffMinutes;
  const closeCutoff = market.closeBidLastTime
    ? (() => {
        const raw = minutes(market.closeBidLastTime);
        return isOvernight && raw <= close ? raw + 1440 : raw;
      })()
    : close + (isOvernight ? 1440 : 0) - market.cutoffMinutes;
  if (elapsed >= closeCutoff) return "closed";
  return elapsed >= openCutoff || day?.openPanna
    ? "afterOpenCutoff"
    : "preOpen";
}

function safeSum(values: readonly number[]): number {
  const total = values.reduce((sum, value) => sum + value, 0);
  if (!Number.isSafeInteger(total))
    throw new ApiError(400, "Amount exceeds the safe calculation limit.");
  return total;
}

async function moveWallet(
  data: Data,
  session: ClientSession,
  userId: ObjectId,
  amountPaise: number,
  kind: WalletEntry["kind"],
  referenceId: string,
  particulars?: string,
  createdAt = new Date()
): Promise<void> {
  if (!Number.isSafeInteger(amountPaise))
    throw new ApiError(400, "Invalid wallet amount.");
  const user = await data.users.findOne({ _id: userId }, { session });
  if (!user) throw new ApiError(404, "User not found.");
  if (
    amountPaise < 0 &&
    kind !== "reversal" &&
    user.balancePaise < -amountPaise
  )
    throw new ApiError(409, "Insufficient balance.");
  const nextBalance = user.balancePaise + amountPaise;
  if (!Number.isSafeInteger(nextBalance))
    throw new ApiError(
      400,
      "Wallet balance exceeds the safe calculation limit."
    );
  const updated = await data.users.updateOne(
    { _id: userId, balancePaise: user.balancePaise },
    { $set: { balancePaise: nextBalance } },
    { session }
  );
  if (updated.modifiedCount !== 1)
    throw new ApiError(409, "Wallet changed; retry the request.");
  await data.entries.insertOne(
    {
      _id: new ObjectId(),
      userId,
      amountPaise,
      balanceAfterPaise: nextBalance,
      kind,
      referenceId,
      particulars,
      createdAt,
    },
    { session }
  );
}

export async function placeBets(
  data: Data,
  user: User,
  marketId: ObjectId,
  requests: readonly BetRequest[],
  requestId?: string
): Promise<Bet[]> {
  try {
    if (requests.length === 0 || requests.length > 250)
      throw new ApiError(400, "Submit between 1 and 250 entries.");
    const signature = JSON.stringify({
      marketId: marketId.toHexString(),
      requests,
    });
    const existing = requestId
      ? await data.batches.findOne({ userId: user._id, requestId })
      : null;
    if (existing) {
      if (existing.signature !== signature)
        throw new ApiError(
          409,
          "Request ID was already used for different bets."
        );
      const oldBets = await data.bets
        .find({ _id: { $in: existing.betIds } })
        .toArray();
      return existing.betIds
        .map((id) => oldBets.find((bet) => bet._id.equals(id)))
        .filter((bet): bet is Bet => bet !== undefined);
    }
    const market = await data.markets.findOne({ _id: marketId });
    if (!market) throw new ApiError(404, "Market not found.");
    const date = marketDate(new Date(), market);
    let placed: Bet[] | undefined;
    await client.withSession(async (session) => {
      await session.withTransaction(async () => {
        const day = await data.days.findOneAndUpdate(
          { marketId, date },
          {
            $setOnInsert: {
              _id: new ObjectId(),
              marketId,
              date,
              cancelled: false,
            },
            $inc: { revision: 1 },
          },
          { upsert: true, returnDocument: "after", session }
        );
        if (!day) throw new ApiError(500, "Could not open market day.");
        const now = new Date();
        if (marketDate(now, market) !== date) {
          throw new ApiError(409, "Market session changed. Please refresh and try again.");
        }
        const phase = bettingPhase(now, market, day);
        placed = requests.map((request) => {
          const accepted = acceptBet(
            phase,
            request,
            market.rateCard,
            market.limits
          );
          return {
            _id: new ObjectId(),
            userId: user._id,
            marketId,
            date,
            request,
            slips: accepted.slips.map((priced) => ({
              ...priced,
              status: "pending" as const,
              winningPaise: 0,
            })),
            totalStakePaise: accepted.totalStakePaise,
            createdAt: new Date(),
          };
        });
        const totalStake = safeSum(placed.map((bet) => bet.totalStakePaise));
        const batchId = new ObjectId();
        const entryCreatedAt = new Date();
        const particulars = formatBetParticulars(
          entryCreatedAt,
          market.name,
          placed,
          market.timezone
        );
        await moveWallet(
          data,
          session,
          user._id,
          -totalStake,
          "bet",
          batchId.toHexString(),
          particulars,
          entryCreatedAt
        );
        await data.bets.insertMany(placed, { session });
        if (requestId)
          await data.batches.insertOne(
            {
              _id: batchId,
              userId: user._id,
              requestId,
              signature,
              betIds: placed.map((bet) => bet._id),
              createdAt: new Date(),
            },
            { session }
          );
      });
    });
    if (!placed) throw new ApiError(500, "Bets were not placed.");
    return placed;
  } catch (error) {
    if (
      requestId &&
      error instanceof Error &&
      "code" in error &&
      [11000, 1062, "ER_DUP_ENTRY"].includes(
        (error as Error & { code?: number | string }).code ?? 0
      )
    ) {
      const existing = await data.batches.findOne({
        userId: user._id,
        requestId,
      });
      if (existing) {
        const signature = JSON.stringify({
          marketId: marketId.toHexString(),
          requests,
        });
        if (existing.signature !== signature)
          throw new ApiError(
            409,
            "Request ID was already used for different bets."
          );
        const oldBets = await data.bets
          .find({ _id: { $in: existing.betIds } })
          .toArray();
        return existing.betIds
          .map((id) => oldBets.find((bet) => bet._id.equals(id)))
          .filter((bet): bet is Bet => bet !== undefined);
      }
    }
    throw error;
  }
}

export function previewResultBets(
  bets: readonly Bet[],
  day: MarketDay | null,
  side: "open" | "close",
  panna: string
): Bet[] {
  if (day?.cancelled) throw new ApiError(409, "Market day is cancelled.");
  const canonical = normalizePanna(panna);
  let result: MarketResult;
  if (side === "open" || !day?.openPanna) {
    result = buildOpenResult(canonical);
  } else {
    result = buildFullResult(day.openPanna, canonical);
  }

  return bets.map((bet) => ({
    ...bet,
    slips: bet.slips.map((slip) => {
      if (slip.status === "refunded" || (side === "open") !== settlesOnOpen(slip.slip)) {
        return { ...slip, winningPaise: 0 };
      }
      if (side === "close" && result.phase === "open") {
        if (slip.slip.type !== "single" && slip.slip.type !== "panna") {
          return { ...slip, winningPaise: 0 };
        }
        // Close-only slips use the same matching rules as their open-side equivalents.
        const outcome = settleSlip(result, { ...slip, slip: { ...slip.slip, side: "open" } });
        return { ...slip, status: outcome.status, winningPaise: outcome.winningPaise };
      }
      const outcome = settleSlip(result, slip);
      return { ...slip, status: outcome.status, winningPaise: outcome.winningPaise };
    }),
  }));
}

export async function declareResult(
  data: Data,
  marketId: ObjectId,
  date: string,
  side: "open" | "close",
  panna: string
): Promise<{ line: string; creditedPaise: number; noop: boolean }> {
  try {
    let result:
      | { line: string; creditedPaise: number; noop: boolean }
      | undefined;
    await client.withSession(async (session) => {
      await session.withTransaction(async () => {
        const day = await data.days.findOneAndUpdate(
          { marketId, date },
          {
            $setOnInsert: {
              _id: new ObjectId(),
              marketId,
              date,
              cancelled: false,
            },
            $inc: { revision: 1 },
          },
          { upsert: true, returnDocument: "after", session }
        );
        if (!day || day.cancelled)
          throw new ApiError(409, "Market day is cancelled.");
        const canonical = normalizePanna(panna);
        const existing = side === "open" ? day.openPanna : day.closePanna;
        if (existing === canonical) {
          const line =
            side === "open"
              ? buildOpenResult(canonical).line
              : buildFullResult(day.openPanna ?? "", canonical).line;
          result = { line, creditedPaise: 0, noop: true };
          return;
        }
        if (existing)
          throw new ApiError(
            409,
            "Result already declared. Reverse it before correcting."
          );
        if (side === "close" && !day.openPanna)
          throw new ApiError(409, "Declare the open panna first.");
        const bets = await data.bets
          .find({ marketId, date }, { session })
          .toArray();
        const priced = bets.flatMap((bet) =>
          bet.slips.filter((slip) => slip.status === "pending")
        );
        const batch =
          side === "open"
            ? declareOpen(canonical, priced)
            : declareClose(day.openPanna ?? "", canonical, priced);
        const market = await data.markets.findOne(
          { _id: marketId, deletedAt: { $exists: false } },
          { session }
        );
        if (!market) throw new ApiError(404, "Market not found.");
        const creditByUser = new Map<string, number>();
        const winBetsByUser = new Map<string, Array<{ request: BetRequest; slips: Slip[] }>>();
        for (const bet of bets) {
          const wonSlips: Slip[] = [];
          const updated: StoredSlip[] = bet.slips.map((pricedSlip) => {
            if (
              pricedSlip.status !== "pending" ||
              (side === "open") !== settlesOnOpen(pricedSlip.slip)
            )
              return pricedSlip;
            const outcome = settleSlip(
              batch.result as MarketResult,
              pricedSlip
            );
            if (outcome.winningPaise > 0) {
              const id = bet.userId.toHexString();
              creditByUser.set(
                id,
                safeSum([creditByUser.get(id) ?? 0, outcome.winningPaise])
              );
              wonSlips.push(pricedSlip.slip);
            }
            return {
              ...pricedSlip,
              status: outcome.status,
              winningPaise: outcome.winningPaise,
            };
          });
          if (wonSlips.length > 0) {
            const id = bet.userId.toHexString();
            const list = winBetsByUser.get(id) ?? [];
            list.push({ request: bet.request, slips: wonSlips });
            winBetsByUser.set(id, list);
          }
          await data.bets.updateOne(
            { _id: bet._id },
            { $set: { slips: updated } },
            { session }
          );
        }
        if (safeSum([...creditByUser.values()]) !== batch.creditPaise) {
          throw new ApiError(
            500,
            "Settlement total does not match wallet credits."
          );
        }
        const referenceId = `${marketId}:${date}:${side}:${day.revision}`;
        for (const [id, amount] of creditByUser) {
          const entryCreatedAt = new Date();
          const particulars = formatWinParticulars(
            entryCreatedAt,
            market?.name ?? "Market",
            side,
            winBetsByUser.get(id) ?? [],
            market?.timezone
          );
          await moveWallet(
            data,
            session,
            new ObjectId(id),
            amount,
            "win",
            referenceId,
            particulars,
            entryCreatedAt
          );
        }
        await data.days.updateOne(
          { _id: day._id },
          {
            $set:
              side === "open"
                ? {
                    openPanna: canonical,
                    openDeclaredAt: new Date(),
                    openRevision: day.revision,
                  }
                : {
                    closePanna: canonical,
                    closeDeclaredAt: new Date(),
                    closeRevision: day.revision,
                  },
          },
          { session }
        );
        result = {
          line: batch.result?.line ?? "",
          creditedPaise: batch.creditPaise,
          noop: false,
        };
      });
    });
    if (!result) throw new ApiError(500, "Result declaration failed.");
    return result;
  } catch (error) {
    throw error;
  }
}

export async function reverseResult(
  data: Data,
  marketId: ObjectId,
  date: string,
  side: "open" | "close"
): Promise<number> {
  try {
    let debitedPaise = 0;
    await client.withSession(async (session) => {
      await session.withTransaction(async () => {
        const day = await data.days.findOneAndUpdate(
          { marketId, date },
          { $inc: { revision: 1 } },
          { returnDocument: "after", session }
        );
        if (!day) throw new ApiError(404, "Market day not found.");
        if (side === "open" && day.closePanna)
          throw new ApiError(409, "Reverse the close result first.");
        const declared = side === "open" ? day.openPanna : day.closePanna;
        const declarationRevision =
          side === "open" ? day.openRevision : day.closeRevision;
        if (!declared || declarationRevision === undefined)
          throw new ApiError(409, "Result is not declared.");
        const market = await data.markets.findOne({ _id: marketId }, { session });
        const bets = await data.bets
          .find({ marketId, date }, { session })
          .toArray();
        const debitByUser = new Map<string, number>();
        const reversedBetsByUser = new Map<string, Array<{ request: BetRequest; slips: Slip[] }>>();
        for (const bet of bets) {
          const reversedSlips: Slip[] = [];
          const updated = bet.slips.map((slip) => {
            if ((side === "open") !== settlesOnOpen(slip.slip)) return slip;
            if (slip.winningPaise > 0) {
              const id = bet.userId.toHexString();
              debitByUser.set(
                id,
                safeSum([debitByUser.get(id) ?? 0, slip.winningPaise])
              );
              reversedSlips.push(slip.slip);
            }
            return { ...slip, status: "pending" as const, winningPaise: 0 };
          });
          if (reversedSlips.length > 0) {
            const id = bet.userId.toHexString();
            const list = reversedBetsByUser.get(id) ?? [];
            list.push({ request: bet.request, slips: reversedSlips });
            reversedBetsByUser.set(id, list);
          }
          await data.bets.updateOne(
            { _id: bet._id },
            { $set: { slips: updated } },
            { session }
          );
        }
        const referenceId = `${marketId}:${date}:${side}:${declarationRevision}`;
        for (const [id, amount] of debitByUser) {
          const entryCreatedAt = new Date();
          const particulars = formatReversalParticulars(
            entryCreatedAt,
            market?.name ?? "Market",
            side,
            reversedBetsByUser.get(id) ?? [],
            market?.timezone
          );
          await moveWallet(
            data,
            session,
            new ObjectId(id),
            -amount,
            "reversal",
            referenceId,
            particulars,
            entryCreatedAt
          );
          debitedPaise = safeSum([debitedPaise, amount]);
        }
        await data.days.updateOne(
          { _id: day._id },
          {
            $unset:
              side === "open"
                ? { openPanna: "", openDeclaredAt: "", openRevision: "" }
                : { closePanna: "", closeDeclaredAt: "", closeRevision: "" },
            $set: { cancelled: false },
          },
          { session }
        );
      });
    });
    return debitedPaise;
  } catch (error) {
    throw error;
  }
}

async function refundPendingBets(
  data: Data,
  session: ClientSession,
  market: Market,
  date: string
): Promise<number> {
  const bets = await data.bets
    .find({ marketId: market._id, date }, { session, lock: true })
    .toArray();
  const refunds = new Map<string, number>();
  const refundBetsByUser = new Map<
    string,
    Array<{ request: BetRequest; slips: Slip[] }>
  >();

  for (const bet of bets) {
    const refundedSlips: Slip[] = [];
    const updated = bet.slips.map((slip) => {
      if (slip.status !== "pending") return slip;
      const id = bet.userId.toHexString();
      refunds.set(id, safeSum([refunds.get(id) ?? 0, slip.stakePaise]));
      refundedSlips.push(slip.slip);
      return { ...slip, status: "refunded" as const };
    });
    if (refundedSlips.length === 0) continue;
    const id = bet.userId.toHexString();
    const list = refundBetsByUser.get(id) ?? [];
    list.push({ request: bet.request, slips: refundedSlips });
    refundBetsByUser.set(id, list);
    await data.bets.updateOne(
      { _id: bet._id },
      { $set: { slips: updated } },
      { session }
    );
  }

  let refundedPaise = 0;
  for (const [id, amount] of refunds) {
    const entryCreatedAt = new Date();
    const particulars = formatRefundParticulars(
      entryCreatedAt,
      market.name,
      date,
      refundBetsByUser.get(id) ?? [],
      market.timezone
    );
    await moveWallet(
      data,
      session,
      new ObjectId(id),
      amount,
      "refund",
      `${market._id.toHexString()}:${date}`,
      particulars,
      entryCreatedAt
    );
    refundedPaise = safeSum([refundedPaise, amount]);
  }
  return refundedPaise;
}

export async function deleteMarket(
  data: Data,
  marketId: ObjectId
): Promise<number> {
  let refundedPaise = 0;
  await client.withSession(async (session) => {
    await session.withTransaction(async () => {
      const market = await data.markets.findOne(
        { _id: marketId, deletedAt: { $exists: false } },
        { session, lock: true }
      );
      if (!market) throw new ApiError(404, "Market not found.");
      const bets = await data.bets
        .find({ marketId }, { session, lock: true })
        .toArray();
      const dates = [...new Set(bets.map((bet) => bet.date))].sort();
      for (const date of dates) {
        refundedPaise = safeSum([
          refundedPaise,
          await refundPendingBets(data, session, market, date),
        ]);
      }
      await data.markets.updateOne(
        { _id: marketId },
        {
          $set: {
            active: false,
            deletedAt: new Date(),
            slug: `${market.slug.slice(0, 50)}-deleted-${marketId.toHexString()}`,
          },
        },
        { session }
      );
    });
  });
  return refundedPaise;
}

export async function cancelMarketDay(
  data: Data,
  marketId: ObjectId,
  date: string
): Promise<number> {
  try {
    let refundedPaise = 0;
    await client.withSession(async (session) => {
      await session.withTransaction(async () => {
        const day = await data.days.findOneAndUpdate(
          { marketId, date },
          {
            $setOnInsert: { _id: new ObjectId(), marketId, date },
            $set: { cancelled: true },
            $inc: { revision: 1 },
          },
          { upsert: true, returnDocument: "after", session }
        );
        if (!day) throw new ApiError(500, "Could not cancel market day.");
        const market = await data.markets.findOne({ _id: marketId }, { session });
        if (!market) throw new ApiError(404, "Market not found.");
        refundedPaise = await refundPendingBets(data, session, market, date);
      });
    });
    return refundedPaise;
  } catch (error) {
    throw error;
  }
}

export async function adjustWallet(
  data: Data,
  userId: ObjectId,
  amountPaise: number,
  referenceId: string
): Promise<void> {
  try {
    if (
      !Number.isSafeInteger(amountPaise) ||
      amountPaise === 0 ||
      Math.abs(amountPaise) > 100_000_000
    ) {
      throw new ApiError(400, "Invalid adjustment amount.");
    }
    await client.withSession(async (session) => {
      await session.withTransaction(async () => {
        const user = await data.users.findOne(
          { _id: userId, role: "player", disabled: false },
          { session }
        );
        if (!user) throw new ApiError(404, "Active player not found.");
        const entryCreatedAt = new Date();
        const particulars =
          amountPaise >= 0
            ? formatDepositParticulars(entryCreatedAt, "Admin Credit", referenceId)
            : formatWithdrawalParticulars(entryCreatedAt, "Admin Debit", referenceId);
        await moveWallet(
          data,
          session,
          userId,
          amountPaise,
          "adjustment",
          referenceId,
          particulars,
          entryCreatedAt
        );
      });
    });
  } catch (error) {
    throw error;
  }
}

export async function createWithdrawalRequest(
  data: Data,
  userId: ObjectId,
  amountPaise: number,
  method: "bank" | "upi"
): Promise<WithdrawalRequest> {
  try {
    if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
      throw new ApiError(400, "Invalid withdrawal amount.");
    }
    let created: WithdrawalRequest | undefined;
    await client.withSession(async (session) => {
      await session.withTransaction(async () => {
        const user = await data.users.findOne(
          { _id: userId, role: "player", disabled: false },
          { session, lock: true }
        );
        if (!user) throw new ApiError(404, "Active player not found.");

        const settings = await data.settings.findOne({}, { session });
        if (settings?.withdrawEnabled === false) {
          throw new ApiError(403, "Withdrawals are currently disabled.");
        }
        if (method === "upi" && settings?.upiWithdrawEnabled === false) {
          throw new ApiError(
            403,
            "UPI withdrawals are currently disabled. Please use Bank transfer."
          );
        }
        const minPaise = settings?.minWithdrawalPaise ?? 50_000;
        const maxPaise = settings?.maxWithdrawalPaise ?? 5_000_000;
        if (amountPaise < minPaise || amountPaise > maxPaise) {
          throw new ApiError(
            400,
            `Withdrawal amount must be between ₹${minPaise / 100} and ₹${maxPaise / 100}.`
          );
        }

        const bankDetails: BankDetails = user.bankDetails ?? {};
        const paymentDetails: BankDetails =
          method === "bank"
            ? {
                accountHolder: bankDetails.accountHolder?.trim() ?? "",
                bankName: bankDetails.bankName?.trim() ?? "",
                accountNumber: bankDetails.accountNumber?.trim() ?? "",
                ifscCode: bankDetails.ifscCode?.trim().toUpperCase() ?? "",
              }
            : {
                upiId: bankDetails.upiId?.trim() ?? "",
                upiName: bankDetails.upiName?.trim() ?? "",
              };

        if (
          method === "bank" &&
          (!paymentDetails.accountHolder ||
            !paymentDetails.accountNumber ||
            !paymentDetails.ifscCode)
        ) {
          throw new ApiError(400, "Add your bank details first.");
        }
        if (method === "upi" && !paymentDetails.upiId) {
          throw new ApiError(400, "Add your UPI details first.");
        }

        const pendingRequests = await data.withdrawalRequests
          .find({ userId, status: "pending" }, { session, lock: true })
          .toArray();
        const heldEntries =
          pendingRequests.length > 0
            ? await data.entries
                .find(
                  {
                    userId,
                    kind: "adjustment",
                    referenceId: {
                      $in: pendingRequests.map((item) => `WD-${item._id.toHexString()}`),
                    },
                  },
                  { session }
                )
                .toArray()
            : [];
        const heldRefs = new Set(heldEntries.map((item) => item.referenceId));
        const pendingTotal = safeSum(
          pendingRequests
            .filter((item) => !heldRefs.has(`WD-${item._id.toHexString()}`))
            .map((item) => item.amountPaise)
        );
        if (user.balancePaise - pendingTotal < amountPaise) {
          throw new ApiError(
            409,
            pendingTotal > 0
              ? "Insufficient available balance after pending withdrawal requests."
              : "Insufficient wallet balance."
          );
        }

        const createdAt = new Date();
        const entry: WithdrawalRequest = {
          _id: new ObjectId(),
          userId,
          amountPaise,
          method,
          paymentDetails,
          status: "pending",
          createdAt,
        };
        await data.withdrawalRequests.insertOne(entry, { session });
        await moveWallet(
          data,
          session,
          userId,
          -amountPaise,
          "adjustment",
          `WD-${entry._id.toHexString()}`,
          formatWithdrawalParticulars(
            createdAt,
            `${method.toUpperCase()} Pending`,
            entry._id.toHexString().slice(-6).toUpperCase()
          ),
          createdAt
        );
        created = entry;
      });
    });
    if (!created) throw new ApiError(500, "Could not create withdrawal request.");
    return created;
  } catch (error) {
    throw error;
  }
}

export async function acceptWithdrawalRequest(
  data: Data,
  requestId: ObjectId,
  adminId: ObjectId,
  adminNote?: string
): Promise<WithdrawalRequest> {
  try {
    let updated: WithdrawalRequest | undefined;
    await client.withSession(async (session) => {
      await session.withTransaction(async () => {
        const req = await data.withdrawalRequests.findOne(
          { _id: requestId },
          { session, lock: true }
        );
        if (!req) throw new ApiError(404, "Withdrawal request not found.");
        if (req.status !== "pending") {
          throw new ApiError(409, "Withdrawal request has already been processed.");
        }
        const noteText = adminNote?.trim() || req.adminNote?.trim();
        const withdrawalDetail = `${req.method.toUpperCase()} Approved${noteText ? ` : ${noteText}` : ""}`;
        const referenceId = `WD-${req._id.toHexString()}`;
        const existingHold = await data.entries.findOne(
          { userId: req.userId, kind: "adjustment", referenceId },
          { session }
        );
        if (existingHold) {
          await data.entries.updateOne(
            { _id: existingHold._id },
            {
              $set: {
                particulars: formatWithdrawalParticulars(
                  existingHold.createdAt,
                  withdrawalDetail,
                  req._id.toHexString().slice(-6).toUpperCase()
                ),
              },
            },
            { session }
          );
        } else {
          const entryCreatedAt = new Date();
          await moveWallet(
            data,
            session,
            req.userId,
            -req.amountPaise,
            "adjustment",
            referenceId,
            formatWithdrawalParticulars(
              entryCreatedAt,
              withdrawalDetail,
              req._id.toHexString().slice(-6).toUpperCase()
            ),
            entryCreatedAt
          );
        }
        const reviewedAt = new Date();
        const saved = await data.withdrawalRequests.findOneAndUpdate(
          { _id: requestId, status: "pending" },
          {
            $set: {
              status: "approved",
              reviewedBy: adminId,
              reviewedAt,
              ...(adminNote?.trim() ? { adminNote: adminNote.trim() } : {}),
            },
          },
          { returnDocument: "after", session }
        );
        if (!saved) throw new ApiError(409, "Withdrawal request has already been processed.");
        updated = saved;
      });
    });
    if (!updated) throw new ApiError(500, "Could not approve withdrawal request.");
    return updated;
  } catch (error) {
    throw error;
  }
}

export async function rejectWithdrawalRequest(
  data: Data,
  requestId: ObjectId,
  adminId: ObjectId,
  adminNote?: string
): Promise<WithdrawalRequest> {
  try {
    let updated: WithdrawalRequest | undefined;
    await client.withSession(async (session) => {
      await session.withTransaction(async () => {
        const req = await data.withdrawalRequests.findOne(
          { _id: requestId },
          { session, lock: true }
        );
        if (!req) throw new ApiError(404, "Withdrawal request not found.");
        if (req.status !== "pending") {
          throw new ApiError(409, "Withdrawal request has already been processed.");
        }
        const noteText = adminNote?.trim() || req.adminNote?.trim();
        const referenceId = `WD-${req._id.toHexString()}`;
        const existingHold = await data.entries.findOne(
          { userId: req.userId, kind: "adjustment", referenceId },
          { session }
        );
        if (existingHold && existingHold.amountPaise < 0) {
          const rejectedDetail = `${req.method.toUpperCase()} Rejected${noteText ? ` : ${noteText}` : ""}`;
          const shortId = req._id.toHexString().slice(-6).toUpperCase();
          await data.entries.updateOne(
            { _id: existingHold._id },
            {
              $set: {
                particulars: formatWithdrawalParticulars(
                  existingHold.createdAt,
                  rejectedDetail,
                  shortId
                ),
              },
            },
            { session }
          );
          const refundCreatedAt = new Date();
          await moveWallet(
            data,
            session,
            req.userId,
            req.amountPaise,
            "refund",
            `WD-REFUND-${req._id.toHexString()}`,
            formatWithdrawalRefundParticulars(
              refundCreatedAt,
              rejectedDetail,
              shortId
            ),
            refundCreatedAt
          );
        }
        const reviewedAt = new Date();
        const saved = await data.withdrawalRequests.findOneAndUpdate(
          { _id: requestId, status: "pending" },
          {
            $set: {
              status: "rejected",
              reviewedBy: adminId,
              reviewedAt,
              ...(adminNote?.trim() ? { adminNote: adminNote.trim() } : {}),
            },
          },
          { returnDocument: "after", session }
        );
        if (!saved) throw new ApiError(409, "Withdrawal request has already been processed.");
        updated = saved;
      });
    });
    if (!updated) throw new ApiError(500, "Could not reject withdrawal request.");
    return updated;
  } catch (error) {
    throw error;
  }
}
