import "dotenv/config";
import { timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import express, {
  type Request,
  type RequestHandler,
  type Response,
  type NextFunction,
} from "express";
import cors from "cors";
import type { RowDataPacket } from "mysql2/promise";
import {
  removeReleaseFile,
  resolveReleaseFilePath,
  sanitizeApkFileName,
  writeApkUploadToDisk,
} from "./appReleases.ts";
import {
  ADMIN_PERMISSIONS,
  ObjectId,
  type AdminPermission,
  type BankDetails,
  type Bet,
  type User,
} from "./db.ts";
import { ZodError, z } from "zod";
import {
  ALL_PANNAS,
  MatkaRulesError,
  DEFAULT_RATE_CARD,
  DEFAULT_STAKE_LIMITS,
  ankOf,
  assertDigit,
  assertJodi,
  buildFullResult,
  buildOpenResult,
  classifyPanna,
  normalizePanna,
  type Slip,
} from "./matka-rules/index.ts";
import {
  checkPassword,
  currentUser,
  hashPassword,
  issueRefreshToken,
  issueToken,
  verifyRefreshToken,
  authMiddleware,
} from "./auth.ts";
import { client, connectDatabase, sqlPool } from "./db.ts";
import { finishPasswordReset, startPasswordReset, verifyPasswordReset } from "./passwordReset.ts";
import { pruneExpiredAuthRecords, startRegistration, verifyRegistration } from "./registration.ts";
import {
  ApiError,
  acceptWithdrawalRequest,
  adjustWallet,
  bettingPhase,
  cancelMarketDay,
  createWithdrawalRequest,
  declareResult,
  deleteMarket as deleteMarketRecord,
  editSangamSlip,
  marketDate,
  placeBets,
  previewResultBets,
  rejectWithdrawalRequest,
  reverseResult,
} from "./game.ts";
import { resolveEntryParticulars } from "./passbook.ts";
import {
  formatResultDeclarationNotification,
  isFirebaseConfigured,
  registerFcmToken,
  removeFcmToken,
  sendTopicPushNotification,
  sendUserPushNotification,
} from "./notification.ts";
import {
  createPay0Payment,
  reconcilePay0Payment,
  reconcileUserPayment,
  verifyPay0WebhookSignature,
} from "./payments.ts";
import {
  betRequestSchema,
  credentialsSchema,
  dateSchema,
  objectIdSchema,
  playerLoginSchema,
  playerRegisterSchema,
  registrationVerifySchema,
  passwordResetStartSchema,
  passwordResetVerifySchema,
  passwordResetFinishSchema,
} from "./validation.ts";

const app = express();
const adminOrigin = process.env.ADMIN_ORIGIN ?? "http://localhost:5173";
const landingOrigins = new Set(
  (process.env.LANDING_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
);
const isAllowedBrowserOrigin = (origin: string | undefined): boolean => {
  if (!origin || origin === adminOrigin || landingOrigins.has(origin)) return true;
  if (process.env.NODE_ENV !== "production") {
    return origin === "null" || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
  }
  return false;
};
app.disable("x-powered-by");
const isPublicLandingGet = (request: Request): boolean => {
  if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) return false;
  return (
    request.path === "/api/markets" ||
    /^\/api\/markets\/[a-f\d]{24}\/chart$/i.test(request.path) ||
    request.path === "/api/banners" ||
    request.path === "/api/settings" ||
    request.path === "/api/faqs" ||
    request.path === "/api/app-update/latest" ||
    /^\/api\/app-update\/download\/[a-f\d]{24}$/i.test(request.path)
  );
};
const publicLandingCors = (
  request: Request,
  response: Response,
  next: NextFunction
): void => {
  if (!isPublicLandingGet(request)) {
    next();
    return;
  }
  response.setHeader("Access-Control-Allow-Origin", "*");
  response.setHeader("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept");
  if (request.method === "OPTIONS") {
    response.status(204).end();
    return;
  }
  next();
};
const adminCors = cors({
  origin: (origin, callback) => callback(null, isAllowedBrowserOrigin(origin)),
  credentials: true,
});
app.use(publicLandingCors);
app.use((request: Request, response: Response, next: NextFunction) => {
  if (isPublicLandingGet(request)) {
    next();
    return;
  }
  adminCors(request, response, next);
});
app.use(express.json({ limit: "3mb" }));
app.use(express.urlencoded({ extended: false, limit: "16kb" }));
app.use((request: Request, response: Response, next: NextFunction) => {
  if (
    !["GET", "HEAD", "OPTIONS"].includes(request.method) &&
    request.headers.cookie?.includes("admin_token=")
  ) {
    if (request.headers.origin !== adminOrigin) {
      response.status(403).json({ error: "Invalid request origin." });
      return;
    }
  }
  next();
});

const loginAttempts = new Map<
  string,
  { count: number; until: number; identifier: string }
>();

function authAttemptIdentifier(request: Request): string {
  const body = request.body as Record<string, unknown> | undefined;
  const candidate =
    typeof body?.phone === "string"
      ? body.phone
      : typeof body?.email === "string"
      ? body.email
      : typeof body?.challengeId === "string"
      ? body.challengeId
      : "unknown";
  return candidate.trim().toLowerCase();
}

function clearLoginAttempts(identifier?: string): void {
  if (!identifier) return;
  const normalized = identifier.trim().toLowerCase();
  for (const [key, attempt] of loginAttempts) {
    if (attempt.identifier === normalized) loginAttempts.delete(key);
  }
}

function limitLogin(
  request: Request,
  response: Response,
  next: NextFunction
): void {
  if (loginAttempts.size > 10_000) {
    for (const [address, attempt] of loginAttempts)
      if (attempt.until <= Date.now()) loginAttempts.delete(address);
  }
  const identifier = authAttemptIdentifier(request);
  const key = `${request.ip ?? "unknown"}:${request.path}:${identifier}`;
  const now = Date.now();
  const attempt = loginAttempts.get(key);
  if (attempt && attempt.until > now && attempt.count >= 10) {
    response.status(429).json({ error: "Too many login attempts. Try later." });
    return;
  }
  loginAttempts.set(
    key,
    attempt && attempt.until > now
      ? { ...attempt, count: attempt.count + 1 }
      : { count: 1, until: now + 15 * 60_000, identifier }
  );
  response.once("finish", () => {
    if (response.statusCode < 400) loginAttempts.delete(key);
  });
  next();
}

const data = await connectDatabase();
const playerAuth = authMiddleware(
  (id) => data.users.findOne({ _id: id }),
  "player"
);
const adminAuth = authMiddleware(
  (id) => data.users.findOne({ _id: id }),
  "admin"
);
function requireAdminPermission(permission: AdminPermission): RequestHandler {
  return requireAnyAdminPermission([permission]);
}

function requireAnyAdminPermission(
  required: readonly AdminPermission[]
): RequestHandler {
  return (_request, response, next): void => {
    const permissions = currentUser(response).adminPermissions;
    if (
      permissions === undefined ||
      permissions === null ||
      required.some((permission) => permissions.includes(permission))
    ) {
      next();
      return;
    }
    response.status(403).json({ error: "You do not have access to this action." });
  };
}

function indiaDate(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}-${parts.find((part) => part.type === "day")?.value}`;
}

async function assertNotInMaintenance(): Promise<void> {
  const settings = await data.settings.findOne({});
  if (settings?.maintenanceMode) {
    throw new ApiError(
      503,
      "App is currently under maintenance. Please try again later."
    );
  }
}

app.get("/api/health", (_request, response) => response.json({ ok: true }));

app.post("/api/auth/register/start", limitLogin, async (request, response) => {
  try {
    await assertNotInMaintenance();
    const input = playerRegisterSchema.parse(request.body);
    const challengeId = await startRegistration(input);
    response.status(202).json({ challengeId });
  } catch (error) {
    handleError(error, response);
  }
});

app.post("/api/auth/register/verify", limitLogin, async (request, response) => {
  try {
    await assertNotInMaintenance();
    const { challengeId, otp } = registrationVerifySchema.parse(request.body);
    const session = await verifyRegistration(challengeId, otp);
    response.status(201).json({
      token: session.token,
      refreshToken: await issueRefreshToken(session.user),
      user: { id: session.user._id, name: session.user.name, phone: session.user.phone, balancePaise: 0 },
    });
  } catch (error) {
    handleError(error, response);
  }
});

app.post("/api/auth/password-reset/start", limitLogin, async (request, response) => {
  try {
    await assertNotInMaintenance();
    const { phone } = passwordResetStartSchema.parse(request.body);
    const challengeId = await startPasswordReset(phone);
    response.status(202).json({ challengeId });
  } catch (error) {
    handleError(error, response);
  }
});

app.post("/api/auth/password-reset/verify", limitLogin, async (request, response) => {
  try {
    await assertNotInMaintenance();
    const { challengeId, otp } = passwordResetVerifySchema.parse(request.body);
    response.json({ resetToken: await verifyPasswordReset(challengeId, otp) });
  } catch (error) {
    handleError(error, response);
  }
});

app.post("/api/auth/password-reset/finish", limitLogin, async (request, response) => {
  try {
    await assertNotInMaintenance();
    const { challengeId, resetToken, password } = passwordResetFinishSchema.parse(request.body);
    await finishPasswordReset(challengeId, resetToken, password);
    response.status(204).end();
  } catch (error) {
    handleError(error, response);
  }
});

app.post("/api/auth/login", limitLogin, async (request, response) => {
  try {
    await assertNotInMaintenance();
    const { phone, password } = playerLoginSchema.parse(request.body);
    const user = await data.users.findOne({ phone, role: "player" });
    if (
      !user ||
      user.disabled ||
      !(await checkPassword(password, user.passwordHash))
    )
      throw new ApiError(401, "Invalid credentials.");
    response.json({
      token: await issueToken(user),
      refreshToken: await issueRefreshToken(user),
      user: {
        id: user._id,
        name: user.name ?? "",
        phone,
        balancePaise: user.balancePaise,
      },
    });
  } catch (error) {
    handleError(error, response);
  }
});

app.post("/api/auth/refresh", async (request, response) => {
  try {
    const { refreshToken } = z
      .object({ refreshToken: z.string().trim().min(10).max(2048) })
      .parse(request.body);
    const verified = await verifyRefreshToken(
      refreshToken,
      (id) => data.users.findOne({ _id: id }),
      "player"
    );
    if (!verified.user || verified.status !== 200) {
      throw new ApiError(
        verified.status,
        verified.error ?? "Invalid or expired refresh token."
      );
    }
    const [token, nextRefreshToken] = await Promise.all([
      issueToken(verified.user),
      issueRefreshToken(verified.user),
    ]);
    response.json({
      token,
      refreshToken: nextRefreshToken,
    });
  } catch (error) {
    handleError(error, response);
  }
});

app.post("/api/admin/login", limitLogin, async (request, response) => {
  try {
    const { email, password } = credentialsSchema.parse(request.body);
    const user = await data.users.findOne({ email, role: "admin" });
    if (
      !user ||
      user.disabled ||
      !(await checkPassword(password, user.passwordHash))
    )
      throw new ApiError(401, "Invalid credentials.");
    response.cookie("admin_token", await issueToken(user), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/api",
      maxAge: 12 * 60 * 60 * 1000,
    });
    response.json({ email: user.email });
  } catch (error) {
    handleError(error, response);
  }
});

app.post("/api/admin/logout", (_request, response) => {
  response.clearCookie("admin_token", { path: "/api" });
  response.status(204).end();
});

app.get("/api/markets", async (_request, response) => {
  try {
    const markets = await data.markets
      .find({ active: true })
      .sort({ openTime: 1 })
      .toArray();
    const today = new Date();
    const rows = await Promise.all(
      markets.map(async (market) => {
        const date = marketDate(today, market);
        const day = await data.days.findOne({ marketId: market._id, date });
        const recent = await data.days
          .find({
            marketId: market._id,
            cancelled: false,
          })
          .sort({ date: -1 })
          .limit(60)
          .toArray();
        const line =
          day?.closePanna && day.openPanna
            ? buildFullResult(day.openPanna, day.closePanna).line
            : day?.openPanna
            ? buildOpenResult(day.openPanna).line
            : "***-**-***";
        return {
          id: market._id,
          name: market.name,
          openTime: market.openTime,
          closeTime: market.closeTime,
          timezone: market.timezone,
          openBidLastTime:
            market.openBidLastTime ??
            cutoffTime(market.openTime, market.cutoffMinutes),
          closeBidLastTime:
            market.closeBidLastTime ??
            cutoffTime(market.closeTime, market.cutoffMinutes),
          date,
          line,
          phase: bettingPhase(today, market, day),
          saturdayOpen: market.saturdayOpen !== false,
          sundayOpen: market.sundayOpen !== false,
          rateCard: market.rateCard,
          limits: market.limits,
          jodiChartUrl: market.jodiChartUrl ?? "",
          pannaChartUrl: market.pannaChartUrl ?? "",
          recentChart: recent
            .filter((row) => !row.cancelled && (row.openPanna || row.closePanna))
            .map((row) => ({
              date: row.date,
              result:
                row.openPanna && row.closePanna
                  ? buildFullResult(row.openPanna, row.closePanna).line
                  : row.openPanna
                  ? buildOpenResult(row.openPanna).line
                  : "***-**-***",
            })),
        };
      })
    );
    response.json(rows);
  } catch (error) {
    handleError(error, response);
  }
});

app.get("/api/markets/:id/chart", async (request, response) => {
  try {
    const marketId = new ObjectId(objectIdSchema.parse(request.params.id));
    const market = await data.markets.findOne({
      _id: marketId,
      deletedAt: { $exists: false },
    });
    if (!market) throw new ApiError(404, "Market not found.");
    const days = await data.days
      .find({ marketId, cancelled: false })
      .sort({ date: 1 })
      .limit(365)
      .toArray();
    const entries = days
      .filter((row) => row.openPanna || row.closePanna)
      .map((row) => ({
        date: row.date,
        result:
          row.openPanna && row.closePanna
            ? buildFullResult(row.openPanna, row.closePanna).line
            : row.openPanna
            ? buildOpenResult(row.openPanna).line
            : "***-**-***",
      }));
    response.json({ marketId: market._id, marketName: market.name, entries });
  } catch (error) {
    handleError(error, response);
  }
});

function cutoffTime(time: string, cutoffMinutes: number): string {
  const [hour, minute] = time.split(":").map(Number);
  const total = (hour * 60 + minute - cutoffMinutes + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(
    total % 60
  ).padStart(2, "0")}`;
}

app.get("/api/me", playerAuth, (_request, response) => {
  const user = currentUser(response);
  response.json({
    id: user._id,
    email: user.email,
    name: user.name ?? "",
    phone: user.phone ?? "",
    referralCode: user.referralCode ?? "",
    balancePaise: user.balancePaise,
    bankDetails: user.bankDetails ?? null,
  });
});

app.patch("/api/me/bank-details", playerAuth, async (request, response) => {
  try {
    const input = z
      .object({
        accountHolder: z.string().trim().max(120).optional(),
        bankName: z.string().trim().max(120).optional(),
        accountNumber: z.string().trim().max(40).optional(),
        ifscCode: z.string().trim().max(20).optional(),
        upiId: z.string().trim().max(120).optional(),
        upiName: z.string().trim().max(120).optional(),
      })
      .parse(request.body);
    const user = currentUser(response);
    const merged = {
      accountHolder: input.accountHolder ?? user.bankDetails?.accountHolder ?? "",
      bankName: input.bankName ?? user.bankDetails?.bankName ?? "",
      accountNumber: input.accountNumber ?? user.bankDetails?.accountNumber ?? "",
      ifscCode: (input.ifscCode ?? user.bankDetails?.ifscCode ?? "").toUpperCase(),
      upiId: input.upiId ?? user.bankDetails?.upiId ?? "",
      upiName: input.upiName ?? user.bankDetails?.upiName ?? "",
    };
    await data.users.updateOne(
      { _id: user._id },
      { $set: { bankDetails: merged } }
    );
    response.json(merged);
  } catch (error) {
    handleError(error, response);
  }
});

