import mysql, {
  type PoolConnection,
  type ResultSetHeader,
  type RowDataPacket,
} from "mysql2/promise";
import type {
  BetRequest,
  PricedSlip,
  RateCard,
  StakeLimits,
} from "./matka-rules/index.ts";
import { ObjectId } from "./id.ts";
export { ObjectId } from "./id.ts";

export interface BankDetails {
  accountHolder?: string;
  bankName?: string;
  accountNumber?: string;
  ifscCode?: string;
  upiId?: string;
  upiName?: string;
}

export interface User {
  _id: ObjectId;
  email?: string;
  name?: string;
  phone?: string;
  referralCode?: string;
  referredBy?: ObjectId;
  passwordHash: string;
  passwordVersion?: number;
  role: "admin" | "player";
  adminPermissions?: AdminPermission[] | null;
  disabled: boolean;
  balancePaise: number;
  bankDetails?: BankDetails;
  createdAt: Date;
}

export interface Market {
  _id: ObjectId;
  slug: string;
  name: string;
  openTime: string;
  closeTime: string;
  openBidLastTime?: string;
  closeBidLastTime?: string;
  timezone: string;
  cutoffMinutes: number;
  active: boolean;
  saturdayOpen?: boolean;
  sundayOpen?: boolean;
  rateCard: RateCard;
  limits: StakeLimits;
  jodiChartUrl?: string;
  pannaChartUrl?: string;
  deletedAt?: Date;
}

export interface MarketDay {
  _id: ObjectId;
  marketId: ObjectId;
  date: string;
  openPanna?: string;
  closePanna?: string;
  cancelled: boolean;
  revision: number;
  openDeclaredAt?: Date;
  closeDeclaredAt?: Date;
  openRevision?: number;
  closeRevision?: number;
}

export interface StoredSlip extends PricedSlip {
  status: "pending" | "won" | "lost" | "refunded";
  winningPaise: number;
}

export interface Bet {
  _id: ObjectId;
  userId: ObjectId;
  marketId: ObjectId;
  date: string;
  request: BetRequest;
  slips: StoredSlip[];
  totalStakePaise: number;
  createdAt: Date;
}

export interface WalletEntry {
  _id: ObjectId;
  userId: ObjectId;
  amountPaise: number;
  balanceAfterPaise: number;
  kind: "bet" | "win" | "reversal" | "refund" | "adjustment";
  referenceId: string;
  particulars?: string;
  createdAt: Date;
}

