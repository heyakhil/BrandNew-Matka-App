import assert from "node:assert/strict";
import { test } from "node:test";
import { ObjectId, type Market, type MarketDay } from "../src/db.ts";
import { bettingPhase, marketDate } from "../src/game.ts";
import { DEFAULT_RATE_CARD, DEFAULT_STAKE_LIMITS } from "../src/matka-rules/index.ts";

const market: Market = {
  _id: new ObjectId(),
  slug: "overnight",
  name: "Overnight",
  openTime: "21:00",
  closeTime: "02:00",
  openBidLastTime: "20:50",
  closeBidLastTime: "01:50",
  timezone: "Asia/Kolkata",
  cutoffMinutes: 10,
  active: true,
  rateCard: DEFAULT_RATE_CARD,
  limits: DEFAULT_STAKE_LIMITS,
};

test("overnight bids keep the opening date until the next-day close", () => {
  for (const [time, date, phase] of [
    ["2026-11-27T20:49:00+05:30", "2026-11-27", "preOpen"],
    ["2026-11-27T20:50:00+05:30", "2026-11-27", "afterOpenCutoff"],
    ["2026-11-27T23:59:00+05:30", "2026-11-27", "afterOpenCutoff"],
    ["2026-11-28T00:00:00+05:30", "2026-11-27", "afterOpenCutoff"],
    ["2026-11-28T01:49:00+05:30", "2026-11-27", "afterOpenCutoff"],
    ["2026-11-28T01:50:00+05:30", "2026-11-27", "closed"],
    ["2026-11-28T01:59:59+05:30", "2026-11-27", "closed"],
    ["2026-11-28T02:00:00+05:30", "2026-11-28", "preOpen"],
  ] as const) {
    assert.equal(marketDate(new Date(time), market), date, time);
    assert.equal(bettingPhase(new Date(time), market, null), phase, time);
  }
});

test("weekend availability uses the opening date, including after midnight", () => {
  const schedule = { ...market, saturdayOpen: false, sundayOpen: true };
  assert.equal(bettingPhase(new Date("2026-11-28T00:30:00+05:30"), schedule, null), "afterOpenCutoff");
  assert.equal(bettingPhase(new Date("2026-11-28T02:00:00+05:30"), schedule, null), "cancelled");
  assert.equal(bettingPhase(new Date("2026-11-29T00:30:00+05:30"), schedule, null), "cancelled");
  assert.equal(bettingPhase(new Date("2026-11-29T02:00:00+05:30"), schedule, null), "preOpen");
});

test("close cutoffs before midnight and midnight closes keep their session boundaries", () => {
  const nearMidnight = { ...market, closeTime: "00:05", closeBidLastTime: "23:55" };
  assert.equal(bettingPhase(new Date("2026-11-27T23:54:00+05:30"), nearMidnight, null), "afterOpenCutoff");
  assert.equal(bettingPhase(new Date("2026-11-28T00:00:00+05:30"), nearMidnight, null), "closed");
  assert.equal(marketDate(new Date("2026-11-28T00:00:00+05:30"), nearMidnight), "2026-11-27");
  assert.equal(bettingPhase(new Date("2026-11-28T00:05:00+05:30"), nearMidnight, null), "preOpen");
  const midnight = { ...nearMidnight, closeTime: "00:00", closeBidLastTime: "23:50" };
  assert.equal(marketDate(new Date("2026-11-28T00:00:00+05:30"), midnight), "2026-11-28");
  assert.equal(bettingPhase(new Date("2026-11-28T00:00:00+05:30"), midnight, null), "preOpen");
});

test("overnight date handling crosses month and year boundaries in the market timezone", () => {
  assert.equal(marketDate(new Date("2027-01-01T01:00:00+05:30"), market), "2026-12-31");
  assert.equal(marketDate(new Date("2026-12-01T01:00:00+05:30"), market), "2026-11-30");
  assert.equal(marketDate(new Date("2026-11-28T01:00:00Z"), { ...market, timezone: "UTC" }), "2026-11-27");
});

test("declared and cancelled overnight results remain locked after midnight", () => {
  const day: MarketDay = {
    _id: new ObjectId(), marketId: market._id, date: "2026-11-27",
    openPanna: "123", closePanna: "456", cancelled: false, revision: 1,
  };
  const now = new Date("2026-11-28T00:30:00+05:30");
  assert.equal(bettingPhase(now, market, day), "closed");
  assert.equal(bettingPhase(now, market, { ...day, cancelled: true }), "cancelled");
  assert.equal(bettingPhase(now, { ...market, active: false }, null), "cancelled");
});

test("ordinary daytime markets still respect their configured cutoffs", () => {
  const daytime = { ...market, openTime: "13:00", closeTime: "15:00", openBidLastTime: "12:50", closeBidLastTime: "14:50" };
  assert.equal(bettingPhase(new Date("2026-11-27T12:49:00+05:30"), daytime, null), "preOpen");
  assert.equal(bettingPhase(new Date("2026-11-27T12:50:00+05:30"), daytime, null), "afterOpenCutoff");
  assert.equal(bettingPhase(new Date("2026-11-27T14:50:00+05:30"), daytime, null), "closed");
});