app.get("/api/me/withdrawals", playerAuth, async (_request, response) => {
  try {
    const rows = await data.withdrawalRequests
      .find({ userId: currentUser(response)._id })
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray();
    response.json(rows);
  } catch (error) {
    handleError(error, response);
  }
});

app.post("/api/me/withdrawals", playerAuth, async (request, response) => {
  try {
    await assertNotInMaintenance();
    const { amountRupees, method } = z
      .object({
        amountRupees: z.number().int().positive().max(10_000_000),
        method: z.enum(["bank", "upi"]),
      })
      .parse(request.body);
    const userId = currentUser(response)._id;
    const created = await createWithdrawalRequest(
      data,
      userId,
      amountRupees * 100,
      method
    );
    const updatedUser = await data.users.findOne({ _id: userId });
    response.status(201).json({
      ...created,
      balancePaise: updatedUser?.balancePaise,
    });
  } catch (error) {
    handleError(error, response);
  }
});

app.patch("/api/me", playerAuth, async (request, response) => {
  try {
    const input = z
      .object({
        name: z.string().trim().min(2).max(80),
        phone: z.string().regex(/^\d{10}$/),
      })
      .parse(request.body);
    await data.users.updateOne(
      { _id: currentUser(response)._id },
      { $set: input }
    );
    response.json({ ...input, email: currentUser(response).email });
  } catch (error) {
    handleError(error, response);
  }
});

app.post("/api/me/password", playerAuth, async (request, response) => {
  try {
    const input = z
      .object({
        currentPassword: z.string(),
        newPassword: z.string().min(8).max(128),
      })
      .parse(request.body);
    const user = currentUser(response);
    if (!(await checkPassword(input.currentPassword, user.passwordHash)))
      throw new ApiError(401, "Current password is incorrect.");
    const passwordHash = await hashPassword(input.newPassword);
    const updated = await data.users.findOneAndUpdate(
      { _id: user._id },
      { $set: { passwordHash }, $inc: { passwordVersion: 1 } },
      { returnDocument: "after" }
    );
    if (!updated) throw new ApiError(404, "User not found.");
    response.json({
      token: await issueToken(updated),
      refreshToken: await issueRefreshToken(updated),
    });
  } catch (error) {
    handleError(error, response);
  }
});

app.post("/api/me/fcm-token", playerAuth, async (request, response) => {
  try {
    const user = currentUser(response);
    const input = z
      .object({
        token: z.string().trim().min(10).max(512),
        platform: z.enum(["android", "ios"]).default("android"),
      })
      .parse(request.body);
    await registerFcmToken(data, user._id, input.token, input.platform);
    response.status(204).end();
  } catch (error) {
    handleError(error, response);
  }
});

app.delete("/api/me/fcm-token", playerAuth, async (request, response) => {
  try {
    const input = z
      .object({
        token: z.string().trim().min(10).max(512),
      })
      .parse(request.body);
    await removeFcmToken(data, input.token);
    response.status(204).end();
  } catch (error) {
    handleError(error, response);
  }
});

app.post("/api/bets", playerAuth, async (request, response) => {
  try {
    await assertNotInMaintenance();
    const body = z
      .object({ marketId: objectIdSchema, request: betRequestSchema })
      .parse(request.body);
    const [bet] = await placeBets(
      data,
      currentUser(response),
      new ObjectId(body.marketId),
      [body.request]
    );
    response.status(201).json(bet);
  } catch (error) {
    handleError(error, response);
  }
});

app.post("/api/bets/batch", playerAuth, async (request, response) => {
  try {
    await assertNotInMaintenance();
    const body = z
      .object({
        marketId: objectIdSchema,
        requestId: z.string().min(12).max(100),
        requests: z.array(betRequestSchema).min(1).max(250),
      })
      .parse(request.body);
    response
      .status(201)
      .json(
        await placeBets(
          data,
          currentUser(response),
          new ObjectId(body.marketId),
          body.requests,
          body.requestId
        )
      );
  } catch (error) {
    handleError(error, response);
  }
});

app.get("/api/me/bets", playerAuth, async (request, response) => {
  try {
    const userId = currentUser(response)._id;
    const isPaginated =
      request.query.page !== undefined || request.query.limit !== undefined;
    const page = Math.max(
      1,
      Math.min(100000, Number(request.query.page) || 1)
    );
    const limit = Math.max(
      1,
      Math.min(200, Number(request.query.limit) || 50)
    );
    const skip = (page - 1) * limit;

    const [bets, total] = await Promise.all([
      isPaginated
        ? data.bets
            .find({ userId })
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .toArray()
        : data.bets.find({ userId }).sort({ createdAt: -1 }).toArray(),
      isPaginated ? data.bets.countDocuments({ userId }) : Promise.resolve(0),
    ]);

    const marketIds = [
      ...new Set(bets.map((bet) => bet.marketId.toHexString())),
    ]
      .filter((id) => ObjectId.isValid(id))
      .map((id) => new ObjectId(id));
    const markets =
      marketIds.length > 0
        ? await data.markets.find({ _id: { $in: marketIds } }).toArray()
        : [];
    const marketNameById = new Map(
      markets.map((market) => [market._id.toHexString(), market.name])
    );
    const items = bets.map((bet) => ({
      ...bet,
      marketName: marketNameById.get(bet.marketId.toHexString()) ?? "Market",
    }));

    if (isPaginated) {
      response.json({
        items,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        hasMore: skip + items.length < total,
      });
      return;
    }

    response.json(items);
  } catch (error) {
    handleError(error, response);
  }
});

app.get("/api/me/passbook", playerAuth, async (_request, response) => {
  try {
    const userId = currentUser(response)._id;
    const entries = await data.entries
      .find({ userId })
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray();
    if (entries.some((entry) => !entry.particulars)) {
      const [markets, batches, userBets, withdrawals] = await Promise.all([
        data.markets.find({}).toArray(),
        data.batches.find({ userId }).sort({ createdAt: -1 }).limit(200).toArray(),
        data.bets.find({ userId }).sort({ createdAt: -1 }).limit(250).toArray(),
        data.withdrawalRequests
          .find({ userId })
          .sort({ createdAt: -1 })
          .limit(100)
          .toArray(),
      ]);
      const context = {
        marketNames: new Map(markets.map((m) => [m._id.toHexString(), m.name])),
        marketTimezones: new Map(
          markets.map((m) => [m._id.toHexString(), m.timezone])
        ),
        betIdsByBatchId: new Map(
          batches.map((b) => [
            b._id.toHexString(),
            b.betIds.map((id) => id.toHexString()),
          ])
        ),
        betsById: new Map(userBets.map((b) => [b._id.toHexString(), b])),
        allUserBets: userBets,
        withdrawalsById: new Map(
          withdrawals.map((w) => [w._id.toHexString(), w])
        ),
      };
      response.json(
        entries.map((entry) => ({
          ...entry,
          particulars: resolveEntryParticulars(entry, context),
        }))
      );
      return;
    }
    response.json(entries);
  } catch (error) {
    handleError(error, response);
  }
});

app.post("/api/me/payments/pay0", playerAuth, async (request, response) => {
  try {
    await assertNotInMaintenance();
    const { amountRupees } = z
      .object({ amountRupees: z.number().int().positive().max(1_000_000) })
      .parse(request.body);
    const payment = await createPay0Payment(
      data,
      currentUser(response),
      amountRupees * 100
    );
    response.status(201).json(payment);
  } catch (error) {
    handleError(error, response);
  }
});

app.get(
  "/api/me/payments/pay0/:orderId",
  playerAuth,
  async (request, response) => {
    try {
      const orderId = z.string().min(12).max(64).parse(request.params.orderId);
      response.json(
        await reconcileUserPayment(
          data,
          currentUser(response)._id,
          orderId
        )
      );
    } catch (error) {
      handleError(error, response);
    }
  }
);

app.post("/api/payments/pay0/webhook", async (request, response) => {
  const parsed = z
    .object({
      order_id: z
        .string()
        .min(12)
        .max(64)
        .regex(/^[A-Za-z0-9_-]+$/),
      status: z.string().min(1).max(32),
      hash: z.string().regex(/^[\da-f]{64}$/i),
    })
    .safeParse(request.body);
  if (!parsed.success) {
    response.status(400).send("Invalid webhook.");
    return;
  }
  try {
    if (
      !verifyPay0WebhookSignature(parsed.data.order_id, parsed.data.hash)
    ) {
      response.status(403).send("Invalid signature.");
      return;
    }
    const payment = await reconcilePay0Payment(data, parsed.data.order_id);
    if (
      parsed.data.status.toUpperCase() === "SUCCESS" &&
      payment.status !== "paid"
    ) {
      response.status(503).send("Payment status is still being reconciled.");
      return;
    }
    response.status(200).send("OK");
  } catch (error) {
    console.error("Pay0 webhook reconciliation failed:", error);
    response.status(error instanceof ApiError ? error.status : 503).send(
      error instanceof ApiError && error.status < 500
        ? error.message
        : "Verification failed."
    );
  }
});

app.get("/api/payments/pay0/redirect", async (request, response) => {
  try {
    const orderId = z
      .string()
      .min(12)
      .max(64)
      .regex(/^[A-Za-z0-9_-]+$/)
      .parse(request.query.order_id);
    const payment = await reconcilePay0Payment(data, orderId);
    const scheme = (process.env.MOBILE_DEEP_LINK_SCHEME ?? "royalclubmatka")
      .trim();
    if (!/^[a-z][a-z0-9+.-]*$/i.test(scheme))
      throw new ApiError(503, "Mobile redirect is not configured.");
    response.redirect(
      `${scheme}://payment/result?order_id=${encodeURIComponent(orderId)}&status=${payment.status}`
    );
  } catch (error) {
    handleError(error, response);
  }
});

app.get("/api/admin/session", adminAuth, (_request, response) => {
  const user = currentUser(response);
  response.json({
    email: user.email,
    name: user.name ?? "",
    permissions: user.adminPermissions ?? [...ADMIN_PERMISSIONS],
  });
});

app.get("/api/admin/dashboard", adminAuth, requireAdminPermission("dashboard"), async (_request, response) => {
  try {
    const [[financialRows], users, markets, bets, results] = await Promise.all([
      sqlPool.execute<RowDataPacket[]>(
        `SELECT
          COALESCE((SELECT COUNT(*) FROM users WHERE role = 'player' AND DATE(CONVERT_TZ(created_at, '+00:00', '+05:30')) = DATE(CONVERT_TZ(NOW(), '+00:00', '+05:30'))), 0) AS today_users,
          COALESCE((SELECT SUM(total_stake_paise) FROM bets WHERE DATE(CONVERT_TZ(created_at, '+00:00', '+05:30')) = DATE(CONVERT_TZ(NOW(), '+00:00', '+05:30'))), 0) AS today_bid_paise,
            COALESCE((SELECT SUM(amount_paise) FROM wallet_entries WHERE kind = 'adjustment' AND amount_paise > 0 AND DATE(CONVERT_TZ(created_at, '+00:00', '+05:30')) = DATE(CONVERT_TZ(NOW(), '+00:00', '+05:30'))), 0) AS today_deposit_paise,
            COALESCE((SELECT SUM(amount_paise) FROM wallet_entries WHERE kind = 'adjustment' AND amount_paise > 0), 0) AS total_deposit_paise,
            COALESCE((SELECT -SUM(amount_paise) FROM wallet_entries WHERE kind = 'adjustment' AND amount_paise < 0 AND (reference_id NOT LIKE 'WD-%' OR EXISTS (SELECT 1 FROM withdrawal_requests wr WHERE wr.id = SUBSTRING(wallet_entries.reference_id, 4) AND wr.status = 'approved')) AND DATE(CONVERT_TZ(created_at, '+00:00', '+05:30')) = DATE(CONVERT_TZ(NOW(), '+00:00', '+05:30'))), 0) AS today_withdrawal_paise,
          COALESCE((SELECT SUM(balance_paise) FROM users WHERE role = 'player'), 0) AS wallet_balance_paise,
          COALESCE((SELECT SUM(amount_paise) FROM wallet_entries WHERE kind IN ('win', 'reversal')), 0) AS total_win_paise,
          COALESCE((SELECT SUM(amount_paise) FROM wallet_entries WHERE kind = 'adjustment' AND amount_paise > 0 AND reference_id NOT LIKE 'pay0:%'), 0) AS total_manual_added_paise,
          COALESCE((SELECT SUM(amount_paise) FROM wallet_entries WHERE kind = 'adjustment' AND amount_paise > 0 AND reference_id LIKE 'pay0:%'), 0) AS total_online_deposit_paise,
          COALESCE((SELECT -SUM(amount_paise) FROM wallet_entries WHERE kind = 'adjustment' AND amount_paise < 0 AND (reference_id NOT LIKE 'WD-%' OR EXISTS (SELECT 1 FROM withdrawal_requests wr WHERE wr.id = SUBSTRING(wallet_entries.reference_id, 4) AND wr.status = 'approved'))), 0) AS total_withdrawal_paise`
      ),
      data.users.countDocuments({ role: "player" }),
      data.markets.countDocuments({ deletedAt: { $exists: false } }),
      data.bets.countDocuments(),
      data.days.countDocuments({
        $or: [
          { openPanna: { $exists: true } },
          { closePanna: { $exists: true } },
        ],
      }),
    ]);
    const financials = financialRows[0] as RowDataPacket | undefined;
    response.json({
      users,
      todayUsers: Number(financials?.today_users ?? 0),
      markets,
      bets,
      results,
      todayBidPaise: Number(financials?.today_bid_paise ?? 0),
      todayDepositPaise: Number(financials?.today_deposit_paise ?? 0),
      totalDepositPaise: Number(financials?.total_deposit_paise ?? 0),
      todayWithdrawalPaise: Number(financials?.today_withdrawal_paise ?? 0),
      walletBalancePaise: Number(financials?.wallet_balance_paise ?? 0),
      totalWinPaise: Number(financials?.total_win_paise ?? 0),
      totalManualAddedPaise: Number(financials?.total_manual_added_paise ?? 0),
      totalOnlineDepositPaise: Number(financials?.total_online_deposit_paise ?? 0),
      totalWithdrawalPaise: Number(financials?.total_withdrawal_paise ?? 0),
    });
  } catch (error) {
    handleError(error, response);
  }
});

const BADGE_TABS = ["users", "deposits", "withdrawals"] as const;
type BadgeTab = (typeof BADGE_TABS)[number];