export interface PaymentOrder {
  _id: ObjectId;
  userId: ObjectId;
  providerOrderId: string;
  amountPaise: number;
  status: "processing" | "paid" | "failed";
  paymentUrl?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface BetBatch {
  _id: ObjectId;
  userId: ObjectId;
  requestId: string;
  signature: string;
  betIds: ObjectId[];
  createdAt: Date;
}

export const ADMIN_PERMISSIONS = [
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
export type AdminPermission = (typeof ADMIN_PERMISSIONS)[number];

export interface AppSettings {
  _id: ObjectId;
  minDepositPaise: number;
  minWithdrawalPaise: number;
  maxWithdrawalPaise: number;
  withdrawalStart: string;
  withdrawalEnd: string;
  firstDepositBonusPercent: number;
  referralBonusPaise: number;
  whatsappNumber: string;
  telegramLink: string;
  withdrawTerms?: string;
  noticeTickerText?: string;
  noticeBoardHtml?: string;
  withdrawEnabled: boolean;
  upiWithdrawEnabled: boolean;
  whatsappEnabled: boolean;
  telegramEnabled: boolean;
  maintenanceMode: boolean;
}

export interface Banner {
  _id: ObjectId;
  title: string;
  imageData: string;
  linkUrl?: string;
  active: boolean;
  sortOrder: number;
  createdAt: Date;
}

export interface LandingFaq {
  _id: ObjectId;
  question: string;
  answer: string;
  active: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface Notification {
  _id: ObjectId;
  title: string;
  description: string;
  topic?: string;
  active: boolean;
  createdAt: Date;
}

export interface UserFcmToken {
  _id: ObjectId;
  userId: ObjectId;
  token: string;
  platform: "android" | "ios";
  updatedAt: Date;
}

export interface AppRelease {
  _id: ObjectId;
  versionCode: number;
  versionName: string;
  releaseNotes: string;
  fileName: string;
  storageName: string;
  fileSizeBytes: number;
  sha256: string;
  forceUpdate: boolean;
  active: boolean;
  createdAt: Date;
}

export interface WithdrawalRequest {
  _id: ObjectId;
  userId: ObjectId;
  amountPaise: number;
  method: "bank" | "upi";
  paymentDetails: BankDetails;
  status: "pending" | "approved" | "rejected";
  adminNote?: string;
  reviewedBy?: ObjectId;
  reviewedAt?: Date;
  createdAt: Date;
}

export interface UserStatusLog {
  _id: ObjectId;
  userId: ObjectId;
  action: "block" | "unblock";
  reason: string;
  actorId: ObjectId;
  actorName: string;
  createdAt: Date;
}

type Table =
  | "users"
  | "markets"
  | "market_days"
  | "bets"
  | "wallet_entries"
  | "payment_orders"
  | "withdrawal_requests"
  | "bet_batches"
  | "app_settings"
  | "banners"
  | "landing_faqs"
  | "notifications"
  | "user_fcm_tokens"
  | "app_releases"
  | "user_status_logs";
type JsonField =
  | "rateCard"
  | "limits"
  | "request"
  | "slips"
  | "betIds"
  | "adminPermissions"
  | "bankDetails"
  | "paymentDetails";
type SqlValue = string | number | boolean | Date | null;
const jsonFields = new Set<string>([
  "rateCard",
  "limits",
  "request",
  "slips",
  "betIds",
  "adminPermissions",
  "bankDetails",
  "paymentDetails",
] satisfies JsonField[]);
const idFields = new Set(["_id", "userId", "marketId", "referredBy", "reviewedBy", "actorId"]);
const dateFields = new Set(["createdAt", "openDeclaredAt", "closeDeclaredAt", "deletedAt", "updatedAt", "reviewedAt"]);
const booleanFields = new Set([
  "disabled",
  "active",
  "cancelled",
  "forceUpdate",
  "saturdayOpen",
  "sundayOpen",
  "withdrawEnabled",
  "upiWithdrawEnabled",
  "whatsappEnabled",
  "telegramEnabled",
  "maintenanceMode",
]);
const columns: Record<Table, readonly string[]> = {
  users: [
    "_id",
    "email",
    "name",
    "phone",
    "referralCode",
    "referredBy",
    "passwordHash",
    "passwordVersion",
    "role",
    "adminPermissions",
    "disabled",
    "balancePaise",
    "bankDetails",
    "createdAt",
  ],
  markets: [
    "_id",
    "slug",
    "name",
    "openTime",
    "closeTime",
    "openBidLastTime",
    "closeBidLastTime",
    "timezone",
    "cutoffMinutes",
    "active",
    "saturdayOpen",
    "sundayOpen",
    "rateCard",
    "limits",
    "jodiChartUrl",
    "pannaChartUrl",
    "deletedAt",
  ],
  market_days: [
    "_id",
    "marketId",
    "date",
    "openPanna",
    "closePanna",
    "cancelled",
    "revision",
    "openDeclaredAt",
    "closeDeclaredAt",
    "openRevision",
    "closeRevision",
  ],
  bets: [
    "_id",
    "userId",
    "marketId",
    "date",
    "request",
    "slips",
    "totalStakePaise",
    "createdAt",
  ],
  wallet_entries: [
    "_id",
    "userId",
    "amountPaise",
    "balanceAfterPaise",
    "kind",
    "referenceId",
    "particulars",
    "createdAt",
  ],
  payment_orders: [
    "_id",
    "userId",
    "providerOrderId",
    "amountPaise",
    "status",
    "paymentUrl",
    "createdAt",
    "updatedAt",
  ],
  withdrawal_requests: [
    "_id",
    "userId",
    "amountPaise",
    "method",
    "paymentDetails",
    "status",
    "adminNote",
    "reviewedBy",
    "reviewedAt",
    "createdAt",
  ],
  bet_batches: [
    "_id",
    "userId",
    "requestId",
    "signature",
    "betIds",
    "createdAt",
  ],
  app_settings: [
    "_id",
    "minDepositPaise",
    "minWithdrawalPaise",
    "maxWithdrawalPaise",
    "withdrawalStart",
    "withdrawalEnd",
    "firstDepositBonusPercent",
    "referralBonusPaise",
    "whatsappNumber",
    "telegramLink",
    "withdrawTerms",
    "noticeTickerText",
    "noticeBoardHtml",
    "withdrawEnabled",
    "upiWithdrawEnabled",
    "whatsappEnabled",
    "telegramEnabled",
    "maintenanceMode",
  ],
  banners: [
    "_id",
    "title",
    "imageData",
    "linkUrl",
    "active",
    "sortOrder",
    "createdAt",
  ],
  landing_faqs: [
    "_id",
    "question",
    "answer",
    "active",
    "sortOrder",
    "createdAt",
    "updatedAt",
  ],
  notifications: ["_id", "title", "description", "topic", "active", "createdAt"],
  user_fcm_tokens: ["_id", "userId", "token", "platform", "updatedAt"],
  app_releases: [
    "_id",
    "versionCode",
    "versionName",
    "releaseNotes",
    "fileName",
    "storageName",
    "fileSizeBytes",
    "sha256",
    "forceUpdate",
    "active",
    "createdAt",
  ],
  user_status_logs: [
    "_id",
    "userId",
    "action",
    "reason",
    "actorId",
    "actorName",
    "createdAt",
  ],
};
const column = (field: string): string =>
  field === "_id"
    ? "id"
    : field.replace(/[A-Z]/g, (char) => `_${char.toLowerCase()}`);
const quoted = (field: string): string => `\`${column(field)}\``;

const pool = mysql.createPool({
  host: process.env.MYSQL_HOST ?? "127.0.0.1",
  port: Number(process.env.MYSQL_PORT ?? 3306),
  user: process.env.MYSQL_USER ?? "root",
  password: process.env.MYSQL_PASSWORD ?? "",
  database: process.env.MYSQL_DATABASE ?? "royal_club_matka",
  waitForConnections: true,
  connectionLimit: 10,
  timezone: "Z",
  supportBigNumbers: true,
  bigNumberStrings: false,
  decimalNumbers: true,
});
export const sqlPool = pool;

export interface ClientSession {
  connection: PoolConnection;
  withTransaction<T>(work: () => Promise<T>): Promise<T>;
}

export const client = {
  async withSession<T>(
    work: (session: ClientSession) => Promise<T>
  ): Promise<T> {
    const connection = await pool.getConnection();
    const session: ClientSession = {
      connection,
      async withTransaction<R>(transaction: () => Promise<R>): Promise<R> {
        await connection.query(
          "SET TRANSACTION ISOLATION LEVEL READ COMMITTED"
        );
        await connection.beginTransaction();
        try {
          const result = await transaction();
          await connection.commit();
          return result;
        } catch (error) {
          await connection.rollback();
          throw error;
        }
      },
    };
    try {
      return await work(session);
    } finally {
      connection.release();
    }
  },
  async close(): Promise<void> {
    await pool.end();
  },
};

interface Options {
  session?: ClientSession;
  projection?: Record<string, number>;
  upsert?: boolean;
  returnDocument?: "after" | "before";
  lock?: boolean;
}
type Filter = Record<string, unknown>;
type Update = Partial<
  Record<"$set" | "$inc" | "$unset" | "$setOnInsert", Record<string, unknown>>
>;

function encode(field: string, value: unknown): SqlValue {
  if (value === undefined || value === null) return null;
  if (value instanceof ObjectId) return value.toHexString();
  if (jsonFields.has(field)) return JSON.stringify(value);
  if (typeof value === "boolean") return value ? 1 : 0;
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    value instanceof Date
  )
    return value;
  throw new Error(`Unsupported value for ${field}.`);
}

function decode<T>(table: Table, row: RowDataPacket): T {
  const result: Record<string, unknown> = {};
  for (const field of columns[table]) {
    const value: unknown = row[column(field)];
    if (value === null || value === undefined) continue;
    if (idFields.has(field)) result[field] = new ObjectId(String(value));
    else if (field === "betIds")
      result[field] = (
        typeof value === "string"
          ? (JSON.parse(value) as string[])
          : (value as string[])
      ).map((id) => new ObjectId(id));
    else if (jsonFields.has(field))
      result[field] =
        typeof value === "string" ? (JSON.parse(value) as unknown) : value;
    else if (booleanFields.has(field)) result[field] = Boolean(value);
    else if (dateFields.has(field))
      result[field] = value instanceof Date ? value : new Date(String(value));
    else result[field] = value;
  }
  return result as T;
}

function where(filter: Filter = {}): { sql: string; values: SqlValue[] } {
  const parts: string[] = [];
  const values: SqlValue[] = [];
  for (const [field, expected] of Object.entries(filter)) {
    if (field === "$or") {
      const branches = (expected as Filter[]).map(where);
      parts.push(`(${branches.map((branch) => branch.sql).join(" OR ")})`);
      branches.forEach((branch) => values.push(...branch.values));
      continue;
    }
    if (!/^[a-zA-Z_]+$/.test(field)) throw new Error("Invalid query field.");
    if (
      expected &&
      typeof expected === "object" &&
      !(expected instanceof ObjectId) &&
      !(expected instanceof Date) &&
      !Array.isArray(expected)
    ) {
      for (const [operator, operand] of Object.entries(expected)) {
        if (operator === "$exists") {
          parts.push(`${quoted(field)} IS ${operand ? "NOT " : ""}NULL`);
          continue;
        }
        if (operator === "$in") {
          const items = operand as unknown[];
          parts.push(
            items.length
              ? `${quoted(field)} IN (${items.map(() => "?").join(",")})`
              : "FALSE"
          );
          values.push(...items.map((item) => encode(field, item)));
          continue;
        }
        if (operator !== "$lt") throw new Error("Unsupported query operator.");
        parts.push(`${quoted(field)} < ?`);
        values.push(encode(field, operand));
      }
    } else {
      parts.push(
        expected === null ? `${quoted(field)} IS NULL` : `${quoted(field)} = ?`
      );
      if (expected !== null) values.push(encode(field, expected));
    }
  }
  return { sql: parts.length ? parts.join(" AND ") : "TRUE", values };
}

function project<T>(item: T, projection?: Record<string, number>): T {
  if (!projection) return item;
  const copy = { ...item };
  for (const [field, include] of Object.entries(projection))
    if (!include) delete (copy as Record<string, unknown>)[field];
  return copy;
}

class Query<T> {
  private order = "";
  private count?: number;
  private offset = 0;
  constructor(
    private table: Table,
    private filter: Filter,
    private options: Options
  ) {}
  sort(fields: Record<string, number>): this {
    this.order = Object.entries(fields)
      .map(
        ([field, direction]) =>
          `${quoted(field)} ${direction < 0 ? "DESC" : "ASC"}`
      )
      .join(", ");
    return this;
  }
  limit(count: number): this {
    this.count = count;
    return this;
  }
  skip(count: number): this {
    this.offset = count;
    return this;
  }
  async toArray(): Promise<T[]> {
    const clause = where(this.filter);
    const order = this.order ? ` ORDER BY ${this.order}` : "";
    const paging =
      this.count === undefined && this.offset === 0
        ? ""
        : ` LIMIT ${this.count ?? 18446744073709551615} OFFSET ${this.offset}`;
    const executor = this.options.session?.connection ?? pool;
    const locking =
      this.options.session && this.options.lock ? " FOR UPDATE" : "";
    const [rows] = await executor.execute<RowDataPacket[]>(
      `SELECT * FROM \`${this.table}\` WHERE ${clause.sql}${order}${paging}${locking}`,
      clause.values
    );
    return rows.map((row) =>
      project(decode<T>(this.table, row), this.options.projection)
    );
  }
}

class SqlCollection<T extends { _id: ObjectId }> {
  constructor(private table: Table) {}
  find(filter: Filter = {}, options: Options = {}): Query<T> {
    return new Query<T>(this.table, filter, options);
  }
  async findOne(filter: Filter, options: Options = {}): Promise<T | null> {
    return (await this.find(filter, options).limit(1).toArray())[0] ?? null;
  }
  async insertOne(item: T, options: Options = {}): Promise<void> {
    const fields = columns[this.table].filter(
      (field) => (item as Record<string, unknown>)[field] !== undefined
    );
    const values = fields.map((field) =>
      encode(field, (item as Record<string, unknown>)[field])
    );
    const executor = options.session?.connection ?? pool;
    await executor.execute(
      `INSERT INTO \`${this.table}\` (${fields
        .map(quoted)
        .join(",")}) VALUES (${fields.map(() => "?").join(",")})`,
      values
    );
  }
  async insertMany(items: T[], options: Options = {}): Promise<void> {
    for (const item of items) await this.insertOne(item, options);
  }
  async updateOne(
    filter: Filter,
    update: Update,
    options: Options = {}
  ): Promise<{ modifiedCount: number }> {
    const clause = where(filter);
    const existing = options.upsert
      ? await this.findOne(filter, options)
      : null;
    const changes = { ...update.$set };
    for (const [field, value] of Object.entries(update.$inc ?? {}))
      changes[field] = { increment: value };
    for (const field of Object.keys(update.$unset ?? {})) changes[field] = null;
    const assignments = Object.entries(changes).map(([field, value]) =>
      value && typeof value === "object" && "increment" in value
        ? `${quoted(field)} = COALESCE(${quoted(field)}, 0) + ?`
        : `${quoted(field)} = ?`
    );
    const values = Object.entries(changes).map(([field, value]) =>
      value && typeof value === "object" && "increment" in value
        ? Number(value.increment)
        : encode(field, value)
    );
    const executor = options.session?.connection ?? pool;
    const [result] = assignments.length
      ? await executor.execute<ResultSetHeader>(
          `UPDATE \`${this.table}\` SET ${assignments.join(", ")} WHERE ${
            clause.sql
          } LIMIT 1`,
          [...values, ...clause.values]
        )
      : [{ affectedRows: 0 } as ResultSetHeader];
    if (result.affectedRows || !options.upsert || existing)
      return { modifiedCount: result.affectedRows };
    const base: Record<string, unknown> = {};
    for (const [field, value] of Object.entries(filter))
      if (
        !field.startsWith("$") &&
        (!value || typeof value !== "object" || value instanceof ObjectId)
      )
        base[field] = value;
    Object.assign(base, update.$setOnInsert, update.$set);
    for (const [field, amount] of Object.entries(update.$inc ?? {}))
      base[field] = Number(base[field] ?? 0) + Number(amount);
    await this.insertOne(base as T, options);
    return { modifiedCount: 1 };
  }
  async findOneAndUpdate(
    filter: Filter,
    update: Update,
    options: Options = {}
  ): Promise<T | null> {
    const before = await this.findOne(filter, {
      ...options,
      lock: Boolean(options.session),
    });
    if (!before && !options.upsert) return null;
    await this.updateOne(filter, update, options);
    if (options.returnDocument === "before") return before;
    const id = before?._id ?? update.$setOnInsert?._id;
    return id
      ? this.findOne({ _id: id }, options)
      : this.findOne(filter, options);
  }
  async deleteOne(
    filter: Filter,
    options: Options = {}
  ): Promise<{ deletedCount: number }> {
    const clause = where(filter);
    const executor = options.session?.connection ?? pool;
    const [result] = await executor.execute<ResultSetHeader>(
      `DELETE FROM \`${this.table}\` WHERE ${clause.sql} LIMIT 1`,
      clause.values
    );
    return { deletedCount: result.affectedRows };
  }
  async deleteMany(
    filter: Filter,
    options: Options = {}
  ): Promise<{ deletedCount: number }> {
    const clause = where(filter);
    const executor = options.session?.connection ?? pool;
    const [result] = await executor.execute<ResultSetHeader>(
      `DELETE FROM \`${this.table}\` WHERE ${clause.sql}`,
      clause.values
    );
    return { deletedCount: result.affectedRows };
  }
  async countDocuments(filter: Filter = {}): Promise<number> {
    const clause = where(filter);
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT COUNT(*) AS total FROM \`${this.table}\` WHERE ${clause.sql}`,
      clause.values
    );
    return Number(rows[0]?.total ?? 0);
  }
}

export function collections() {
  return {
    users: new SqlCollection<User>("users"),
    markets: new SqlCollection<Market>("markets"),
    days: new SqlCollection<MarketDay>("market_days"),
    bets: new SqlCollection<Bet>("bets"),
    entries: new SqlCollection<WalletEntry>("wallet_entries"),
    paymentOrders: new SqlCollection<PaymentOrder>("payment_orders"),
    withdrawalRequests: new SqlCollection<WithdrawalRequest>("withdrawal_requests"),
    batches: new SqlCollection<BetBatch>("bet_batches"),
    settings: new SqlCollection<AppSettings>("app_settings"),
    banners: new SqlCollection<Banner>("banners"),
    landingFaqs: new SqlCollection<LandingFaq>("landing_faqs"),
    notifications: new SqlCollection<Notification>("notifications"),
    fcmTokens: new SqlCollection<UserFcmToken>("user_fcm_tokens"),
    appReleases: new SqlCollection<AppRelease>("app_releases"),
    userStatusLogs: new SqlCollection<UserStatusLog>("user_status_logs"),
  };
}

const schema = [
  `CREATE TABLE IF NOT EXISTS users (id CHAR(24) PRIMARY KEY, email VARCHAR(255) UNIQUE, name VARCHAR(80), phone VARCHAR(10) UNIQUE, referral_code VARCHAR(16) UNIQUE, referred_by CHAR(24), password_hash VARCHAR(255) NOT NULL, password_version INT NOT NULL DEFAULT 0, role ENUM('admin','player') NOT NULL, admin_permissions JSON, disabled BOOLEAN NOT NULL DEFAULT FALSE, balance_paise BIGINT NOT NULL DEFAULT 0, created_at DATETIME(3) NOT NULL, INDEX idx_users_role_created (role, created_at), FOREIGN KEY (referred_by) REFERENCES users(id)) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS markets (id CHAR(24) PRIMARY KEY, slug VARCHAR(120) NOT NULL UNIQUE, name VARCHAR(120) NOT NULL, open_time CHAR(5) NOT NULL, close_time CHAR(5) NOT NULL, open_bid_last_time CHAR(5), close_bid_last_time CHAR(5), timezone VARCHAR(64) NOT NULL, cutoff_minutes INT NOT NULL, active BOOLEAN NOT NULL, saturday_open BOOLEAN NOT NULL DEFAULT TRUE, sunday_open BOOLEAN NOT NULL DEFAULT TRUE, rate_card JSON NOT NULL, limits JSON NOT NULL, jodi_chart_url VARCHAR(500), panna_chart_url VARCHAR(500), deleted_at DATETIME(3), INDEX idx_markets_active_time (active, open_time), INDEX idx_markets_deleted (deleted_at)) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS market_days (id CHAR(24) PRIMARY KEY, market_id CHAR(24) NOT NULL, date CHAR(10) NOT NULL, open_panna CHAR(3), close_panna CHAR(3), cancelled BOOLEAN NOT NULL DEFAULT FALSE, revision INT NOT NULL DEFAULT 0, open_declared_at DATETIME(3), close_declared_at DATETIME(3), open_revision INT, close_revision INT, UNIQUE KEY uq_market_day (market_id, date), FOREIGN KEY (market_id) REFERENCES markets(id)) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS bets (id CHAR(24) PRIMARY KEY, user_id CHAR(24) NOT NULL, market_id CHAR(24) NOT NULL, date CHAR(10) NOT NULL, request JSON NOT NULL, slips JSON NOT NULL, total_stake_paise BIGINT NOT NULL, created_at DATETIME(3) NOT NULL, INDEX idx_bets_market_day (market_id, date, created_at), INDEX idx_bets_user_created (user_id, created_at), FOREIGN KEY (user_id) REFERENCES users(id), FOREIGN KEY (market_id) REFERENCES markets(id)) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS wallet_entries (id CHAR(24) PRIMARY KEY, user_id CHAR(24) NOT NULL, amount_paise BIGINT NOT NULL, balance_after_paise BIGINT NOT NULL, kind VARCHAR(20) NOT NULL, reference_id VARCHAR(128) NOT NULL, particulars VARCHAR(500), created_at DATETIME(3) NOT NULL, UNIQUE KEY uq_wallet_reference (kind, reference_id, user_id), INDEX idx_wallet_user_created (user_id, created_at), FOREIGN KEY (user_id) REFERENCES users(id)) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS payment_orders (id CHAR(24) PRIMARY KEY, user_id CHAR(24) NOT NULL, provider_order_id VARCHAR(64) NOT NULL, amount_paise BIGINT NOT NULL, status ENUM('processing','paid','failed') NOT NULL, payment_url VARCHAR(1000), created_at DATETIME(3) NOT NULL, updated_at DATETIME(3) NOT NULL, UNIQUE KEY uq_payment_provider_order (provider_order_id), INDEX idx_payment_user_created (user_id, created_at), INDEX idx_payment_status_updated (status, updated_at), FOREIGN KEY (user_id) REFERENCES users(id)) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS withdrawal_requests (id CHAR(24) PRIMARY KEY, user_id CHAR(24) NOT NULL, amount_paise BIGINT NOT NULL, method ENUM('bank','upi') NOT NULL, payment_details JSON NOT NULL, status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending', admin_note VARCHAR(255), reviewed_by CHAR(24), reviewed_at DATETIME(3), created_at DATETIME(3) NOT NULL, INDEX idx_withdrawal_status_created (status, created_at), INDEX idx_withdrawal_user_created (user_id, created_at), FOREIGN KEY (user_id) REFERENCES users(id)) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS bet_batches (id CHAR(24) PRIMARY KEY, user_id CHAR(24) NOT NULL, request_id VARCHAR(128) NOT NULL, signature TEXT NOT NULL, bet_ids JSON NOT NULL, created_at DATETIME(3) NOT NULL, UNIQUE KEY uq_batch_request (user_id, request_id), FOREIGN KEY (user_id) REFERENCES users(id)) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS registration_challenges (id CHAR(24) PRIMARY KEY, phone VARCHAR(10) NOT NULL UNIQUE, name VARCHAR(80) NOT NULL, password_hash VARCHAR(255) NOT NULL, code_hash CHAR(64) NOT NULL, expires_at DATETIME(3) NOT NULL, last_sent_at DATETIME(3) NOT NULL, attempts TINYINT UNSIGNED NOT NULL DEFAULT 0, INDEX idx_registration_expiry (expires_at)) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS password_reset_challenges (id CHAR(24) PRIMARY KEY, user_id CHAR(24) NOT NULL UNIQUE, code_hash CHAR(64), token_hash CHAR(64), expires_at DATETIME(3) NOT NULL, last_sent_at DATETIME(3) NOT NULL, attempts TINYINT UNSIGNED NOT NULL DEFAULT 0, INDEX idx_reset_expiry (expires_at), FOREIGN KEY (user_id) REFERENCES users(id)) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS app_settings (id CHAR(24) PRIMARY KEY, min_deposit_paise BIGINT NOT NULL, min_withdrawal_paise BIGINT NOT NULL, max_withdrawal_paise BIGINT NOT NULL, withdrawal_start CHAR(5) NOT NULL, withdrawal_end CHAR(5) NOT NULL, first_deposit_bonus_percent TINYINT UNSIGNED NOT NULL DEFAULT 0, referral_bonus_paise BIGINT NOT NULL DEFAULT 0, whatsapp_number VARCHAR(20) NOT NULL DEFAULT '919999999999', telegram_link VARCHAR(500) NOT NULL DEFAULT 'https://t.me/RoyalClubMatka', withdraw_terms TEXT, notice_ticker_text VARCHAR(500), notice_board_html TEXT, withdraw_enabled BOOLEAN NOT NULL DEFAULT TRUE, upi_withdraw_enabled BOOLEAN NOT NULL DEFAULT TRUE, whatsapp_enabled BOOLEAN NOT NULL DEFAULT TRUE, telegram_enabled BOOLEAN NOT NULL DEFAULT TRUE, maintenance_mode BOOLEAN NOT NULL DEFAULT FALSE) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS banners (id CHAR(24) PRIMARY KEY, title VARCHAR(120) NOT NULL, image_data LONGTEXT NOT NULL, link_url VARCHAR(500), active BOOLEAN NOT NULL DEFAULT TRUE, sort_order INT NOT NULL DEFAULT 0, created_at DATETIME(3) NOT NULL, INDEX idx_banners_active_sort (active, sort_order)) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS landing_faqs (id CHAR(24) PRIMARY KEY, question VARCHAR(300) NOT NULL, answer VARCHAR(3000) NOT NULL, active BOOLEAN NOT NULL DEFAULT TRUE, sort_order INT NOT NULL DEFAULT 0, created_at DATETIME(3) NOT NULL, updated_at DATETIME(3) NOT NULL, UNIQUE KEY uq_landing_faqs_question (question), INDEX idx_landing_faqs_active_sort (active, sort_order)) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS notifications (id CHAR(24) PRIMARY KEY, title VARCHAR(160) NOT NULL, description TEXT NOT NULL, topic VARCHAR(80) NOT NULL DEFAULT 'all', active BOOLEAN NOT NULL DEFAULT TRUE, created_at DATETIME(3) NOT NULL, INDEX idx_notifications_active_created (active, created_at), INDEX idx_notifications_topic (topic)) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS user_fcm_tokens (id CHAR(24) PRIMARY KEY, user_id CHAR(24) NOT NULL, token VARCHAR(512) NOT NULL UNIQUE, platform VARCHAR(20) NOT NULL DEFAULT 'android', updated_at DATETIME(3) NOT NULL, INDEX idx_user_fcm_tokens_user (user_id), FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS app_releases (id CHAR(24) PRIMARY KEY, version_code INT NOT NULL, version_name VARCHAR(40) NOT NULL, release_notes TEXT NOT NULL, file_name VARCHAR(255) NOT NULL, storage_name VARCHAR(255) NOT NULL, file_size_bytes BIGINT NOT NULL, sha256 CHAR(64) NOT NULL, force_update BOOLEAN NOT NULL DEFAULT FALSE, active BOOLEAN NOT NULL DEFAULT TRUE, created_at DATETIME(3) NOT NULL, INDEX idx_app_releases_active_version (active, version_code, created_at)) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS user_status_logs (id CHAR(24) PRIMARY KEY, user_id CHAR(24) NOT NULL, action ENUM('block','unblock') NOT NULL, reason VARCHAR(500) NOT NULL, actor_id CHAR(24) NOT NULL, actor_name VARCHAR(255) NOT NULL, created_at DATETIME(3) NOT NULL, INDEX idx_user_status_user_created (user_id, created_at), FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE, FOREIGN KEY (actor_id) REFERENCES users(id)) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS admin_sidebar_views (id CHAR(24) PRIMARY KEY, admin_id CHAR(24) NOT NULL, tab VARCHAR(40) NOT NULL, last_seen_at DATETIME(3) NOT NULL, UNIQUE KEY uq_admin_sidebar_tab (admin_id, tab), FOREIGN KEY (admin_id) REFERENCES users(id) ON DELETE CASCADE) ENGINE=InnoDB`,
];

export async function connectDatabase(): Promise<
  ReturnType<typeof collections>
> {
  try {
    for (const statement of schema) await pool.query(statement);
    const [faqRows] = await pool.query<RowDataPacket[]>(
      "SELECT COUNT(*) AS total FROM landing_faqs"
    );
    if (Number(faqRows[0]?.total ?? 0) === 0) {
      const defaultFaqs = [
        [
          "What is Royal Club Pro?",
          "Royal Club Pro is our Matka gaming app with live markets, results, charts and secure wallet access.",
        ],
        [
          "Which games are available on Royal Club Pro?",
          "The available game markets and current timings are listed on the landing page and update automatically from the Royal Club Pro server.",
        ],
        [
          "How do I download the app?",
          "Use the Download App button to get the latest APK currently published in the Royal Club Pro admin panel.",
        ],
        [
          "What are the minimum deposit and withdrawal amounts?",
          "Open the app wallet screen to view the currently configured minimum deposit and withdrawal limits.",
        ],
        [
          "Why choose Royal Club Pro?",
          "Rates, market timings and results are synchronized directly with the Royal Club Pro app and updated automatically.",
        ],
      ] as const;
      const now = new Date();
      for (const [sortOrder, [question, answer]] of defaultFaqs.entries()) {
        await pool.execute(
          "INSERT IGNORE INTO landing_faqs (id, question, answer, active, sort_order, created_at, updated_at) VALUES (?, ?, ?, TRUE, ?, ?, ?)",
          [new ObjectId().toHexString(), question, answer, sortOrder, now, now]
        );
      }
    }
    const [permissionsColumn] = await pool.execute<RowDataPacket[]>(
      "SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'admin_permissions' LIMIT 1"
    );
    if (permissionsColumn.length === 0)
      await pool.query("ALTER TABLE users ADD COLUMN admin_permissions JSON");
    const [marketDeletedColumn] = await pool.execute<RowDataPacket[]>(
      "SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'markets' AND COLUMN_NAME = 'deleted_at' LIMIT 1"
    );
    if (marketDeletedColumn.length === 0) {
      await pool.query("ALTER TABLE markets ADD COLUMN deleted_at DATETIME(3)");
      await pool.query("ALTER TABLE markets ADD INDEX idx_markets_deleted (deleted_at)");
    }
    const [whatsappColumn] = await pool.execute<RowDataPacket[]>(
      "SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'app_settings' AND COLUMN_NAME = 'whatsapp_number' LIMIT 1"
    );
    if (whatsappColumn.length === 0)
      await pool.query(
        "ALTER TABLE app_settings ADD COLUMN whatsapp_number VARCHAR(20) NOT NULL DEFAULT '919999999999'"
      );
    const [telegramColumn] = await pool.execute<RowDataPacket[]>(
      "SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'app_settings' AND COLUMN_NAME = 'telegram_link' LIMIT 1"
    );
    if (telegramColumn.length === 0)
      await pool.query(
        "ALTER TABLE app_settings ADD COLUMN telegram_link VARCHAR(500) NOT NULL DEFAULT 'https://t.me/RoyalClubMatka'"
      );
    const [withdrawTermsColumn] = await pool.execute<RowDataPacket[]>(
      "SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'app_settings' AND COLUMN_NAME = 'withdraw_terms' LIMIT 1"
    );
    if (withdrawTermsColumn.length === 0)
      await pool.query("ALTER TABLE app_settings ADD COLUMN withdraw_terms TEXT");
    const [noticeTickerColumn] = await pool.execute<RowDataPacket[]>(
      "SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'app_settings' AND COLUMN_NAME = 'notice_ticker_text' LIMIT 1"
    );
    if (noticeTickerColumn.length === 0)
      await pool.query(
        "ALTER TABLE app_settings ADD COLUMN notice_ticker_text VARCHAR(500)"
      );
    const [noticeBoardColumn] = await pool.execute<RowDataPacket[]>(
      "SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'app_settings' AND COLUMN_NAME = 'notice_board_html' LIMIT 1"
    );
    if (noticeBoardColumn.length === 0)
      await pool.query("ALTER TABLE app_settings ADD COLUMN notice_board_html TEXT");
    const appSettingFlags: readonly [string, string][] = [
      ["withdraw_enabled", "BOOLEAN NOT NULL DEFAULT TRUE"],
      ["upi_withdraw_enabled", "BOOLEAN NOT NULL DEFAULT TRUE"],
      ["whatsapp_enabled", "BOOLEAN NOT NULL DEFAULT TRUE"],
      ["telegram_enabled", "BOOLEAN NOT NULL DEFAULT TRUE"],
      ["maintenance_mode", "BOOLEAN NOT NULL DEFAULT FALSE"],
    ];
    for (const [colName, colDef] of appSettingFlags) {
      const [existingCol] = await pool.execute<RowDataPacket[]>(
        "SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'app_settings' AND COLUMN_NAME = ? LIMIT 1",
        [colName]
      );
      if (existingCol.length === 0) {
        await pool.query(`ALTER TABLE app_settings ADD COLUMN ${colName} ${colDef}`);
      }
    }
    const data = collections();
    const defaultSettings = await data.settings.findOne({});
    if (!defaultSettings)
      await data.settings.insertOne({
        _id: new ObjectId(),
        minDepositPaise: 10_000,
        minWithdrawalPaise: 50_000,
        maxWithdrawalPaise: 5_000_000,
        withdrawalStart: "09:00",
        withdrawalEnd: "23:59",
        firstDepositBonusPercent: 0,
        referralBonusPaise: 0,
        whatsappNumber: "919999999999",
        telegramLink: "https://t.me/RoyalClubMatka",
        withdrawEnabled: true,
        upiWithdrawEnabled: true,
        whatsappEnabled: true,
        telegramEnabled: true,
        maintenanceMode: false,
      });
    for (const tableName of ["users", "registration_challenges"] as const) {
      const [dobColumn] = await pool.execute<RowDataPacket[]>(
        "SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = 'dob' LIMIT 1",
        [tableName]
      );
      if (dobColumn.length > 0) {
        await pool.query(`ALTER TABLE ${tableName} DROP COLUMN dob`);
      }
    }
    const [jodiColumn] = await pool.execute<RowDataPacket[]>(
      "SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'markets' AND COLUMN_NAME = 'jodi_chart_url' LIMIT 1"
    );
    if (jodiColumn.length === 0)
      await pool.query(
        "ALTER TABLE markets ADD COLUMN jodi_chart_url VARCHAR(500)"
      );
    const [pannaColumn] = await pool.execute<RowDataPacket[]>(
      "SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'markets' AND COLUMN_NAME = 'panna_chart_url' LIMIT 1"
    );
    if (pannaColumn.length === 0)
      await pool.query(
        "ALTER TABLE markets ADD COLUMN panna_chart_url VARCHAR(500)"
      );
    const [topicColumn] = await pool.execute<RowDataPacket[]>(
      "SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'notifications' AND COLUMN_NAME = 'topic' LIMIT 1"
    );
    if (topicColumn.length === 0)
      await pool.query(
        "ALTER TABLE notifications ADD COLUMN topic VARCHAR(80) NOT NULL DEFAULT 'all'"
      );
    const [bankDetailsColumn] = await pool.execute<RowDataPacket[]>(
      "SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'bank_details' LIMIT 1"
    );
    if (bankDetailsColumn.length === 0)
      await pool.query("ALTER TABLE users ADD COLUMN bank_details JSON");
    const [openBidLastColumn] = await pool.execute<RowDataPacket[]>(
      "SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'markets' AND COLUMN_NAME = 'open_bid_last_time' LIMIT 1"
    );
    if (openBidLastColumn.length === 0)
      await pool.query("ALTER TABLE markets ADD COLUMN open_bid_last_time CHAR(5)");
    const [closeBidLastColumn] = await pool.execute<RowDataPacket[]>(
      "SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'markets' AND COLUMN_NAME = 'close_bid_last_time' LIMIT 1"
    );
    if (closeBidLastColumn.length === 0)
      await pool.query("ALTER TABLE markets ADD COLUMN close_bid_last_time CHAR(5)");
    const [saturdayOpenColumn] = await pool.execute<RowDataPacket[]>(
      "SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'markets' AND COLUMN_NAME = 'saturday_open' LIMIT 1"
    );
    if (saturdayOpenColumn.length === 0)
      await pool.query(
        "ALTER TABLE markets ADD COLUMN saturday_open BOOLEAN NOT NULL DEFAULT TRUE"
      );
    const [sundayOpenColumn] = await pool.execute<RowDataPacket[]>(
      "SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'markets' AND COLUMN_NAME = 'sunday_open' LIMIT 1"
    );
    if (sundayOpenColumn.length === 0)
      await pool.query(
        "ALTER TABLE markets ADD COLUMN sunday_open BOOLEAN NOT NULL DEFAULT TRUE"
      );
    const [particularsColumn] = await pool.execute<RowDataPacket[]>(
      "SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'wallet_entries' AND COLUMN_NAME = 'particulars' LIMIT 1"
    );
    if (particularsColumn.length === 0)
      await pool.query("ALTER TABLE wallet_entries ADD COLUMN particulars VARCHAR(500)");
    return collections();
  } catch (error) {
    await pool.end();
    throw error;
  }
}