app.get("/api/admin/sidebar-badges", adminAuth, async (_request, response) => {
  try {
    const actor = currentUser(response);
    const permissions = actor.adminPermissions;
    const hasPerm = (perm: AdminPermission): boolean =>
      permissions === undefined ||
      permissions === null ||
      permissions.includes(perm);

    const [viewRows] = await sqlPool.execute<RowDataPacket[]>(
      "SELECT tab, last_seen_at FROM admin_sidebar_views WHERE admin_id = ?",
      [actor._id.toHexString()]
    );
    const seenByTab = new Map<string, Date>();
    for (const row of viewRows) {
      if (row.last_seen_at) {
        seenByTab.set(
          String(row.tab),
          row.last_seen_at instanceof Date
            ? row.last_seen_at
            : new Date(String(row.last_seen_at))
        );
      }
    }

    const countSince = async (tab: BadgeTab): Promise<number> => {
      const seenAt = seenByTab.get(tab);
      const todayCondition = (col: string): string =>
        `DATE(CONVERT_TZ(${col}, '+00:00', '+05:30')) = DATE(CONVERT_TZ(NOW(), '+00:00', '+05:30'))`;

      if (tab === "users") {
        if (!hasPerm("users")) return 0;
        const [rows] = await sqlPool.execute<RowDataPacket[]>(
          seenAt
            ? "SELECT COUNT(*) AS total FROM users WHERE role = 'player' AND created_at > ?"
            : `SELECT COUNT(*) AS total FROM users WHERE role = 'player' AND ${todayCondition("created_at")}`,
          seenAt ? [seenAt] : []
        );
        return Number(rows[0]?.total ?? 0);
      }
      if (tab === "deposits") {
        if (!hasPerm("transactions")) return 0;
        const [rows] = await sqlPool.execute<RowDataPacket[]>(
          seenAt
            ? "SELECT COUNT(*) AS total FROM wallet_entries e INNER JOIN users u ON u.id = e.user_id WHERE u.role = 'player' AND e.kind = 'adjustment' AND e.amount_paise > 0 AND e.created_at > ?"
            : `SELECT COUNT(*) AS total FROM wallet_entries e INNER JOIN users u ON u.id = e.user_id WHERE u.role = 'player' AND e.kind = 'adjustment' AND e.amount_paise > 0 AND ${todayCondition("e.created_at")}`,
          seenAt ? [seenAt] : []
        );
        return Number(rows[0]?.total ?? 0);
      }
      if (!hasPerm("transactions")) return 0;
      const [rows] = await sqlPool.execute<RowDataPacket[]>(
        seenAt
          ? "SELECT COUNT(*) AS total FROM withdrawal_requests w INNER JOIN users u ON u.id = w.user_id WHERE w.created_at > ?"
          : `SELECT COUNT(*) AS total FROM withdrawal_requests w INNER JOIN users u ON u.id = w.user_id WHERE ${todayCondition("w.created_at")}`,
        seenAt ? [seenAt] : []
      );
      return Number(rows[0]?.total ?? 0);
    };

    const [users, deposits, withdrawals] = await Promise.all([
      countSince("users"),
      countSince("deposits"),
      countSince("withdrawals"),
    ]);
    response.json({ users, deposits, withdrawals });
  } catch (error) {
    handleError(error, response);
  }
});

app.post("/api/admin/sidebar-badges/seen", adminAuth, async (request, response) => {
  try {
    const { tab } = z.object({ tab: z.enum(BADGE_TABS) }).parse(request.body);
    const adminId = currentUser(response)._id.toHexString();
    await sqlPool.execute(
      `INSERT INTO admin_sidebar_views (id, admin_id, tab, last_seen_at)
       VALUES (?, ?, ?, NOW(3))
       ON DUPLICATE KEY UPDATE last_seen_at = NOW(3)`,
      [new ObjectId().toHexString(), adminId, tab]
    );
    response.status(204).end();
  } catch (error) {
    handleError(error, response);
  }
});

app.get("/api/admin/dashboard/single-ank", adminAuth, requireAdminPermission("dashboard"), async (request, response) => {
  try {
    const query = z
      .object({
        marketId: objectIdSchema.optional(),
        side: z.enum(["open", "close"]).default("open"),
        date: dateSchema.optional(),
      })
      .parse(request.query);
    const date = query.date ?? indiaDate();
    const markets = await data.markets.find().sort({ openTime: 1 }).toArray();
    const selectedMarketId = query.marketId ?? markets[0]?._id.toHexString() ?? "";

    const anks = Array.from({ length: 10 }, (_, ank) => ({
      ank,
      totalBids: 0,
      amountPaise: 0,
    }));

    if (selectedMarketId) {
      const bets = await data.bets
        .find({ date, marketId: new ObjectId(selectedMarketId) })
        .toArray();
      for (const bet of bets) {
        for (const item of bet.slips) {
          if (item.status === "refunded") continue;
          if (item.slip.type === "single" && item.slip.side === query.side) {
            const bucket = anks[item.slip.ank];
            if (bucket) {
              bucket.totalBids += 1;
              bucket.amountPaise += item.stakePaise;
            }
          }
        }
      }
    }

    response.json({
      date,
      marketId: selectedMarketId,
      side: query.side,
      markets: markets.map((market) => ({
        _id: market._id.toHexString(),
        name: market.name,
      })),
      anks,
    });
  } catch (error) {
    handleError(error, response);
  }
});

function serializeBankDetails(details?: BankDetails | null): {
  accountHolder: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  upiId: string;
  upiName: string;
} {
  return {
    accountHolder: details?.accountHolder ?? "",
    bankName: details?.bankName ?? "",
    accountNumber: details?.accountNumber ?? "",
    ifscCode: details?.ifscCode ?? "",
    upiId: details?.upiId ?? "",
    upiName: details?.upiName ?? "",
  };
}

function buildPlayerFilterSql(
  query: {
    search?: string;
    status?: "all" | "active" | "blocked";
    registeredDate?: string;
  },
  prefix = ""
): { whereClause: string; params: Array<string | number> } {
  const conditions: string[] = [`${prefix}role = 'player'`];
  const params: Array<string | number> = [];

  if (query.status === "active") {
    conditions.push(`${prefix}disabled = FALSE`);
  } else if (query.status === "blocked") {
    conditions.push(`${prefix}disabled = TRUE`);
  }

  if (query.registeredDate) {
    conditions.push(
      `DATE(CONVERT_TZ(${prefix}created_at, '+00:00', '+05:30')) = ?`
    );
    params.push(query.registeredDate);
  }

  const trimmedSearch = query.search?.trim() ?? "";
  if (trimmedSearch) {
    const likePattern = `%${trimmedSearch.toLowerCase()}%`;
    conditions.push(
      `(LOWER(${prefix}id) LIKE ? OR LOWER(COALESCE(${prefix}name, '')) LIKE ? OR LOWER(COALESCE(${prefix}phone, '')) LIKE ?)`
    );
    params.push(likePattern, likePattern, likePattern);
  }

  return {
    whereClause: conditions.join(" AND "),
    params,
  };
}

const playerSortColumns = {
  createdAt: "u.created_at",
  balance: "u.balance_paise",
  totalGameAmount: "total_game_amount_paise",
  totalWon: "total_won_paise",
  totalWithdraw: "total_withdraw_paise",
  totalBonus: "total_bonus_paise",
} as const;

const playerQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  search: z.string().trim().max(100).optional(),
  status: z.enum(["all", "active", "blocked"]).default("all"),
  registeredDate: dateSchema.optional(),
  sortBy: z
    .enum([
      "createdAt",
      "balance",
      "totalGameAmount",
      "totalWon",
      "totalWithdraw",
      "totalBonus",
    ])
    .default("createdAt"),
  sortDir: z.enum(["asc", "desc"]).default("desc"),
});

app.get("/api/admin/users", adminAuth, requireAdminPermission("users"), async (request, response) => {
  try {
    const rawQuery = {
      page: request.query.page,
      search: typeof request.query.search === "string" && request.query.search.trim() ? request.query.search : undefined,
      status: request.query.status,
      registeredDate: typeof request.query.registeredDate === "string" && request.query.registeredDate.trim() ? request.query.registeredDate : undefined,
      sortBy: request.query.sortBy,
      sortDir: request.query.sortDir,
    };
    const query = playerQuerySchema.parse(rawQuery);
    const { whereClause, params } = buildPlayerFilterSql(query, "u.");
    const sortColumn = playerSortColumns[query.sortBy];
    const sortDirection = query.sortDir === "asc" ? "ASC" : "DESC";
    const pageSize = 25;
    const offset = (query.page - 1) * pageSize;

    const [[countRows], [userRows]] = await Promise.all([
      sqlPool.execute<RowDataPacket[]>(
        `SELECT COUNT(*) AS total FROM users u WHERE ${whereClause}`,
        params
      ),
      sqlPool.execute<RowDataPacket[]>(
        `SELECT
           u.id, u.email, u.name, u.phone, u.referral_code, u.disabled, u.balance_paise, u.created_at,
           COALESCE(b.total_game_paise, 0) AS total_game_amount_paise,
           COALESCE(w.total_won_paise, 0) AS total_won_paise,
           COALESCE(w.total_withdraw_paise, 0) AS total_withdraw_paise,
           COALESCE(w.total_bonus_paise, 0) AS total_bonus_paise
         FROM users u
         LEFT JOIN (
           SELECT user_id, SUM(total_stake_paise) AS total_game_paise
           FROM bets
           GROUP BY user_id
         ) b ON b.user_id = u.id
         LEFT JOIN (
           SELECT
             user_id,
             SUM(CASE WHEN kind IN ('win', 'reversal') THEN amount_paise ELSE 0 END) AS total_won_paise,
             SUM(CASE WHEN kind = 'adjustment' AND amount_paise < 0 AND (reference_id NOT LIKE 'WD-%' OR EXISTS (SELECT 1 FROM withdrawal_requests wr WHERE wr.id = SUBSTRING(wallet_entries.reference_id, 4) AND wr.status = 'approved')) THEN -amount_paise ELSE 0 END) AS total_withdraw_paise,
             SUM(CASE WHEN kind = 'adjustment' AND amount_paise > 0 AND (LOWER(reference_id) LIKE '%bonus%' OR LOWER(COALESCE(particulars, '')) LIKE '%bonus%') THEN amount_paise ELSE 0 END) AS total_bonus_paise
           FROM wallet_entries
           GROUP BY user_id
         ) w ON w.user_id = u.id
         WHERE ${whereClause}
         ORDER BY ${sortColumn} ${sortDirection}, u.created_at DESC
         LIMIT ${pageSize} OFFSET ${offset}`,
        params
      ),
    ]);

    response.json({
      users: userRows.map((row) => ({
        _id: String(row.id),
        email: row.email ? String(row.email) : undefined,
        name: row.name ? String(row.name) : undefined,
        phone: row.phone ? String(row.phone) : undefined,
        referralCode: row.referral_code ? String(row.referral_code) : undefined,
        disabled: Boolean(row.disabled),
        balancePaise: Number(row.balance_paise ?? 0),
        totalGameAmountPaise: Number(row.total_game_amount_paise ?? 0),
        totalWonPaise: Number(row.total_won_paise ?? 0),
        totalWithdrawPaise: Number(row.total_withdraw_paise ?? 0),
        totalBonusPaise: Number(row.total_bonus_paise ?? 0),
        createdAt: row.created_at,
      })),
      total: Number(countRows[0]?.total ?? 0),
      page: query.page,
      pageSize,
    });
  } catch (error) {
    handleError(error, response);
  }
});

app.get("/api/admin/users/withdraw-details", adminAuth, requireAdminPermission("users"), async (request, response) => {
  try {
    const rawQuery = {
      page: request.query.page,
      search: typeof request.query.search === "string" && request.query.search.trim() ? request.query.search : undefined,
      status: request.query.status,
      registeredDate: typeof request.query.registeredDate === "string" && request.query.registeredDate.trim() ? request.query.registeredDate : undefined,
    };
    const query = playerQuerySchema.parse(rawQuery);
    const { whereClause, params } = buildPlayerFilterSql(query);
    const hasDetailsCondition =
      "bank_details IS NOT NULL AND (COALESCE(JSON_UNQUOTE(JSON_EXTRACT(bank_details, '$.accountNumber')), '') <> '' OR COALESCE(JSON_UNQUOTE(JSON_EXTRACT(bank_details, '$.upiId')), '') <> '')";
    const fullWhere = `${whereClause} AND ${hasDetailsCondition}`;
    const pageSize = 25;
    const offset = (query.page - 1) * pageSize;

    const [[countRows], [rows]] = await Promise.all([
      sqlPool.execute<RowDataPacket[]>(
        `SELECT COUNT(*) AS total FROM users WHERE ${fullWhere}`,
        params
      ),
      sqlPool.execute<RowDataPacket[]>(
        `SELECT id, name, phone, email, disabled, created_at, bank_details
         FROM users
         WHERE ${fullWhere}
         ORDER BY created_at DESC
         LIMIT ${pageSize} OFFSET ${offset}`,
        params
      ),
    ]);

    response.json({
      rows: rows.map((row) => {
        const parsedDetails = (
          typeof row.bank_details === "string"
            ? JSON.parse(row.bank_details)
            : row.bank_details
        ) as BankDetails | undefined;
        return {
          _id: String(row.id),
          name: row.name ? String(row.name) : undefined,
          phone: row.phone ? String(row.phone) : undefined,
          email: row.email ? String(row.email) : undefined,
          disabled: Boolean(row.disabled),
          createdAt: row.created_at,
          bankDetails: serializeBankDetails(parsedDetails),
        };
      }),
      total: Number(countRows[0]?.total ?? 0),
      page: query.page,
      pageSize,
    });
  } catch (error) {
    handleError(error, response);
  }
});

app.patch("/api/admin/users/:id", adminAuth, requireAdminPermission("users.manage"), async (request, response) => {
  try {
    const id = objectIdSchema.parse(request.params.id);
    const input = z
      .object({
        disabled: z.boolean(),
        reason: z
          .string()
          .trim()
          .min(3, "Reason must be at least 3 characters.")
          .max(500),
      })
      .parse(request.body);

    const actor = currentUser(response);
    const targetId = new ObjectId(id);
    const actorName = actor.name
      ? `${actor.name} (${actor.email ?? actor._id.toHexString()})`
      : actor.email ?? actor._id.toHexString();

    const result = await client.withSession((session) =>
      session.withTransaction(async () => {
        const existing = await data.users.findOne(
          { _id: targetId, role: "player" },
          { session, lock: true }
        );
        if (!existing) throw new ApiError(404, "User not found.");
        if (existing.disabled === input.disabled) {
          throw new ApiError(
            409,
            input.disabled
              ? "Account is already blocked."
              : "Account is already active."
          );
        }

        const update = input.disabled
          ? { $set: { disabled: true }, $inc: { passwordVersion: 1 } }
          : { $set: { disabled: false } };

        const updatedUser = await data.users.findOneAndUpdate(
          { _id: targetId, role: "player" },
          update,
          {
            session,
            returnDocument: "after",
            projection: { passwordHash: 0, passwordVersion: 0 },
          }
        );
        if (!updatedUser) throw new ApiError(404, "User not found.");

        const statusLog = {
          _id: new ObjectId(),
          userId: targetId,
          action: (input.disabled ? "block" : "unblock") as "block" | "unblock",
          reason: input.reason,
          actorId: actor._id,
          actorName,
          createdAt: new Date(),
        };
        await data.userStatusLogs.insertOne(statusLog, { session });

        return { user: updatedUser, statusLog };
      })
    );

    response.json(result);
  } catch (error) {
    handleError(error, response);
  }
});

app.delete("/api/admin/users/:id", adminAuth, requireAdminPermission("users.manage"), async (request, response) => {
  try {
    const id = objectIdSchema.parse(request.params.id);
    const targetId = new ObjectId(id);
    let deletedPhone: string | undefined;
    await client.withSession((session) =>
      session.withTransaction(async () => {
        const existing = await data.users.findOne(
          { _id: targetId, role: "player" },
          { session, lock: true }
        );
        if (!existing) throw new ApiError(404, "User not found.");
        deletedPhone = existing.phone;

        const targetHex = targetId.toHexString();
        await session.connection.execute(
          "UPDATE users SET referred_by = NULL WHERE referred_by = ?",
          [targetHex]
        );
        const childTables = [
          "bet_batches",
          "bets",
          "wallet_entries",
          "payment_orders",
          "withdrawal_requests",
          "password_reset_challenges",
          "user_fcm_tokens",
          "user_status_logs",
        ] as const;
        for (const table of childTables) {
          await session.connection.execute(
            `DELETE FROM ${table} WHERE user_id = ?`,
            [targetHex]
          );
        }
        if (existing.phone) {
          await session.connection.execute(
            "DELETE FROM registration_challenges WHERE phone = ?",
            [existing.phone]
          );
        }
        await data.users.deleteOne({ _id: targetId, role: "player" }, { session });
      })
    );
    clearLoginAttempts(deletedPhone);
    response.status(204).end();
  } catch (error) {
    handleError(error, response);
  }
});

app.post(
  "/api/admin/users/:id/wallet",
  adminAuth,
  requireAdminPermission("users.wallet"),
  async (request, response) => {
    try {
      const id = objectIdSchema.parse(request.params.id);
      const input = z
        .object({
          amountPaise: z.number().int().safe(),
          referenceId: z.string().min(6).max(100),
        })
        .parse(request.body);
      const targetUserId = new ObjectId(id);
      await adjustWallet(
        data,
        targetUserId,
        input.amountPaise,
        input.referenceId
      );
      const formattedAmount = (Math.abs(input.amountPaise) / 100).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      if (input.amountPaise > 0) {
        await sendUserPushNotification(
          data,
          targetUserId,
          "Wallet Recharged 💰",
          `₹${formattedAmount} has been credited to your wallet. Ref: ${input.referenceId}`,
          {
            type: "wallet_recharge",
            amountPaise: String(input.amountPaise),
            referenceId: input.referenceId,
          }
        );
      } else if (input.amountPaise < 0) {
        await sendUserPushNotification(
          data,
          targetUserId,
          "Wallet Withdrawal 💸",
          `₹${formattedAmount} has been debited from your wallet. Ref: ${input.referenceId}`,
          {
            type: "wallet_withdraw",
            amountPaise: String(input.amountPaise),
            referenceId: input.referenceId,
          }
        );
      }
      response.status(204).end();
    } catch (error) {
      handleError(error, response);
    }
  }
);

app.get("/api/admin/markets", adminAuth, requireAnyAdminPermission(["markets", "results"]), async (_request, response) => {
  try {
    const markets = await data.markets
      .find({ deletedAt: { $exists: false } })
      .sort({ openTime: 1 })
      .toArray();
    const now = new Date();
    response.json(markets.map((market) => ({
      ...market,
      sessionDate: marketDate(now, market),
    })));
  } catch (error) {
    handleError(error, response);
  }
});

app.get("/api/admin/users/:id/profile", adminAuth, requireAdminPermission("users"), async (request, response) => {
  try {
    const userId = new ObjectId(objectIdSchema.parse(request.params.id));
    const user = await data.users.findOne(
      { _id: userId, role: "player" },
      { projection: { passwordHash: 0, passwordVersion: 0 } }
    );
    if (!user) throw new ApiError(404, "User not found.");

    const userHex = userId.toHexString();
    const [
      [statRows],
      statusHistory,
      paymentOrders,
      withdrawalRequests,
      bids,
      transactions,
      markets,
      referredByUser,
      referredUsers,
      referredCount,
    ] = await Promise.all([
      sqlPool.execute<RowDataPacket[]>(
        `SELECT
          COALESCE((SELECT SUM(total_stake_paise) FROM bets WHERE user_id = ? AND DATE(CONVERT_TZ(created_at, '+00:00', '+05:30')) = DATE(CONVERT_TZ(NOW(), '+00:00', '+05:30'))), 0) AS today_bid_paise,
          COALESCE((SELECT SUM(total_stake_paise) FROM bets WHERE user_id = ?), 0) AS total_bid_paise,
          COALESCE((SELECT SUM(amount_paise) FROM wallet_entries WHERE user_id = ? AND kind IN ('win', 'reversal')), 0) AS total_win_paise,
          COALESCE((SELECT SUM(amount_paise) FROM wallet_entries WHERE user_id = ? AND kind = 'adjustment' AND amount_paise > 0), 0) AS deposits_paise,
          COALESCE((SELECT -SUM(amount_paise) FROM wallet_entries WHERE user_id = ? AND kind = 'adjustment' AND amount_paise < 0 AND (reference_id NOT LIKE 'WD-%' OR EXISTS (SELECT 1 FROM withdrawal_requests wr WHERE wr.id = SUBSTRING(wallet_entries.reference_id, 4) AND wr.status = 'approved'))), 0) AS withdrawals_paise`,
        [userHex, userHex, userHex, userHex, userHex]
      ),
      data.userStatusLogs
        .find({ userId })
        .sort({ createdAt: -1 })
        .limit(50)
        .toArray(),
      data.paymentOrders
        .find({ userId })
        .sort({ createdAt: -1 })
        .limit(100)
        .toArray(),
      data.withdrawalRequests
        .find({ userId })
        .sort({ createdAt: -1 })
        .limit(100)
        .toArray(),
      data.bets
        .find({ userId })
        .sort({ createdAt: -1 })
        .limit(200)
        .toArray(),
      data.entries
        .find({ userId })
        .sort({ createdAt: -1 })
        .limit(200)
        .toArray(),
      data.markets.find().toArray(),
      user.referredBy
        ? data.users.findOne(
            { _id: user.referredBy },
            { projection: { passwordHash: 0, passwordVersion: 0 } }
          )
        : Promise.resolve(null),
      data.users
        .find(
          { referredBy: userId, role: "player" },
          { projection: { passwordHash: 0, passwordVersion: 0 } }
        )
        .sort({ createdAt: -1 })
        .limit(50)
        .toArray(),
      data.users.countDocuments({ referredBy: userId, role: "player" }),
    ]);

    const marketById = new Map(
      markets.map((market) => [market._id.toHexString(), market.name])
    );

    const stats = statRows[0];
    response.json({
      user: {
        _id: user._id.toHexString(),
        name: user.name,
        email: user.email,
        phone: user.phone,
        referralCode: user.referralCode,
        disabled: user.disabled,
        balancePaise: user.balancePaise,
        createdAt: user.createdAt,
      },
      statusHistory: statusHistory.map((log) => ({
        _id: log._id.toHexString(),
        action: log.action,
        reason: log.reason,
        actorName: log.actorName,
        createdAt: log.createdAt,
      })),
      paymentInfo: {
        savedDetails: serializeBankDetails(user.bankDetails),
        paymentOrders: paymentOrders.map((order) => ({
          _id: order._id.toHexString(),
          providerOrderId: order.providerOrderId,
          amountPaise: order.amountPaise,
          status: order.status,
          createdAt: order.createdAt,
        })),
      },
      referral: {
        referralCode: user.referralCode ?? null,
        referredBy: referredByUser
          ? {
              _id: referredByUser._id.toHexString(),
              name: referredByUser.name,
              phone: referredByUser.phone,
            }
          : null,
        referredCount,
        referredUsers: referredUsers.map((refUser) => ({
          _id: refUser._id.toHexString(),
          name: refUser.name,
          phone: refUser.phone,
          disabled: refUser.disabled,
          createdAt: refUser.createdAt,
        })),
      },
      stats: {
        todayBidPaise: Number(stats?.today_bid_paise ?? 0),
        totalBidPaise: Number(stats?.total_bid_paise ?? 0),
        totalWinPaise: Number(stats?.total_win_paise ?? 0),
        depositsPaise: Number(stats?.deposits_paise ?? 0),
        withdrawalsPaise: Number(stats?.withdrawals_paise ?? 0),
      },
      withdrawalRequests: withdrawalRequests.map((item) => ({
        _id: item._id.toHexString(),
        amountPaise: item.amountPaise,
        method: item.method,
        paymentDetails: serializeBankDetails(item.paymentDetails),
        status: item.status,
        adminNote: item.adminNote ?? "",
        reviewedAt: item.reviewedAt,
        createdAt: item.createdAt,
      })),
      bids: bids.map((bet) => {
        const winningPaise = bet.slips.reduce(
          (sum, slip) => sum + Number(slip.winningPaise ?? 0),
          0
        );
        const statuses = new Set(bet.slips.map((slip) => slip.status));
        const status = statuses.has("won")
          ? "won"
          : statuses.has("pending")
          ? "pending"
          : statuses.has("refunded") && statuses.size === 1
          ? "refunded"
          : "lost";
        return {
          _id: bet._id.toHexString(),
          marketName:
            marketById.get(bet.marketId.toHexString()) ??
            bet.marketId.toHexString(),
          date: bet.date,
          game: bet.request.game,
          slipsCount: bet.slips.length,
          totalStakePaise: bet.totalStakePaise,
          winningPaise,
          status,
          createdAt: bet.createdAt,
        };
      }),
      transactions: transactions.map((entry) => ({
        _id: entry._id.toHexString(),
        amountPaise: entry.amountPaise,
        balanceAfterPaise: entry.balanceAfterPaise,
        kind: entry.kind,
        direction: entry.amountPaise >= 0 ? "credit" : "debit",
        referenceId: entry.referenceId,
        particulars: entry.particulars ?? "",
        createdAt: entry.createdAt,
      })),
    });
  } catch (error) {
    handleError(error, response);
  }
});

app.get("/api/admin/users/:id/report", adminAuth, requireAdminPermission("users"), async (request, response) => {
  try {
    const userId = new ObjectId(objectIdSchema.parse(request.params.id));
    const user = await data.users.findOne({ _id: userId, role: "player" }, { projection: { passwordHash: 0 } });
    if (!user) throw new ApiError(404, "User not found.");
    const [rows] = await sqlPool.execute<RowDataPacket[]>(
      `SELECT
        COALESCE((SELECT SUM(total_stake_paise) FROM bets WHERE user_id = ? AND DATE(CONVERT_TZ(created_at, '+00:00', '+05:30')) = DATE(CONVERT_TZ(NOW(), '+00:00', '+05:30'))), 0) AS today_bid_paise,
        COALESCE((SELECT SUM(amount_paise) FROM wallet_entries WHERE user_id = ? AND kind = 'adjustment' AND amount_paise > 0), 0) AS deposits_paise,
        COALESCE((SELECT -SUM(amount_paise) FROM wallet_entries WHERE user_id = ? AND kind = 'adjustment' AND amount_paise < 0 AND (reference_id NOT LIKE 'WD-%' OR EXISTS (SELECT 1 FROM withdrawal_requests wr WHERE wr.id = SUBSTRING(wallet_entries.reference_id, 4) AND wr.status = 'approved'))), 0) AS withdrawals_paise`,
      [userId.toHexString(), userId.toHexString(), userId.toHexString()]
    );
    response.json({
      user,
      todayBidPaise: Number(rows[0]?.today_bid_paise ?? 0),
      depositsPaise: Number(rows[0]?.deposits_paise ?? 0),
      withdrawalsPaise: Number(rows[0]?.withdrawals_paise ?? 0),
    });
  } catch (error) {
    handleError(error, response);
  }
});

const rate = z.object({
  numerator: z.number().int().positive().safe(),
  denominator: z.number().int().positive().safe(),
});
const hhmmSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const marketSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]{2,50}$/),
  name: z.string().min(2).max(80),
  openTime: hhmmSchema,
  closeTime: hhmmSchema,
  openBidLastTime: hhmmSchema.optional(),
  closeBidLastTime: hhmmSchema.optional(),
  timezone: z.string().default("Asia/Kolkata"),
  cutoffMinutes: z.number().int().min(0).max(120).default(10),
  active: z.boolean().default(true),
  saturdayOpen: z.boolean().default(true),
  sundayOpen: z.boolean().default(true),
  jodiChartUrl: z.string().max(500).optional(),
  pannaChartUrl: z.string().max(500).optional(),
  rateCard: z
    .object({
      single: rate,
      jodi: rate,
      sp: rate,
      dp: rate,
      tp: rate,
      halfSangam: rate,
      fullSangam: rate,
    })
    .default(DEFAULT_RATE_CARD),
  limits: z
    .object({
      minPaise: z.number().int().positive().safe(),
      maxPaise: z.number().int().positive().safe(),
    })
    .default(DEFAULT_STAKE_LIMITS),
});

function toMinutes(time: string): number {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
}

function validateMarketBidTimes(
  openTime: string,
  closeTime: string,
  openBidLastTime: string,
  closeBidLastTime: string
): void {
  const open = toMinutes(openTime);
  const close = toMinutes(closeTime);
  const rawOpenBid = toMinutes(openBidLastTime);
  const rawCloseBid = toMinutes(closeBidLastTime);
  const isOvernight = close <= open;

  if (rawOpenBid > open && open >= 120) {
    throw new ApiError(400, "Open bid last time cannot be after open time.");
  }
  const openCutoff = rawOpenBid > open ? rawOpenBid - 1440 : rawOpenBid;
  const closeEnd = isOvernight ? close + 1440 : close;
  const closeCutoff =
    isOvernight && rawCloseBid <= close ? rawCloseBid + 1440 : rawCloseBid;

  if (closeCutoff > closeEnd) {
    throw new ApiError(400, "Close bid last time cannot be after close time.");
  }
  if (openCutoff >= closeCutoff) {
    throw new ApiError(
      400,
      "Open bid last time must be before close bid last time."
    );
  }
}

app.post("/api/admin/markets", adminAuth, requireAdminPermission("markets"), async (request, response) => {
  try {
    const input = marketSchema.parse(request.body);
    new Intl.DateTimeFormat("en", { timeZone: input.timezone });
    if (input.limits.minPaise > input.limits.maxPaise)
      throw new ApiError(400, "Invalid stake limits.");
    const openBidLastTime =
      input.openBidLastTime ?? cutoffTime(input.openTime, input.cutoffMinutes);
    const closeBidLastTime =
      input.closeBidLastTime ?? cutoffTime(input.closeTime, input.cutoffMinutes);
    validateMarketBidTimes(
      input.openTime,
      input.closeTime,
      openBidLastTime,
      closeBidLastTime
    );
    const market = {
      _id: new ObjectId(),
      ...input,
      openBidLastTime,
      closeBidLastTime,
    };
    await data.markets.insertOne(market);
    response.status(201).json(market);
  } catch (error) {
    handleError(error, response);
  }
});

app.patch("/api/admin/markets/:id", adminAuth, requireAdminPermission("markets"), async (request, response) => {
  try {
    const id = objectIdSchema.parse(request.params.id);
    const input = marketSchema.partial().parse(request.body);
    if (input.timezone)
      new Intl.DateTimeFormat("en", { timeZone: input.timezone });
    if (input.limits && input.limits.minPaise > input.limits.maxPaise)
      throw new ApiError(400, "Invalid stake limits.");
    const marketId = new ObjectId(id);
    const current = await data.markets.findOne({
      _id: marketId,
      deletedAt: { $exists: false },
    });
    if (!current) throw new ApiError(404, "Market not found.");
    const nextOpenTime = input.openTime ?? current.openTime;
    const nextCloseTime = input.closeTime ?? current.closeTime;
    const nextOpenBidLastTime =
      input.openBidLastTime ??
      current.openBidLastTime ??
      cutoffTime(nextOpenTime, input.cutoffMinutes ?? current.cutoffMinutes);
    const nextCloseBidLastTime =
      input.closeBidLastTime ??
      current.closeBidLastTime ??
      cutoffTime(nextCloseTime, input.cutoffMinutes ?? current.cutoffMinutes);
    validateMarketBidTimes(
      nextOpenTime,
      nextCloseTime,
      nextOpenBidLastTime,
      nextCloseBidLastTime
    );
    if (input.active === false)
      await cancelMarketDay(data, marketId, marketDate(new Date(), current));
    const market = await data.markets.findOneAndUpdate(
      { _id: marketId, deletedAt: { $exists: false } },
      { $set: input },
      { returnDocument: "after" }
    );
    if (!market) throw new ApiError(404, "Market not found.");
    response.json(market);
  } catch (error) {
    handleError(error, response);
  }
});

app.delete("/api/admin/markets/:id", adminAuth, requireAdminPermission("markets"), async (request, response) => {
  try {
    const id = new ObjectId(objectIdSchema.parse(request.params.id));
    await deleteMarketRecord(data, id);
    response.status(204).end();
  } catch (error) {
    handleError(error, response);
  }
});

app.post("/api/admin/results/declare", adminAuth, requireAdminPermission("results"), async (request, response) => {
  try {
    const input = z
      .object({
        marketId: objectIdSchema,
        date: dateSchema,
        side: z.enum(["open", "close"]),
        panna: z.string().regex(/^\d{3}$/),
      })
      .parse(request.body);
    const marketObjectId = new ObjectId(input.marketId);
    const result = await declareResult(
      data,
      marketObjectId,
      input.date,
      input.side,
      input.panna
    );
    const market = await data.markets.findOne({ _id: marketObjectId });
    const marketName = market?.name ?? "Market";
    const digit = (Number(input.panna[0]) + Number(input.panna[1]) + Number(input.panna[2])) % 10;
    const { title: notificationTitle, body: notificationBody } =
      formatResultDeclarationNotification(marketName, result.line, input.panna, digit);
    if (!result.noop) {
      await sendTopicPushNotification("results", notificationTitle, notificationBody, {
        type: "result_declared",
        marketId: input.marketId,
        side: input.side,
        panna: input.panna,
        digit: String(digit),
        resultLine: result.line,
        date: input.date,
      });
    }
    response.json(result);
  } catch (error) {
    handleError(error, response);
  }
});

app.post("/api/admin/results/reverse", adminAuth, requireAdminPermission("results"), async (request, response) => {
  try {
    const input = z
      .object({
        marketId: objectIdSchema,
        date: dateSchema,
        side: z.enum(["open", "close"]),
      })
      .parse(request.body);
    response.json({
      debitedPaise: await reverseResult(
        data,
        new ObjectId(input.marketId),
        input.date,
        input.side
      ),
    });
  } catch (error) {
    handleError(error, response);
  }
});

app.get("/api/admin/results/winners-preview", adminAuth, requireAdminPermission("results"), async (request, response) => {
  try {
    const query = z
      .object({
        marketId: objectIdSchema,
        date: dateSchema,
        side: z.enum(["open", "close"]).optional(),
        panna: z.string().regex(/^\d{3}$/).optional(),
      })
      .refine((value) => (value.side === undefined) === (value.panna === undefined), {
        message: "Side and panna must be provided together.",
      })
      .parse(request.query);
    const marketId = new ObjectId(query.marketId);
    const bets = await data.bets
      .find({ marketId, date: query.date })
      .sort({ createdAt: -1 })
      .toArray();
    const previewDay = query.side && query.panna
      ? await data.days.findOne({ marketId, date: query.date })
      : null;
    const previewBets = query.side && query.panna
      ? previewResultBets(
          bets,
          previewDay,
          query.side,
          query.panna
        )
      : bets;
    const totalBiddingPaise = bets.reduce(
      (total, bet) =>
        total +
        bet.slips.reduce(
          (slipTotal, slip) =>
            slipTotal + (slip.status === "refunded" ? 0 : slip.stakePaise),
          0
        ),
      0
    );
    const totalWinningPaise = previewBets.reduce(
      (total, bet) =>
        total +
        bet.slips.reduce((slipTotal, slip) => slipTotal + slip.winningPaise, 0),
      0
    );

    response.json({
      totalBiddingPaise,
      totalWinningPaise,
      winners: await buildWinnerRows(previewBets),
      ...(query.side && { requiresOpenPanna: query.side === "close" && !previewDay?.openPanna }),
    });
  } catch (error) {
    handleError(error, response);
  }
});

app.post("/api/admin/results/cancel", adminAuth, requireAdminPermission("results"), async (request, response) => {
  try {
    const input = z
      .object({ marketId: objectIdSchema, date: dateSchema })
      .parse(request.body);
    response.json({
      refundedPaise: await cancelMarketDay(
        data,
        new ObjectId(input.marketId),
        input.date
      ),
    });
  } catch (error) {
    handleError(error, response);
  }
});

const CHART_ANK_ORDER = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0] as const;

function buildPanaChartTable(
  kind: "sp" | "dp" | "tp",
  amountsByPanna: ReadonlyMap<string, number>
): Array<{
  cells: Array<{ panna: string; amountPaise: number }>;
  totalPaise: number;
}> {
  const buckets = new Map<number, string[]>();
  for (const digit of CHART_ANK_ORDER) buckets.set(digit, []);
  for (const panna of ALL_PANNAS) {
    if (classifyPanna(panna) !== kind) continue;
    buckets.get(ankOf(panna))?.push(panna);
  }
  const rowCount = Math.max(
    ...CHART_ANK_ORDER.map((digit) => buckets.get(digit)?.length ?? 0),
    0
  );
  const rows: Array<{
    cells: Array<{ panna: string; amountPaise: number }>;
    totalPaise: number;
  }> = [];
  for (let rowIndex = 0; rowIndex < rowCount; rowIndex += 1) {
    const cells: Array<{ panna: string; amountPaise: number }> = [];
    let totalPaise = 0;
    for (const digit of CHART_ANK_ORDER) {
      const panna = buckets.get(digit)?.[rowIndex] ?? "";
      const amountPaise = panna ? amountsByPanna.get(panna) ?? 0 : 0;
      totalPaise += amountPaise;
      cells.push({ panna, amountPaise });
    }
    rows.push({ cells, totalPaise });
  }
  return rows;
}

function formatSlipDisplay(slip: Slip): {
  session: string;
  numberLabel: string;
  editable: boolean;
  editValue: string;
  editHint?: string;
} {
  switch (slip.type) {
    case "single":
      return {
        session: slip.side,
        numberLabel: `${slip.ank} (Single Digit)`,
        editable: true,
        editValue: String(slip.ank),
      };
    case "jodi":
      return {
        session: "",
        numberLabel: `${slip.jodi} (Jodi Digit)`,
        editable: true,
        editValue: slip.jodi,
      };
    case "panna": {
      const kind = classifyPanna(slip.panna);
      const kindLabel =
        kind === "sp" ? "Single Pana" : kind === "dp" ? "Double Pana" : "Triple Pana";
      return {
        session: slip.side,
        numberLabel: `${slip.panna} (${kindLabel})`,
        editable: true,
        editValue: slip.panna,
      };
    }
    case "halfSangam":
      return {
        session: "",
        numberLabel:
          slip.variant === "openAnkClosePanna"
            ? `${slip.ank}${slip.panna} (Half Sangam A)`
            : `${slip.panna}${slip.ank} (Half Sangam B)`,
        editable: true,
        editValue:
          slip.variant === "openAnkClosePanna"
            ? `${slip.ank}${slip.panna}`
            : `${slip.panna}${slip.ank}`,
        editHint:
          slip.variant === "openAnkClosePanna"
            ? "Enter the open digit followed by the 3-digit close panna."
            : "Enter the 3-digit open panna followed by the close digit.",
      };
    case "fullSangam":
      return {
        session: "",
        numberLabel: `${slip.openPanna}${slip.closePanna} (Full Sangam)`,
        editable: true,
        editValue: `${slip.openPanna}${slip.closePanna}`,
        editHint: "Enter the 3-digit open panna followed by the 3-digit close panna.",
      };
  }
}

async function buildWinnerRows(bets: Bet[]) {
  const winningBets = bets.filter((bet) =>
    bet.slips.some((slip) => slip.winningPaise > 0)
  );
  const userIds = [...new Set(winningBets.map((bet) => bet.userId.toHexString()))];
  const marketIds = [...new Set(winningBets.map((bet) => bet.marketId.toHexString()))];
  const [users, markets] = await Promise.all([
    userIds.length
      ? data.users.find({ _id: { $in: userIds.map((id) => new ObjectId(id)) } }).toArray()
      : Promise.resolve([]),
    marketIds.length
      ? data.markets.find({ _id: { $in: marketIds.map((id) => new ObjectId(id)) } }).toArray()
      : Promise.resolve([]),
  ]);
  const usersById = new Map(users.map((user) => [user._id.toHexString(), user]));
  const marketsById = new Map(markets.map((market) => [market._id.toHexString(), market]));

  return winningBets.flatMap((bet) => {
    const betHex = bet._id.toHexString();
    const player = usersById.get(bet.userId.toHexString());
    const userName = player?.name ?? player?.email ?? "Player";
    const userPhone = player?.phone ?? "";
    const marketName = marketsById.get(bet.marketId.toHexString())?.name ?? "Market";
    return bet.slips
      .map((slip, index) => ({ slip, index }))
      .filter(({ slip }) => slip.winningPaise > 0)
      .map(({ slip, index }) => {
        const info = formatSlipDisplay(slip.slip);
        return {
          _id: `${betHex}-${index + 1}`,
          displayId: `${betHex.slice(-6).toUpperCase()}-${index + 1}`,
          userId: bet.userId,
          userName,
          userPhone,
          marketName,
          session: info.session || "null",
          amountPaise: slip.stakePaise,
          numberLabel: info.numberLabel,
          date: bet.date,
          winningPaise: slip.winningPaise,
          createdAt: bet.createdAt,
        };
      });
  });
}

app.get(
  "/api/admin/market/chart",
  adminAuth,
  requireAdminPermission("market.chart"),
  async (request, response) => {
    try {
      const query = z
        .object({
          date: dateSchema.optional(),
          marketId: objectIdSchema.optional(),
          session: z.enum(["all", "open", "close"]).default("all"),
        })
        .parse({
          date:
            typeof request.query.date === "string" && request.query.date.trim()
              ? request.query.date.trim()
              : undefined,
          marketId:
            typeof request.query.marketId === "string" && request.query.marketId.trim()
              ? request.query.marketId.trim()
              : undefined,
          session: request.query.session,
        });

      const date = query.date ?? indiaDate();
      const filter: Record<string, unknown> = { date };
      if (query.marketId) filter.marketId = new ObjectId(query.marketId);

      const [markets, bets] = await Promise.all([
        data.markets.find().sort({ openTime: 1 }).toArray(),
        data.bets.find(filter).toArray(),
      ]);

      const amountsByPanna = new Map<string, number>();
      for (const bet of bets) {
        for (const item of bet.slips) {
          if (item.status === "refunded") continue;
          if (item.slip.type !== "panna") continue;
          if (query.session !== "all" && item.slip.side !== query.session) continue;
          amountsByPanna.set(
            item.slip.panna,
            (amountsByPanna.get(item.slip.panna) ?? 0) + item.stakePaise
          );
        }
      }

      response.json({
        date,
        marketId: query.marketId ?? "",
        session: query.session,
        markets: markets.map((m) => ({ _id: m._id.toHexString(), name: m.name })),
        singlePana: buildPanaChartTable("sp", amountsByPanna),
        doublePana: buildPanaChartTable("dp", amountsByPanna),
        triplePana: buildPanaChartTable("tp", amountsByPanna),
      });
    } catch (error) {
      handleError(error, response);
    }
  }
);

app.get(
  "/api/admin/market/records",
  adminAuth,
  requireAdminPermission("market.records"),
  async (request, response) => {
    try {
      const search =
        typeof request.query.search === "string"
          ? request.query.search.trim().toLowerCase()
          : "";
      const page = Math.max(1, Math.min(100000, Number(request.query.page) || 1));
      const pageSize = 25;

      const [bets, markets, users] = await Promise.all([
        data.bets.find().sort({ createdAt: -1 }).limit(500).toArray(),
        data.markets.find().toArray(),
        data.users
          .find({ role: "player" }, { projection: { passwordHash: 0, passwordVersion: 0 } })
          .toArray(),
      ]);

      const marketById = new Map(markets.map((m) => [m._id.toHexString(), m.name]));
      const userById = new Map(users.map((u) => [u._id.toHexString(), u]));

      const rows = bets.flatMap((bet) => {
        const betHex = bet._id.toHexString();
        const marketName = marketById.get(bet.marketId.toHexString()) ?? "Market";
        const player = userById.get(bet.userId.toHexString());
        const userName = player?.name ?? player?.email ?? "Player";
        const userPhone = player?.phone ?? "—";
        return bet.slips.map((item, slipIndex) => {
          const info = formatSlipDisplay(item.slip);
          const displayId = `${betHex.slice(-6).toUpperCase()}-${slipIndex + 1}`;
          return {
            betId: betHex,
            slipIndex,
            displayId,
            marketName,
            userName,
            userPhone,
            session: info.session,
            numberLabel: info.numberLabel,
            slipType: item.slip.type,
            editable: item.status === "pending" && info.editable,
            editValue: info.editValue,
            editHint: info.editHint,
            amountPaise: item.stakePaise,
            winningPaise: item.status === "pending" ? null : item.winningPaise,
            status: item.status.toUpperCase(),
            createdAt: bet.createdAt,
          };
        });
      });

      const filtered = search
        ? rows.filter(
            (row) =>
              row.displayId.toLowerCase().includes(search) ||
              row.betId.toLowerCase().includes(search) ||
              row.marketName.toLowerCase().includes(search) ||
              row.userName.toLowerCase().includes(search) ||
              row.userPhone.toLowerCase().includes(search) ||
              row.numberLabel.toLowerCase().includes(search) ||
              row.status.toLowerCase().includes(search)
          )
        : rows;

      const start = (page - 1) * pageSize;
      response.json({
        rows: filtered.slice(start, start + pageSize),
        total: filtered.length,
        page,
        pageSize,
      });
    } catch (error) {
      handleError(error, response);
    }
  }
);

app.patch(
  "/api/admin/market/records/:betId/:slipIndex",
  adminAuth,
  requireAnyAdminPermission(["market.records", "results"]),
  async (request, response) => {
    try {
      const betId = new ObjectId(objectIdSchema.parse(request.params.betId));
      const slipIndex = z.coerce.number().int().min(0).max(500).parse(request.params.slipIndex);
      const { value } = z
        .object({ value: z.string().trim().min(1).max(10) })
        .parse(request.body);

      await client.withSession((session) =>
        session.withTransaction(async () => {
          const bet = await data.bets.findOne({ _id: betId }, { session, lock: true });
          if (!bet) throw new ApiError(404, "Bet record not found.");
          const target = bet.slips[slipIndex];
          if (!target) throw new ApiError(404, "Slip not found.");
          if (target.status !== "pending") {
            throw new ApiError(409, "Only pending slips can be edited.");
          }

          let nextSlip: Slip;
          if (target.slip.type === "single") {
            const ank = Number(value);
            assertDigit(ank, "Ank");
            nextSlip = { ...target.slip, ank };
          } else if (target.slip.type === "jodi") {
            nextSlip = { ...target.slip, jodi: assertJodi(value) };
          } else if (target.slip.type === "panna") {
            const oldKind = classifyPanna(target.slip.panna);
            const normalized = normalizePanna(value);
            if (classifyPanna(normalized) !== oldKind) {
              throw new ApiError(
                400,
                `New panna must remain ${oldKind.toUpperCase()} type.`
              );
            }
            nextSlip = { ...target.slip, panna: normalized };
          } else {
            nextSlip = editSangamSlip(target.slip, value);
          }

          const nextSlips = bet.slips.map((entry, idx) =>
            idx === slipIndex ? { ...entry, slip: nextSlip } : entry
          );
          await data.bets.updateOne(
            { _id: betId },
            { $set: { slips: nextSlips } },
            { session }
          );
        })
      );

      response.status(204).end();
    } catch (error) {
      handleError(error, response);
    }
  }
);

app.get(
  "/api/admin/market/data",
  adminAuth,
  requireAdminPermission("market.data"),
  async (request, response) => {
    try {
      const query = z
        .object({
          date: dateSchema.optional(),
          marketId: objectIdSchema.optional(),
          side: z.enum(["open", "close"]).default("open"),
        })
        .parse({
          date:
            typeof request.query.date === "string" && request.query.date.trim()
              ? request.query.date.trim()
              : undefined,
          marketId:
            typeof request.query.marketId === "string" && request.query.marketId.trim()
              ? request.query.marketId.trim()
              : undefined,
          side: request.query.side,
        });

      const date = query.date ?? indiaDate();
      const markets = await data.markets
        .find({ deletedAt: { $exists: false } })
        .sort({ openTime: 1 })
        .toArray();
      const selectedMarketId = query.marketId ?? markets[0]?._id.toHexString() ?? "";

      const buckets = {
        jodiDigit: new Map<string, number>(),
        halfSangamA: new Map<string, number>(),
        halfSangamB: new Map<string, number>(),
        fullSangam: new Map<string, number>(),
        singleDigit: new Map<string, number>(),
        singlePana: new Map<string, number>(),
        doublePana: new Map<string, number>(),
        triplePana: new Map<string, number>(),
      };

      const addToBucket = (
        map: Map<string, number>,
        key: string,
        amountPaise: number
      ): void => {
        map.set(key, (map.get(key) ?? 0) + amountPaise);
      };

      if (selectedMarketId) {
        const bets = await data.bets
          .find({ date, marketId: new ObjectId(selectedMarketId) })
          .toArray();
        for (const bet of bets) {
          for (const item of bet.slips) {
            if (item.status === "refunded") continue;
            const slip = item.slip;
            if (slip.type === "single" && slip.side === query.side) {
              addToBucket(buckets.singleDigit, String(slip.ank), item.stakePaise);
            } else if (slip.type === "panna" && slip.side === query.side) {
              const kind = classifyPanna(slip.panna);
              if (kind === "sp") addToBucket(buckets.singlePana, slip.panna, item.stakePaise);
              else if (kind === "dp") addToBucket(buckets.doublePana, slip.panna, item.stakePaise);
              else addToBucket(buckets.triplePana, slip.panna, item.stakePaise);
            } else if (query.side === "open") {
              if (slip.type === "jodi") {
                addToBucket(buckets.jodiDigit, slip.jodi, item.stakePaise);
              } else if (slip.type === "halfSangam") {
                if (slip.variant === "openAnkClosePanna") {
                  addToBucket(
                    buckets.halfSangamA,
                    `${slip.ank}${slip.panna}`,
                    item.stakePaise
                  );
                } else {
                  addToBucket(
                    buckets.halfSangamB,
                    `${slip.panna}${slip.ank}`,
                    item.stakePaise
                  );
                }
              } else if (slip.type === "fullSangam") {
                addToBucket(
                  buckets.fullSangam,
                  `${slip.openPanna}${slip.closePanna}`,
                  item.stakePaise
                );
              }
            }
          }
        }
      }

      const toSortedList = (
        map: Map<string, number>
      ): Array<{ number: string; amountPaise: number }> =>
        [...map.entries()]
          .sort(([a], [b]) => a.localeCompare(b, "en", { numeric: true }))
          .map(([number, amountPaise]) => ({ number, amountPaise }));

      response.json({
        date,
        marketId: selectedMarketId,
        side: query.side,
        markets: markets.map((m) => ({ _id: m._id.toHexString(), name: m.name })),
        columns: {
          jodiDigit: toSortedList(buckets.jodiDigit),
          halfSangamA: toSortedList(buckets.halfSangamA),
          halfSangamB: toSortedList(buckets.halfSangamB),
          fullSangam: toSortedList(buckets.fullSangam),
          singleDigit: toSortedList(buckets.singleDigit),
          singlePana: toSortedList(buckets.singlePana),
          doublePana: toSortedList(buckets.doublePana),
          triplePana: toSortedList(buckets.triplePana),
        },
      });
    } catch (error) {
      handleError(error, response);
    }
  }
);

app.get("/api/admin/results/history", adminAuth, requireAdminPermission("results"), async (request, response) => {
  try {
    const rawDate = typeof request.query.date === "string" ? request.query.date.trim() : "";
    const search =
      typeof request.query.search === "string"
        ? request.query.search.trim().toLowerCase()
        : "";
    const page = Math.max(1, Math.min(100000, Number(request.query.page) || 1));

    const [allDays, markets] = await Promise.all([
      rawDate
        ? data.days.find({ date: dateSchema.parse(rawDate) }).toArray()
        : data.days.find().sort({ date: -1 }).limit(search ? 500 : page * 25).toArray(),
      data.markets.find().toArray(),
    ]);

    const marketById = new Map(markets.map((m) => [m._id.toHexString(), m.name]));
    const mapped = allDays.map((day) => {
      const marketName = marketById.get(day.marketId.toHexString()) ?? day.marketId.toHexString();
      const line =
        day.closePanna && day.openPanna
          ? buildFullResult(day.openPanna, day.closePanna).line
          : day.openPanna
          ? buildOpenResult(day.openPanna).line
          : "—";
      const createdAt = day.closeDeclaredAt ?? day.openDeclaredAt ?? null;
      return {
        ...day,
        marketName,
        line,
        createdAt,
      };
    });

    if (rawDate) {
      response.json(mapped);
      return;
    }

    const filtered = search
      ? mapped.filter(
          (row) =>
            row._id.toHexString().toLowerCase().includes(search) ||
            row.marketName.toLowerCase().includes(search) ||
            row.date.toLowerCase().includes(search) ||
            row.line.toLowerCase().includes(search)
        )
      : mapped;

    const start = (page - 1) * 25;
    response.json(filtered.slice(start, start + 25));
  } catch (error) {
    handleError(error, response);
  }
});

app.get("/api/admin/reports/markets", adminAuth, requireAdminPermission("reports"), async (request, response) => {
  try {
    const date = request.query.date
      ? dateSchema.parse(request.query.date)
      : indiaDate();
    const markets = await data.markets.find().sort({ openTime: 1 }).toArray();
    const bets = await data.bets.find({ date }).toArray();
    response.json(
      markets.map((market) => {
        const rows = bets.filter((bet) => bet.marketId.equals(market._id));
        const bidPaise = rows.reduce((sum, bet) => sum + bet.totalStakePaise, 0);
        const winningPaise = rows.reduce(
          (sum, bet) => sum + bet.slips.reduce((total, slip) => total + (slip.winningPaise ?? 0), 0),
          0
        );
        return {
          marketId: market._id,
          marketName: market.name,
          bidPaise,
          winningPaise,
          profitPaise: bidPaise - winningPaise,
          winners: new Set(
            rows
              .filter((bet) => bet.slips.some((slip) => slip.winningPaise > 0))
              .map((bet) => bet.userId.toHexString())
          ).size,
        };
      })
    );
  } catch (error) {
    handleError(error, response);
  }
});

app.get("/api/admin/reports/profit", adminAuth, requireAdminPermission("reports"), async (request, response) => {
  try {
    const query = z
      .object({
        marketId: objectIdSchema.optional(),
        year: z.string().regex(/^\d{4}$/).optional(),
        month: z.string().regex(/^(0[1-9]|1[0-2])$/).optional(),
        day: z.string().regex(/^(0[1-9]|[12]\d|3[01])$/).optional(),
      })
      .parse(request.query);

    const conditions: string[] = [];
    const params: string[] = [];
    if (query.marketId) {
      conditions.push("market_id = ?");
      params.push(query.marketId);
    }
    if (query.year) {
      conditions.push("LEFT(date, 4) = ?");
      params.push(query.year);
    }
    if (query.month) {
      conditions.push("SUBSTRING(date, 6, 2) = ?");
      params.push(query.month);
    }
    if (query.day) {
      conditions.push("SUBSTRING(date, 9, 2) = ?");
      params.push(query.day);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const [markets, [betRows]] = await Promise.all([
      data.markets.find().sort({ openTime: 1 }).toArray(),
      sqlPool.execute<RowDataPacket[]>(
        `SELECT slips FROM bets ${whereClause}`,
        params
      ),
    ]);

    let totalAmountPaise = 0;
    let totalWinAmountPaise = 0;
    for (const row of betRows) {
      const slips = (
        typeof row.slips === "string" ? JSON.parse(row.slips) : row.slips
      ) as Array<{ status?: string; stakePaise?: number; winningPaise?: number }>;
      if (!Array.isArray(slips)) continue;
      for (const slip of slips) {
        if (slip.status !== "refunded") {
          totalAmountPaise += Number(slip.stakePaise ?? 0);
        }
        totalWinAmountPaise += Number(slip.winningPaise ?? 0);
      }
    }

    response.json({
      markets: markets.map((market) => ({
        _id: market._id.toHexString(),
        name: market.name,
      })),
      totalAmountPaise,
      totalWinAmountPaise,
      profitPaise: totalAmountPaise - totalWinAmountPaise,
    });
  } catch (error) {
    handleError(error, response);
  }
});

app.get("/api/admin/reports/winners", adminAuth, requireAdminPermission("market.winners"), async (request, response) => {
  try {
    const rawDate = typeof request.query.date === "string" ? request.query.date.trim() : "";
    const search =
      typeof request.query.search === "string"
        ? request.query.search.trim().toLowerCase()
        : "";
    const filter = rawDate ? { date: dateSchema.parse(rawDate) } : {};
    const bets = await data.bets
      .find(filter)
      .sort({ createdAt: -1 })
      .limit(500)
      .toArray();
    const rows = await buildWinnerRows(bets);

    response.json(
      search
        ? rows.filter(
            (row) =>
              row.displayId.toLowerCase().includes(search) ||
              row.marketName.toLowerCase().includes(search) ||
              row.userName.toLowerCase().includes(search) ||
              row.userPhone.toLowerCase().includes(search) ||
              row.numberLabel.toLowerCase().includes(search)
          )
        : rows
    );
  } catch (error) {
    handleError(error, response);
  }
});

app.get("/api/admin/withdrawals/history", adminAuth, requireAdminPermission("transactions"), async (request, response) => {
  try {
    const query = z
      .object({
        page: z.coerce.number().int().min(1).max(100000).default(1),
        search: z.string().trim().max(120).optional(),
      })
      .parse({
        page: request.query.page,
        search:
          typeof request.query.search === "string" && request.query.search.trim()
            ? request.query.search.trim()
            : undefined,
      });

    const conditions: string[] = [];
    const params: Array<string | number> = [];
    if (query.search) {
      const like = `%${query.search.toLowerCase()}%`;
      conditions.push(
        "(LOWER(w.id) LIKE ? OR LOWER(COALESCE(u.name, u.phone, u.email, '')) LIKE ? OR LOWER(COALESCE(u.phone, '')) LIKE ? OR LOWER(w.method) LIKE ? OR LOWER(w.status) LIKE ? OR LOWER(COALESCE(w.admin_note, '')) LIKE ? OR LOWER(CAST(w.payment_details AS CHAR)) LIKE ?)"
      );
      params.push(like, like, like, like, like, like, like);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const pageSize = 25;
    const offset = (query.page - 1) * pageSize;

    const [[countRows], [todayRows], [rows]] = await Promise.all([
      sqlPool.execute<RowDataPacket[]>(
        `SELECT COUNT(*) AS total
         FROM withdrawal_requests w
         INNER JOIN users u ON u.id = w.user_id
         ${whereClause}`,
        params
      ),
      sqlPool.execute<RowDataPacket[]>(
        `SELECT COALESCE(SUM(amount_paise), 0) AS today_total_paise
         FROM withdrawal_requests
         WHERE status = 'approved'
           AND DATE(CONVERT_TZ(created_at, '+00:00', '+05:30')) = DATE(CONVERT_TZ(NOW(), '+00:00', '+05:30'))`
      ),
      sqlPool.execute<RowDataPacket[]>(
        `SELECT w.id, w.user_id, w.amount_paise, w.method, w.payment_details, w.status, w.admin_note, w.reviewed_at, w.created_at,
                COALESCE(u.name, u.phone, u.email) AS user_name, u.phone AS user_phone, u.email AS user_email,
                u.balance_paise AS user_balance_paise, u.bank_details AS user_bank_details
         FROM withdrawal_requests w
         INNER JOIN users u ON u.id = w.user_id
         ${whereClause}
         ORDER BY w.created_at DESC
         LIMIT ${pageSize} OFFSET ${offset}`,
        params
      ),
    ]);

    response.json({
      rows: rows.map((row) => {
        const reqDetails = (
          typeof row.payment_details === "string"
            ? JSON.parse(row.payment_details)
            : row.payment_details ?? {}
        ) as BankDetails;
        const userDetails = (
          typeof row.user_bank_details === "string"
            ? JSON.parse(row.user_bank_details)
            : row.user_bank_details ?? {}
        ) as BankDetails;
        const statusRaw = String(row.status) as "pending" | "approved" | "rejected";
        return {
          _id: String(row.id),
          displayId: String(row.id).slice(-6).toUpperCase(),
          userId: String(row.user_id),
          userName: String(row.user_name ?? "Player"),
          userPhone: String(row.user_phone ?? ""),
          userEmail: String(row.user_email ?? ""),
          userBalancePaise: Number(row.user_balance_paise ?? 0),
          amountPaise: Number(row.amount_paise),
          payableAmountPaise: Number(row.amount_paise),
          requestType: "debit",
          method: String(row.method) as "bank" | "upi",
          upiName: reqDetails.upiName || userDetails.upiName || "",
          upiId: reqDetails.upiId || userDetails.upiId || "",
          bankName:
            reqDetails.bankName ||
            reqDetails.accountHolder ||
            userDetails.bankName ||
            userDetails.accountHolder ||
            "",
          bankNumber: reqDetails.accountNumber || userDetails.accountNumber || "",
          bankIfsc: reqDetails.ifscCode || userDetails.ifscCode || "",
          status: statusRaw,
          statusLabel: statusRaw === "approved" ? "success" : statusRaw,
          failedReason: statusRaw === "rejected" ? String(row.admin_note ?? "") : "",
          reviewedAt: row.reviewed_at,
          createdAt: row.created_at,
        };
      }),
      total: Number(countRows[0]?.total ?? 0),
      page: query.page,
      pageSize,
      todayTotalPaise: Number(todayRows[0]?.today_total_paise ?? 0),
    });
  } catch (error) {
    handleError(error, response);
  }
});

app.get("/api/admin/withdrawals", adminAuth, requireAdminPermission("transactions"), async (_request, response) => {
  try {
    const [rows] = await sqlPool.execute<RowDataPacket[]>(
      `SELECT w.id, w.user_id, w.amount_paise, w.method, w.payment_details, w.status, w.admin_note, w.reviewed_at, w.created_at,
              COALESCE(u.name, u.phone, u.email) AS user_name, u.phone AS user_phone, u.email AS user_email, u.balance_paise AS user_balance_paise
       FROM withdrawal_requests w
       INNER JOIN users u ON u.id = w.user_id
       ORDER BY CASE WHEN w.status = 'pending' THEN 0 WHEN w.status = 'approved' THEN 1 ELSE 2 END, w.created_at DESC
       LIMIT 200`
    );
    response.json(
      rows.map((row) => ({
        _id: row.id,
        userId: row.user_id,
        userName: row.user_name,
        userPhone: row.user_phone ?? "",
        userEmail: row.user_email ?? "",
        userBalancePaise: Number(row.user_balance_paise ?? 0),
        amountPaise: Number(row.amount_paise),
        method: row.method as "bank" | "upi",
        paymentDetails:
          typeof row.payment_details === "string"
            ? JSON.parse(row.payment_details)
            : row.payment_details ?? {},
        status: row.status as "pending" | "approved" | "rejected",
        adminNote: row.admin_note ?? "",
        reviewedAt: row.reviewed_at,
        createdAt: row.created_at,
      }))
    );
  } catch (error) {
    handleError(error, response);
  }
});

app.post("/api/admin/withdrawals/:id/accept", adminAuth, requireAdminPermission("withdrawals.approve"), async (request, response) => {
  try {
    const id = new ObjectId(objectIdSchema.parse(request.params.id));
    const body = z.object({ note: z.string().trim().max(255).optional() }).safeParse(request.body ?? {});
    const note = body.success ? body.data.note : undefined;
    const updated = await acceptWithdrawalRequest(
      data,
      id,
      currentUser(response)._id,
      note
    );
    const formattedAmount = (updated.amountPaise / 100).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    await sendUserPushNotification(
      data,
      updated.userId,
      "Withdrawal Approved 💸",
      `Your withdrawal request of ₹${formattedAmount} has been approved.`,
      {
        type: "withdrawal_approved",
        amountPaise: String(updated.amountPaise),
        requestId: updated._id.toHexString(),
      }
    );
    response.json(updated);
  } catch (error) {
    handleError(error, response);
  }
});

app.post("/api/admin/withdrawals/:id/reject", adminAuth, requireAdminPermission("withdrawals.approve"), async (request, response) => {
  try {
    const id = new ObjectId(objectIdSchema.parse(request.params.id));
    const body = z.object({ note: z.string().trim().max(255).optional() }).safeParse(request.body ?? {});
    const note = body.success ? body.data.note : undefined;
    const updated = await rejectWithdrawalRequest(
      data,
      id,
      currentUser(response)._id,
      note
    );
    const formattedAmount = (updated.amountPaise / 100).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    await sendUserPushNotification(
      data,
      updated.userId,
      "Withdrawal Rejected",
      `Your withdrawal request of ₹${formattedAmount} was rejected${note ? `: ${note}` : "."}`,
      {
        type: "withdrawal_rejected",
        amountPaise: String(updated.amountPaise),
        requestId: updated._id.toHexString(),
      }
    );
    response.json(updated);
  } catch (error) {
    handleError(error, response);
  }
});

app.get("/api/admin/transactions", adminAuth, requireAdminPermission("transactions"), async (request, response) => {
  try {
    const query = z
      .object({
        type: z.enum(["all", "deposit", "withdrawal"]).default("all"),
        page: z.coerce.number().int().min(1).max(100000).default(1),
        search: z.string().trim().max(120).optional(),
      })
      .parse({
        type: request.query.type,
        page: request.query.page,
        search:
          typeof request.query.search === "string" && request.query.search.trim()
            ? request.query.search.trim()
            : undefined,
      });

    const conditions: string[] = ["u.role = 'player'"];
    const params: Array<string | number> = [];

    if (query.type === "deposit") {
      conditions.push("e.kind = 'adjustment' AND e.amount_paise > 0");
    } else if (query.type === "withdrawal") {
      conditions.push(
        "e.kind = 'adjustment' AND e.amount_paise < 0 AND (e.reference_id NOT LIKE 'WD-%' OR EXISTS (SELECT 1 FROM withdrawal_requests wr WHERE wr.id = SUBSTRING(e.reference_id, 4) AND wr.status = 'approved'))"
      );
    }

    const typeWhere = conditions.join(" AND ");
    if (query.search) {
      const like = `%${query.search.toLowerCase()}%`;
      conditions.push(
        "(LOWER(COALESCE(u.name, u.phone, u.email, '')) LIKE ? OR LOWER(COALESCE(u.phone, '')) LIKE ? OR LOWER(e.reference_id) LIKE ? OR LOWER(COALESCE(e.particulars, '')) LIKE ? OR LOWER(e.kind) LIKE ?)"
      );
      params.push(like, like, like, like, like);
    }

    const whereClause = conditions.join(" AND ");
    const pageSize = 25;
    const offset = (query.page - 1) * pageSize;

    const [[countRows], [todayRows], [rows]] = await Promise.all([
      sqlPool.execute<RowDataPacket[]>(
        `SELECT COUNT(*) AS total
         FROM wallet_entries e
         INNER JOIN users u ON u.id = e.user_id
         WHERE ${whereClause}`,
        params
      ),
      sqlPool.execute<RowDataPacket[]>(
        `SELECT COALESCE(SUM(ABS(e.amount_paise)), 0) AS today_total_paise
         FROM wallet_entries e
         INNER JOIN users u ON u.id = e.user_id
         WHERE ${typeWhere}
           AND DATE(CONVERT_TZ(e.created_at, '+00:00', '+05:30')) = DATE(CONVERT_TZ(NOW(), '+00:00', '+05:30'))`
      ),
      sqlPool.execute<RowDataPacket[]>(
        `SELECT e.id, e.user_id, COALESCE(u.name, u.phone, u.email) AS user_name, u.phone,
                e.amount_paise, e.balance_after_paise, e.kind, e.reference_id, e.particulars, e.created_at
         FROM wallet_entries e
         INNER JOIN users u ON u.id = e.user_id
         WHERE ${whereClause}
         ORDER BY e.created_at DESC
         LIMIT ${pageSize} OFFSET ${offset}`,
        params
      ),
    ]);

    response.json({
      rows: rows.map((row) => {
        const amountPaise = Number(row.amount_paise);
        const balanceAfterPaise = Number(row.balance_after_paise);
        const kind = String(row.kind);
        const typeLabel =
          kind === "adjustment"
            ? amountPaise >= 0
              ? "recharge"
              : "withdraw"
            : kind === "bet"
            ? "play"
            : kind;
        return {
          _id: String(row.id),
          userId: String(row.user_id),
          userName: String(row.user_name ?? "Player"),
          phone: row.phone ? String(row.phone) : undefined,
          previousAmountPaise: balanceAfterPaise - amountPaise,
          amountPaise,
          balanceAfterPaise,
          kind,
          typeLabel,
          details: row.particulars ? String(row.particulars) : String(row.reference_id),
          referenceId: String(row.reference_id),
          createdAt: row.created_at,
          category:
            kind === "adjustment"
              ? amountPaise >= 0
                ? "deposit"
                : "withdrawal"
              : kind === "win" || kind === "refund"
              ? "credit"
              : "bet",
        };
      }),
      total: Number(countRows[0]?.total ?? 0),
      page: query.page,
      pageSize,
      todayTotalPaise: Number(todayRows[0]?.today_total_paise ?? 0),
    });
  } catch (error) {
    handleError(error, response);
  }
});

const normalizeWhatsAppNumber = (value: string): string =>
  value.trim().replace(/[\s\-()+]/g, "");

const normalizeTelegramLink = (value: string): string => {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/^@[A-Za-z0-9_]{3,64}$/.test(trimmed)) return `https://t.me/${trimmed.slice(1)}`;
  if (/^(t\.me|telegram\.me)\//i.test(trimmed)) return `https://${trimmed}`;
  return trimmed;
};

const isSafeTelegramLink = (value: string): boolean => {
  if (!value) return true;
  if (value.length > 500) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" || url.protocol === "tg:";
  } catch {
    return false;
  }
};

const DEFAULT_WITHDRAW_TERMS = [
  "Minimum Withdraw is 500/- Rs.",
  "Maximum Withdraw Is 50,000/- Rs.",
  "Above 50k You Should Request Us Manually.",
  "Withdraw Request Timing is 09:00 AM to 11:59 PM.",
  "Process Time is 12-24 Hours",
  "Withdraw Is Available On All Days Except National Holidays",
].join("\n");

const DEFAULT_NOTICE_TICKER =
  "LIMIT : Minimum Bid ₹10 • Maximum Bid ₹10000 • RoyalClubMatka never asks for your OTP";

const DEFAULT_NOTICE_BOARD_HTML = [
  `<h3 style="text-align: center">Withdraw Information</h3>`,
  `<p>Withdraw Information<br>👍 If Users Entered Wrong Bank Details We Are Not Responsible<br>👍 Before Requesting Withdraw Re-check Your Bank Details<br>👍 After Withdraw Request If There is No Valid Wallet Balance The Request Will Be Auto Declined.</p>`,
  `<p>Unfair - Bets<br>If Admin Found Any Unfair-bets, Blocking Of Digits, Canning Or Match Fix Bets. Admin Has All Rights To Take Necessary Actions To Block The User.</p>`,
  `<p>Cheating - Bets<br>If Admin Found Any Cheating, Hacking Phishing. Admin Has All Rights To Take Necessary Actions To Block The User.</p>`,
  `<h2><strong>BID LIMIT 👇</strong></h2>`,
  `<h3><strong>minimum all bid 5</strong></h3>`,
  `<h3><strong>maximum ank bid 5000</strong></h3>`,
  `<h3><strong>maximum Jodi panel bid 1500</strong></h3>`,
].join("");

const settingsSchema = z.object({
  minDepositPaise: z.number().int().min(100).max(100_000_000),
  minWithdrawalPaise: z.number().int().min(100).max(100_000_000),
  maxWithdrawalPaise: z.number().int().min(100).max(1_000_000_000),
  withdrawalStart: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  withdrawalEnd: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  firstDepositBonusPercent: z.number().int().min(0).max(100),
  referralBonusPaise: z.number().int().min(0).max(100_000_000),
  whatsappNumber: z
    .string()
    .transform(normalizeWhatsAppNumber)
    .refine(
      (value) => value === "" || /^\d{10,15}$/.test(value),
      "Enter a valid WhatsApp number (10 to 15 digits)."
    ),
  telegramLink: z
    .string()
    .max(500)
    .transform(normalizeTelegramLink)
    .refine(
      isSafeTelegramLink,
      "Enter a valid Telegram link (e.g. https://t.me/channel or @channel)."
    ),
  withdrawTerms: z.string().trim().max(2000).optional().default(""),
  noticeTickerText: z.string().trim().max(500).optional().default(""),
  noticeBoardHtml: z.string().trim().max(20_000).optional().default(""),
  withdrawEnabled: z.boolean().default(true),
  upiWithdrawEnabled: z.boolean().default(true),
  whatsappEnabled: z.boolean().default(true),
  telegramEnabled: z.boolean().default(true),
  maintenanceMode: z.boolean().default(false),
});

app.get("/api/settings", async (_request, response) => {
  try {
    const settings = await data.settings.findOne({});
    response.json(
      settings
        ? {
            ...settings,
            whatsappNumber: settings.whatsappNumber ?? "919999999999",
            telegramLink: settings.telegramLink ?? "https://t.me/RoyalClubMatka",
            withdrawTerms: settings.withdrawTerms?.trim()
              ? settings.withdrawTerms
              : DEFAULT_WITHDRAW_TERMS,
            noticeTickerText: settings.noticeTickerText?.trim()
              ? settings.noticeTickerText
              : DEFAULT_NOTICE_TICKER,
            noticeBoardHtml: settings.noticeBoardHtml?.trim()
              ? settings.noticeBoardHtml
              : DEFAULT_NOTICE_BOARD_HTML,
            withdrawEnabled: settings.withdrawEnabled !== false,
            upiWithdrawEnabled: settings.upiWithdrawEnabled !== false,
            whatsappEnabled: settings.whatsappEnabled !== false,
            telegramEnabled: settings.telegramEnabled !== false,
            maintenanceMode: Boolean(settings.maintenanceMode),
          }
        : settings
    );
  } catch (error) {
    handleError(error, response);
  }
});

app.put("/api/admin/settings", adminAuth, requireAdminPermission("settings"), async (request, response) => {
  try {
    const input = settingsSchema.parse(request.body);
    if (input.minWithdrawalPaise > input.maxWithdrawalPaise)
      throw new ApiError(400, "Minimum withdrawal cannot exceed maximum withdrawal.");
    const current = await data.settings.findOne({});
    if (!current) throw new ApiError(500, "Application settings are not initialized.");
    response.json(
      await data.settings.findOneAndUpdate(
        { _id: current._id },
        { $set: input },
        { returnDocument: "after" }
      )
    );
  } catch (error) {
    handleError(error, response);
  }
});

const bannerSchema = z.object({
  title: z.string().trim().min(2).max(120),
  imageData: z
    .string()
    .max(2_000_000)
    .refine(
      (value) => /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value),
      "Upload a PNG, JPEG, or WebP image."
    ),
  linkUrl: z.union([z.string().url().max(500), z.literal("")]).optional(),
  active: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(999).default(0),
});

const landingFaqSchema = z.object({
  question: z.string().trim().min(3).max(300),
  answer: z.string().trim().min(3).max(3000),
  active: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(999).default(0),
});

app.get("/api/faqs", async (_request, response) => {
  try {
    response.json(
      await data.landingFaqs
        .find({ active: true })
        .sort({ sortOrder: 1, createdAt: 1 })
        .toArray()
    );
  } catch (error) {
    handleError(error, response);
  }
});

app.get(
  "/api/admin/faqs",
  adminAuth,
  requireAnyAdminPermission(["banners", "content"]),
  async (_request, response) => {
    try {
      response.json(
        await data.landingFaqs.find().sort({ sortOrder: 1, createdAt: 1 }).toArray()
      );
    } catch (error) {
      handleError(error, response);
    }
  }
);

app.post(
  "/api/admin/faqs",
  adminAuth,
  requireAnyAdminPermission(["banners", "content"]),
  async (request, response) => {
    try {
      const input = landingFaqSchema.parse(request.body);
      const now = new Date();
      const duplicate = await data.landingFaqs.findOne({ question: input.question });
      if (duplicate) throw new ApiError(409, "An FAQ with this question already exists.");
      const faq = {
        _id: new ObjectId(),
        ...input,
        createdAt: now,
        updatedAt: now,
      };
      await data.landingFaqs.insertOne(faq);
      response.status(201).json(faq);
    } catch (error) {
      handleError(error, response);
    }
  }
);

app.patch(
  "/api/admin/faqs/:id",
  adminAuth,
  requireAnyAdminPermission(["banners", "content"]),
  async (request, response) => {
    try {
      const id = new ObjectId(objectIdSchema.parse(request.params.id));
      const input = landingFaqSchema.partial().parse(request.body);
      const existing = await data.landingFaqs.findOne({ _id: id });
      if (!existing) throw new ApiError(404, "FAQ not found.");
      if (input.question && input.question !== existing.question) {
        const duplicate = await data.landingFaqs.findOne({ question: input.question });
        if (duplicate && !duplicate._id.equals(id)) {
          throw new ApiError(409, "An FAQ with this question already exists.");
        }
      }
      response.json(
        await data.landingFaqs.findOneAndUpdate(
          { _id: id },
          { $set: { ...input, updatedAt: new Date() } },
          { returnDocument: "after" }
        )
      );
    } catch (error) {
      handleError(error, response);
    }
  }
);

app.delete(
  "/api/admin/faqs/:id",
  adminAuth,
  requireAnyAdminPermission(["banners", "content"]),
  async (request, response) => {
    try {
      const id = new ObjectId(objectIdSchema.parse(request.params.id));
      const result = await data.landingFaqs.deleteOne({ _id: id });
      if (result.deletedCount === 0) throw new ApiError(404, "FAQ not found.");
      response.status(204).end();
    } catch (error) {
      handleError(error, response);
    }
  }
);

app.get("/api/banners", async (_request, response) => {
  try {
    const banners = await data.banners.find({ active: true }).sort({ sortOrder: 1, createdAt: -1 }).limit(20).toArray();
    response.json(banners);
  } catch (error) {
    handleError(error, response);
  }
});

app.get("/api/admin/banners", adminAuth, requireAnyAdminPermission(["banners", "content"]), async (_request, response) => {
  try {
    response.json(await data.banners.find().sort({ sortOrder: 1, createdAt: -1 }).toArray());
  } catch (error) {
    handleError(error, response);
  }
});

app.post("/api/admin/banners", adminAuth, requireAnyAdminPermission(["banners", "content"]), async (request, response) => {
  try {
    const input = bannerSchema.parse(request.body);
    const banner = { _id: new ObjectId(), ...input, createdAt: new Date() };
    await data.banners.insertOne(banner);
    response.status(201).json(banner);
  } catch (error) {
    handleError(error, response);
  }
});

app.patch("/api/admin/banners/:id", adminAuth, requireAnyAdminPermission(["banners", "content"]), async (request, response) => {
  try {
    const id = new ObjectId(objectIdSchema.parse(request.params.id));
    const input = bannerSchema.partial().parse(request.body);
    const banner = await data.banners.findOneAndUpdate(
      { _id: id },
      { $set: input },
      { returnDocument: "after" }
    );
    if (!banner) throw new ApiError(404, "Banner not found.");
    response.json(banner);
  } catch (error) {
    handleError(error, response);
  }
});

app.get("/api/notifications", (_request, response) => {
  response.json([]);
});

app.post("/api/admin/notifications", adminAuth, requireAnyAdminPermission(["notifications", "content"]), async (request, response) => {
  try {
    const input = z.object({
      title: z.string().trim().min(2).max(160),
      description: z.string().trim().min(2).max(2000),
      topic: z.string().trim().min(1).max(80).default("all"),
    }).parse(request.body);
    const notificationId = new ObjectId().toString();
    const createdAt = new Date();
    await sendTopicPushNotification(
      input.topic,
      input.title,
      input.description,
      {
        type: "admin_notification",
        notificationId,
        topic: input.topic,
      }
    );
    response.status(201).json({
      _id: notificationId,
      title: input.title,
      description: input.description,
      topic: input.topic,
      active: true,
      createdAt,
      firebaseLive: isFirebaseConfigured(),
    });
  } catch (error) {
    handleError(error, response);
  }
});

app.get("/api/admin/notifications/status", adminAuth, requireAnyAdminPermission(["notifications", "content"]), (_request, response) => {
  response.json({
    firebaseConfigured: isFirebaseConfigured(),
  });
});

app.get("/api/admin/notifications", adminAuth, requireAnyAdminPermission(["notifications", "content"]), (_request, response) => {
  response.json([]);
});

const appReleaseMetaSchema = z.object({
  versionCode: z.coerce.number().int().min(1).max(1_000_000),
  versionName: z.string().trim().min(1).max(40),
  releaseNotes: z.string().trim().max(2000).default(""),
  fileName: z.string().trim().min(1).max(255).default("royal-club-matka.apk"),
  forceUpdate: z
    .union([z.boolean(), z.enum(["true", "false", "1", "0"])])
    .optional()
    .transform((value) => value === true || value === "true" || value === "1"),
});

app.get("/api/app-update/latest", async (_request, response) => {
  try {
    const [latest] = await data.appReleases
      .find({ active: true })
      .sort({ versionCode: -1, createdAt: -1 })
      .limit(1)
      .toArray();
    if (!latest) {
      response.json({ available: false });
      return;
    }
    response.json({
      available: true,
      id: latest._id.toHexString(),
      versionCode: latest.versionCode,
      versionName: latest.versionName,
      releaseNotes: latest.releaseNotes,
      fileName: latest.fileName,
      fileSizeBytes: latest.fileSizeBytes,
      sha256: latest.sha256,
      forceUpdate: latest.forceUpdate,
      downloadUrl: `/api/app-update/download/${latest._id.toHexString()}`,
      createdAt: latest.createdAt,
    });
  } catch (error) {
    handleError(error, response);
  }
});

app.get("/api/app-update/download/:id", async (request, response) => {
  try {
    const id = objectIdSchema.parse(request.params.id);
    const release = await data.appReleases.findOne({ _id: new ObjectId(id) });
    if (!release) {
      throw new ApiError(404, "App release not found.");
    }
    const filePath = resolveReleaseFilePath(release.storageName);
    const stat = await fs.promises.stat(filePath).catch(() => null);
    if (!stat || !stat.isFile()) {
      throw new ApiError(404, "APK file is no longer available on the server.");
    }
    response.setHeader("Content-Type", "application/vnd.android.package-archive");
    response.setHeader(
      "Content-Disposition",
      `attachment; filename="${sanitizeApkFileName(release.fileName)}"`
    );
    response.setHeader("Content-Length", String(stat.size));
    const stream = fs.createReadStream(filePath);
    stream.on("error", (err) => {
      if (!response.headersSent) {
        handleError(err, response);
      } else {
        response.destroy(err);
      }
    });
    stream.pipe(response);
  } catch (error) {
    handleError(error, response);
  }
});

app.get("/api/admin/app-releases", adminAuth, requireAnyAdminPermission(["appUpdate", "content"]), async (_request, response) => {
  try {
    response.json(
      await data.appReleases
        .find()
        .sort({ versionCode: -1, createdAt: -1 })
        .limit(50)
        .toArray()
    );
  } catch (error) {
    handleError(error, response);
  }
});

app.post("/api/admin/app-releases/upload", adminAuth, requireAnyAdminPermission(["appUpdate", "content"]), async (request, response) => {
  const id = new ObjectId();
  const storageName = `${id.toHexString()}.apk`;
  try {
    const meta = appReleaseMetaSchema.parse({
      versionCode: request.query.versionCode,
      versionName: request.query.versionName,
      releaseNotes: request.query.releaseNotes ?? "",
      fileName: request.query.fileName ?? "royal-club-matka.apk",
      forceUpdate: request.query.forceUpdate,
    });
    const fileName = sanitizeApkFileName(meta.fileName);
    if (!fileName.toLowerCase().endsWith(".apk")) {
      throw new ApiError(400, "Upload an Android .apk file.");
    }
    const { fileSizeBytes, sha256 } = await writeApkUploadToDisk(request, storageName);
    await sqlPool.execute("UPDATE app_releases SET active = FALSE WHERE active = TRUE");
    const release = {
      _id: id,
      versionCode: meta.versionCode,
      versionName: meta.versionName,
      releaseNotes: meta.releaseNotes,
      fileName,
      storageName,
      fileSizeBytes,
      sha256,
      forceUpdate: meta.forceUpdate,
      active: true,
      createdAt: new Date(),
    };
    await data.appReleases.insertOne(release);

    const notifTitle = `Update Available: v${meta.versionName}`;
    const notifBody =
      meta.releaseNotes ||
      "A new version of Royal Club Matka is ready. Open the app to update.";
    await sendTopicPushNotification("all", notifTitle, notifBody, {
      type: "app_update",
      releaseId: id.toHexString(),
      versionCode: String(meta.versionCode),
      versionName: meta.versionName,
    });

    response.status(201).json({
      ...release,
      firebaseLive: isFirebaseConfigured(),
    });
  } catch (error) {
    await removeReleaseFile(storageName).catch(() => {});
    handleError(error, response);
  }
});

app.patch("/api/admin/app-releases/:id", adminAuth, requireAnyAdminPermission(["appUpdate", "content"]), async (request, response) => {
  try {
    const id = new ObjectId(objectIdSchema.parse(request.params.id));
    const input = z
      .object({
        active: z.boolean().optional(),
        forceUpdate: z.boolean().optional(),
      })
      .parse(request.body);
    if (input.active) {
      await sqlPool.execute("UPDATE app_releases SET active = FALSE WHERE active = TRUE");
    }
    const updated = await data.appReleases.findOneAndUpdate(
      { _id: id },
      { $set: input },
      { returnDocument: "after" }
    );
    if (!updated) throw new ApiError(404, "App release not found.");
    response.json(updated);
  } catch (error) {
    handleError(error, response);
  }
});

app.delete("/api/admin/app-releases/:id", adminAuth, requireAnyAdminPermission(["appUpdate", "content"]), async (request, response) => {
  try {
    const id = new ObjectId(objectIdSchema.parse(request.params.id));
    const existing = await data.appReleases.findOne({ _id: id });
    if (!existing) throw new ApiError(404, "App release not found.");
    await data.appReleases.deleteOne({ _id: id });
    await removeReleaseFile(existing.storageName);
    response.status(204).end();
  } catch (error) {
    handleError(error, response);
  }
});

const subAdminSchema = z.object({
  email: z.string().email().transform((value) => value.toLowerCase().trim()),
  name: z.string().trim().min(2).max(80),
  password: z.string().min(12).max(128),
  permissions: z.array(z.enum(ADMIN_PERMISSIONS)).min(1).max(ADMIN_PERMISSIONS.length),
});

app.get("/api/admin/staff", adminAuth, requireAdminPermission("staff"), async (_request, response) => {
  try {
    const staff = await data.users
      .find({ role: "admin" }, { projection: { passwordHash: 0 } })
      .sort({ createdAt: -1 })
      .toArray();
    response.json(staff);
  } catch (error) {
    handleError(error, response);
  }
});

function assertGrantablePermissions(
  actor: User,
  requested: readonly AdminPermission[]
): AdminPermission[] {
  const unique = [...new Set(requested)];
  if (!actor.adminPermissions) return unique;
  const disallowed = unique.filter(
    (perm) => !actor.adminPermissions?.includes(perm)
  );
  if (disallowed.length > 0) {
    throw new ApiError(
      403,
      `You cannot grant permissions you do not hold: ${disallowed.join(", ")}.`
    );
  }
  return unique;
}

app.post("/api/admin/staff", adminAuth, requireAdminPermission("staff"), async (request, response) => {
  try {
    const input = subAdminSchema.parse(request.body);
    const granted = assertGrantablePermissions(
      currentUser(response),
      input.permissions
    );
    const staff = {
      _id: new ObjectId(),
      email: input.email,
      name: input.name,
      passwordHash: await hashPassword(input.password),
      passwordVersion: 0,
      role: "admin" as const,
      adminPermissions: granted,
      disabled: false,
      balancePaise: 0,
      createdAt: new Date(),
    };
    await data.users.insertOne(staff);
    response.status(201).json({ ...staff, passwordHash: undefined });
  } catch (error) {
    handleError(error, response);
  }
});

app.patch("/api/admin/staff/:id", adminAuth, requireAdminPermission("staff"), async (request, response) => {
  try {
    const id = new ObjectId(objectIdSchema.parse(request.params.id));
    const input = z.object({
      disabled: z.boolean().optional(),
      permissions: z.array(z.enum(ADMIN_PERMISSIONS)).min(1).optional(),
    }).parse(request.body);
    const actor = currentUser(response);
    if (actor._id.equals(id)) {
      throw new ApiError(400, "You cannot modify your own access here.");
    }
    const target = await data.users.findOne({ _id: id, role: "admin" });
    if (!target) throw new ApiError(404, "Staff account not found.");
    if (!target.adminPermissions) throw new ApiError(400, "Primary admin access cannot be changed.");
    const changes: { disabled?: boolean; adminPermissions?: AdminPermission[] } = {};
    if (input.disabled !== undefined) changes.disabled = input.disabled;
    if (input.permissions !== undefined) {
      changes.adminPermissions = assertGrantablePermissions(actor, input.permissions);
    }
    if (Object.keys(changes).length === 0)
      throw new ApiError(400, "No changes provided.");
    const staff = await data.users.findOneAndUpdate(
      { _id: id },
      { $set: changes },
      { returnDocument: "after", projection: { passwordHash: 0 } }
    );
    response.json(staff);
  } catch (error) {
    handleError(error, response);
  }
});

app.post("/api/admin/password", adminAuth, async (request, response) => {
  try {
    const input = z.object({
      currentPassword: z.string(),
      newPassword: z.string().min(12).max(128),
    }).parse(request.body);
    const user = currentUser(response);
    if (!(await checkPassword(input.currentPassword, user.passwordHash)))
      throw new ApiError(401, "Current password is incorrect.");
    await data.users.updateOne(
      { _id: user._id },
      {
        $set: { passwordHash: await hashPassword(input.newPassword) },
        $inc: { passwordVersion: 1 },
      }
    );
    response.clearCookie("admin_token", { path: "/api" });
    response.status(204).end();
  } catch (error) {
    handleError(error, response);
  }
});

const MASTER_RESET_TABLES = [
  "admin_sidebar_views",
  "app_releases",
  "user_fcm_tokens",
  "notifications",
  "banners",
  "landing_faqs",
  "app_settings",
  "password_reset_challenges",
  "registration_challenges",
  "bet_batches",
  "payment_orders",
  "withdrawal_requests",
  "wallet_entries",
  "bets",
  "market_days",
  "markets",
  "users",
] as const;

function isMasterPasswordValid(candidate: unknown): boolean {
  if (typeof candidate !== "string") return false;
  const expected = process.env.MASTER_RESET_PASSWORD ?? "akhil2812";
  const candidateBuf = Buffer.from(candidate, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (candidateBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(candidateBuf, expectedBuf);
}

app.all("/api/master/reset-database", async (request, response) => {
  try {
    if (!isMasterPasswordValid(request.query.password)) {
      throw new ApiError(401, "Invalid master password.");
    }
    const connection = await sqlPool.getConnection();
    try {
      await connection.beginTransaction();
      for (const table of MASTER_RESET_TABLES) {
        await connection.execute(`DELETE FROM ${table}`);
      }
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
    response.json({
      ok: true,
      message: "All database data deleted.",
      deletedTables: MASTER_RESET_TABLES,
    });
  } catch (error) {
    handleError(error, response);
  }
});

function handleError(error: unknown, response: Response): void {
  if (error instanceof ApiError) {
    response.status(error.status).json({ error: error.message });
    return;
  }
  if (error instanceof MatkaRulesError) {
    response.status(400).json({ error: error.message });
    return;
  }
  if (error instanceof ZodError) {
    response
      .status(400)
      .json({ error: error.issues[0]?.message ?? "Invalid input." });
    return;
  }
  if (
    error instanceof Error &&
    "code" in error &&
    [11000, 1062, "ER_DUP_ENTRY"].includes(
      (error as Error & { code?: number | string }).code ?? 0
    )
  ) {
    response.status(409).json({ error: "Record already exists." });
    return;
  }
  console.error(error);
  response.status(500).json({ error: "Server error." });
}

const port = Number(process.env.PORT ?? 4000);
const cleanupTimer = setInterval(async () => {
  try {
    await pruneExpiredAuthRecords();
  } catch (error) {
    console.error("Auth record cleanup failed:", error);
  }
}, 60 * 60_000);
cleanupTimer.unref();
export const server = app.listen(port, () =>
  console.log(`API listening on ${port}`)
);
process.on("SIGTERM", async () => {
  try {
    clearInterval(cleanupTimer);
    server.close();
    await client.close();
  } catch (error) {
    console.error(error);
  }
});
