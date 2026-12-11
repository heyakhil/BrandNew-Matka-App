import "dotenv/config";
import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import { test } from "node:test";
import { ObjectId } from "../src/id.ts";
import {
  acceptBet,
  DEFAULT_RATE_CARD,
  DEFAULT_STAKE_LIMITS,
  type BetRequest,
} from "../src/matka-rules/index.ts";
import type { Bet, Market, User } from "../src/db.ts";

test(
  "bet, declaration, duplicate, reversal, correction and cancellation keep the wallet exact",
  { skip: !process.env.MYSQL_TEST_DATABASE },
  async (context) => {
    context.mock.timers.enable({ apis: ["Date"], now: new Date("2026-11-23T05:00:00.000Z") });
    try {
      process.env.MYSQL_DATABASE = process.env.MYSQL_TEST_DATABASE;
      process.env.JWT_SECRET =
        "integration-test-secret-at-least-thirty-two-characters";
      process.env.ADMIN_ORIGIN = "http://localhost:5173";
      process.env.PORT = "0";
      const { client, connectDatabase } = await import("../src/db.ts");
      const {
        adjustWallet,
        cancelMarketDay,
        declareResult,
        marketDate,
        placeBets,
        reverseResult,
      } = await import("../src/game.ts");
      try {
        const data = await connectDatabase();
        const suffix = new ObjectId().toHexString().slice(0, 10);
        const adminEmail = `admin-${suffix}@example.com`;
        const user: User = {
          _id: new ObjectId(),
          email: `player-${suffix}@example.com`,
          passwordHash: "unused",
          role: "player",
          disabled: false,
          balancePaise: 0,
          createdAt: new Date(),
        };
        const market: Market = {
          _id: new ObjectId(),
          slug: `test-${suffix}`,
          name: "Test",
          openTime: "23:00",
          closeTime: "23:59",
          timezone: "Asia/Kolkata",
          cutoffMinutes: 10,
          active: true,
          rateCard: DEFAULT_RATE_CARD,
          limits: DEFAULT_STAKE_LIMITS,
        };
        await data.users.insertOne(user);
        await data.markets.insertOne(market);
        await adjustWallet(data, user._id, 100_000, "payment-test-001");
        const date = marketDate(new Date(), market);
        const bets = await placeBets(
          data,
          user,
          market._id,
          [
            { game: "single", side: "open", ank: 0, stakePaise: 10_000 },
            { game: "jodi", jodi: "02", stakePaise: 10_000 },
          ],
          "test-request-id-001"
        );
        assert.equal(bets.length, 2);
        assert.equal(
          (await data.users.findOne({ _id: user._id }))?.balancePaise,
          80_000
        );
        const repeated = await placeBets(
          data,
          user,
          market._id,
          [
            { game: "single", side: "open", ank: 0, stakePaise: 10_000 },
            { game: "jodi", jodi: "02", stakePaise: 10_000 },
          ],
          "test-request-id-001"
        );
        assert.deepEqual(
          repeated.map((bet) => bet._id.toHexString()),
          bets.map((bet) => bet._id.toHexString())
        );
        assert.equal(
          (await data.users.findOne({ _id: user._id }))?.balancePaise,
          80_000
        );
        assert.deepEqual(
          await declareResult(data, market._id, date, "open", "974"),
          { line: "479-0", creditedPaise: 95_000, noop: false }
        );
        assert.equal(
          (await data.users.findOne({ _id: user._id }))?.balancePaise,
          175_000
        );
        assert.equal(
          (await declareResult(data, market._id, date, "open", "479")).noop,
          true
        );
        assert.equal(
          (await data.users.findOne({ _id: user._id }))?.balancePaise,
          175_000
        );
        assert.deepEqual(
          await declareResult(data, market._id, date, "close", "994"),
          { line: "479-02-499", creditedPaise: 950_000, noop: false }
        );
        assert.equal(
          (await data.users.findOne({ _id: user._id }))?.balancePaise,
          1_125_000
        );
        assert.equal(
          await reverseResult(data, market._id, date, "close"),
          950_000
        );
        assert.equal(
          (await data.users.findOne({ _id: user._id }))?.balancePaise,
          175_000
        );
        assert.deepEqual(
          await declareResult(data, market._id, date, "close", "458"),
          { line: "479-07-458", creditedPaise: 0, noop: false }
        );
        assert.equal(
          (await data.users.findOne({ _id: user._id }))?.balancePaise,
          175_000
        );
        assert.equal(await cancelMarketDay(data, market._id, date), 0);
        assert.equal(
          (await data.users.findOne({ _id: user._id }))?.balancePaise,
          175_000
        );
        const { hashPassword } = await import("../src/auth.ts");
        await data.users.insertOne({
          _id: new ObjectId(),
          email: adminEmail,
          passwordHash: await hashPassword("strong-password-123"),
          role: "admin",
          disabled: false,
          balancePaise: 0,
          createdAt: new Date(),
        });
        const { server } = await import("../src/index.ts");
        try {
          const address = server.address();
          if (!address || typeof address === "string")
            throw new Error("Server address unavailable.");
          const api = `http://127.0.0.1:${address.port}/api`;
          const login = await fetch(`${api}/admin/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              email: adminEmail,
              password: "strong-password-123",
            }),
          });
          assert.equal(login.status, 200);
          const cookie = login.headers.get("set-cookie")?.split(";")[0];
          if (!cookie?.startsWith("admin_token="))
            throw new Error("Admin cookie missing.");
          const session = await fetch(`${api}/admin/session`, {
            headers: { Cookie: cookie },
          });
          assert.equal(session.status, 200);
          await context.test("winner preview projects an undeclared result without changing settlement", async () => {
            const previewMarket: Market = {
              ...market,
              _id: new ObjectId(),
              slug: `preview-test-${suffix}`,
            };
            const previewBets = bets.map((bet) => ({
              ...bet,
              _id: new ObjectId(),
              marketId: previewMarket._id,
              slips: bet.slips.map((slip) => ({
                ...slip,
                status: "pending" as const,
                winningPaise: 0,
              })),
            }));
            await data.markets.insertOne(previewMarket);
            await data.bets.insertMany(previewBets);
            try {
              const params = new URLSearchParams({
                marketId: previewMarket._id.toHexString(),
                date,
                side: "open",
                panna: "974",
              });
              const url = `${api}/admin/results/winners-preview?${params}`;
              assert.equal((await fetch(url)).status, 401);
              const previewResponse = await fetch(url, { headers: { Cookie: cookie } });
              assert.equal(previewResponse.status, 200);
              const preview = await previewResponse.json() as {
                totalBiddingPaise: number;
                totalWinningPaise: number;
                winners: Array<{ winningPaise: number }>;
              };
              assert.equal(preview.totalBiddingPaise, 20_000);
              assert.equal(preview.totalWinningPaise, 95_000);
              assert.deepEqual(preview.winners.map((winner) => winner.winningPaise), [95_000]);
              assert.equal(await data.days.findOne({ marketId: previewMarket._id, date }), null);
              const unchanged = await data.bets.find({ marketId: previewMarket._id }).toArray();
              assert.ok(unchanged.every((bet) =>
                bet.slips.every((slip) => slip.status === "pending" && slip.winningPaise === 0)
              ));
              assert.equal((await data.users.findOne({ _id: user._id }))?.balancePaise, 175_000);
              params.set("side", "close");
              params.set("panna", "994");
              const closeResponse = await fetch(`${api}/admin/results/winners-preview?${params}`, {
                headers: { Cookie: cookie },
              });
              assert.equal(closeResponse.status, 200);
              const closePreview = await closeResponse.json() as {
                totalWinningPaise: number;
                requiresOpenPanna: boolean;
              };
              assert.equal(closePreview.totalWinningPaise, 0);
              assert.equal(closePreview.requiresOpenPanna, true);
            } finally {
              await data.bets.deleteMany({ marketId: previewMarket._id });
              await data.days.deleteMany({ marketId: previewMarket._id });
              await data.markets.deleteOne({ _id: previewMarket._id });
            }
          });
          await context.test("pending sangam records can be edited without changing their locked rates", async () => {
            const requests: BetRequest[] = [
              { game: "halfSangam", variant: "openAnkClosePanna", ank: 7, panna: "123", stakePaise: 1000 },
              { game: "halfSangam", variant: "openPannaCloseAnk", ank: 7, panna: "123", stakePaise: 1000 },
              { game: "fullSangam", openPanna: "123", closePanna: "456", stakePaise: 1000 },
            ];
            const sangamBets: Bet[] = requests.map((request) => {
              const accepted = acceptBet("preOpen", request, DEFAULT_RATE_CARD, DEFAULT_STAKE_LIMITS);
              return {
                _id: new ObjectId(), userId: user._id, marketId: market._id, date, request,
                totalStakePaise: accepted.totalStakePaise, createdAt: new Date(),
                slips: accepted.slips.map((slip) => ({ ...slip, status: "pending", winningPaise: 0 })),
              };
            });
            await data.bets.insertMany(sangamBets);
            try {
              const values = ["0994", "9742", "974994"];
              const displayed = ["0499", "4792", "479499"];
              for (const [index, bet] of sangamBets.entries()) {
                const recordsUrl = `${api}/admin/market/records?search=${bet._id.toHexString()}`;
                const beforeResponse: Response = await fetch(recordsUrl, { headers: { Cookie: cookie } });
                assert.equal(beforeResponse.status, 200);
                const before = await beforeResponse.json() as { rows: Array<{ editable: boolean; editValue: string }> };
                assert.equal(before.rows.length, 1);
                assert.equal(before.rows[0].editable, true);
                const updateUrl = `${api}/admin/market/records/${bet._id.toHexString()}/0`;
                const update = async (value: string): Promise<Response> => {
                  try {
                    return await fetch(updateUrl, {
                      method: "PATCH",
                      headers: { Cookie: cookie, Origin: "http://localhost:5173", "Content-Type": "application/json" },
                      body: JSON.stringify({ value }),
                    });
                  } catch (error) {
                    throw error;
                  }
                };
                assert.equal((await update("12")).status, 400);
                assert.equal((await update(values[index])).status, 204);
                const updated = await data.bets.findOne({ _id: bet._id });
                assert.ok(updated);
                assert.deepEqual(updated.slips[0].lockedRate, bet.slips[0].lockedRate);
                assert.equal(updated.slips[0].stakePaise, bet.slips[0].stakePaise);
                const afterResponse = await fetch(recordsUrl, { headers: { Cookie: cookie } });
                const after = await afterResponse.json() as { rows: Array<{ editValue: string }> };
                assert.equal(after.rows[0].editValue, displayed[index]);
                await data.bets.updateOne(
                  { _id: bet._id },
                  { $set: { slips: updated.slips.map((slip) => ({ ...slip, status: "won" })) } }
                );
                assert.equal((await update(values[index])).status, 409);
              }
            } finally {
              for (const bet of sangamBets) await data.bets.deleteOne({ _id: bet._id });
            }
          });
          await context.test("market deletion requires admin access and preserves market history", async () => {
            try {
              const emptyMarket: Market = {
                ...market,
                _id: new ObjectId(),
                slug: `delete-test-${suffix}`,
              };
              await data.markets.insertOne(emptyMarket);
              const deleteMarket = async (id: string, authenticated = true): Promise<Response> => {
                try {
                  return await fetch(`${api}/admin/markets/${id}`, {
                    method: "DELETE",
                    headers: authenticated
                      ? { Cookie: cookie, Origin: "http://localhost:5173" }
                      : {},
                  });
                } catch (error) {
                  throw error;
                }
              };
              try {
                assert.equal((await deleteMarket(emptyMarket._id.toHexString(), false)).status, 401);
                assert.ok(await data.markets.findOne({ _id: emptyMarket._id }));
                assert.equal((await deleteMarket("invalid-id")).status, 400);
                assert.equal((await deleteMarket(new ObjectId().toHexString())).status, 404);
                assert.equal((await deleteMarket(market._id.toHexString())).status, 204);
                const deletedSettledMarket = await data.markets.findOne({ _id: market._id });
                assert.equal(deletedSettledMarket?.active, false);
                assert.ok(deletedSettledMarket?.deletedAt);
                assert.equal((await data.bets.find({ marketId: market._id }).toArray()).length, 2);
                assert.equal((await data.users.findOne({ _id: user._id }))?.balancePaise, 175_000);
                assert.equal((await deleteMarket(market._id.toHexString())).status, 404);

                await data.days.insertOne({
                  _id: new ObjectId(),
                  marketId: emptyMarket._id,
                  date,
                  cancelled: false,
                  revision: 0,
                });
                assert.equal((await deleteMarket(emptyMarket._id.toHexString())).status, 204);
                assert.ok(await data.days.findOne({ marketId: emptyMarket._id }));
                assert.ok((await data.markets.findOne({ _id: emptyMarket._id }))?.deletedAt);
                assert.equal((await deleteMarket(emptyMarket._id.toHexString())).status, 404);

                const pendingMarket: Market = {
                  ...market,
                  _id: new ObjectId(),
                  slug: `pending-delete-test-${suffix}`,
                };
                await data.markets.insertOne(pendingMarket);
                await placeBets(data, user, pendingMarket._id, [
                  { game: "single", side: "open", ank: 3, stakePaise: 1_000 },
                ]);
                assert.equal(
                  (await data.users.findOne({ _id: user._id }))?.balancePaise,
                  174_000
                );
                assert.equal((await deleteMarket(pendingMarket._id.toHexString())).status, 204);
                assert.equal(
                  (await data.users.findOne({ _id: user._id }))?.balancePaise,
                  175_000
                );
                const deletedPendingBet = await data.bets.findOne({
                  marketId: pendingMarket._id,
                });
                assert.equal(deletedPendingBet?.slips[0]?.status, "refunded");
              } finally {
                await data.days.deleteMany({ marketId: emptyMarket._id });
                await data.markets.deleteOne({ _id: emptyMarket._id });
              }
            } catch (error) {
              throw error;
            }
          });
          const phone = String(randomInt(1_000_000_000, 9_999_999_998));
          const { startRegistration, verifyRegistration } = await import("../src/registration.ts");
          let sentOtp = "";
          const challengeId = await startRegistration({
            name: "Test Player", phone,
            password: "player-password-123", confirmPassword: "player-password-123",
          }, async (_phone, code) => { sentOtp = code; });
          assert.match(sentOtp, /^\d{4}$/);
          await assert.rejects(verifyRegistration(challengeId, sentOtp === "0000" ? "0001" : "0000"));
          const registered = await fetch(`${api}/auth/register/verify`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ challengeId, otp: sentOtp }),
          });
          assert.equal(registered.status, 201);
          const registration = (await registered.json()) as { token: string };
          const account = await fetch(`${api}/me`, {
            headers: { Authorization: `Bearer ${registration.token}` },
          });
          assert.equal(account.status, 200);
          const { name } = (await account.json()) as {
            name: string;
          };
          assert.equal(name, "Test Player");
          const playerLogin = await fetch(`${api}/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ phone, password: "player-password-123" }),
          });
          assert.equal(playerLogin.status, 200);
          const { startPasswordReset, verifyPasswordReset, finishPasswordReset } = await import("../src/passwordReset.ts");
          let resetOtp = "";
          const resetChallenge = await startPasswordReset(phone, async (_phone, code) => { resetOtp = code; });
          assert.match(resetOtp, /^\d{4}$/);
          await assert.rejects(verifyPasswordReset(resetChallenge, resetOtp === "0000" ? "0001" : "0000"));
          const verifiedReset = await fetch(`${api}/auth/password-reset/verify`, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ challengeId: resetChallenge, otp: resetOtp }),
          });
          assert.equal(verifiedReset.status, 200);
          const { resetToken } = (await verifiedReset.json()) as { resetToken: string };
          assert.match(resetToken, /^[\da-f]{64}$/);
          await assert.rejects(verifyPasswordReset(resetChallenge, resetOtp));
          await assert.rejects(finishPasswordReset(resetChallenge, "a".repeat(64), "new-password-123"));
          const finishedReset = await fetch(`${api}/auth/password-reset/finish`, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ challengeId: resetChallenge, resetToken,
              password: "new-password-123", confirmPassword: "new-password-123" }),
          });
          assert.equal(finishedReset.status, 204);
          await assert.rejects(finishPasswordReset(resetChallenge, resetToken, "new-password-123"));
          const oldLogin = await fetch(`${api}/auth/login`, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ phone, password: "player-password-123" }),
          });
          assert.equal(oldLogin.status, 401);
          const newLogin = await fetch(`${api}/auth/login`, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ phone, password: "new-password-123" }),
          });
          assert.equal(newLogin.status, 200);
          const priorDate = new Date(`${date}T00:00:00.000Z`);
          priorDate.setUTCDate(priorDate.getUTCDate() - 1);
          const apiDate = priorDate.toISOString().slice(0, 10);
          const declareBody = {
            marketId: market._id.toHexString(),
            date: apiDate,
            side: "open",
            panna: "479",
          };
          const declared = await fetch(`${api}/admin/results/declare`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Cookie: cookie,
              Origin: "http://localhost:5173",
            },
            body: JSON.stringify(declareBody),
          });
          assert.equal(declared.status, 200);
          const duplicate = await fetch(`${api}/admin/results/declare`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Cookie: cookie,
              Origin: "http://localhost:5173",
            },
            body: JSON.stringify({ ...declareBody, panna: "974" }),
          });
          assert.equal(duplicate.status, 200);
          assert.equal(
            ((await duplicate.json()) as { noop: boolean }).noop,
            true
          );
          const otherMarket: Market = {
            ...market,
            _id: new ObjectId(),
            slug: `off-test-${suffix}`,
          };
          await data.markets.insertOne(otherMarket);
          await placeBets(data, user, otherMarket._id, [
            { game: "single", side: "close", ank: 9, stakePaise: 1000 },
          ]);
          assert.equal(
            (await data.users.findOne({ _id: user._id }))?.balancePaise,
            174_000
          );
          const off = await fetch(`${api}/admin/markets/${otherMarket._id}`, {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Cookie: cookie,
              Origin: "http://localhost:5173",
            },
            body: JSON.stringify({ active: false }),
          });
          assert.equal(off.status, 200);
          assert.equal(
            (await data.users.findOne({ _id: user._id }))?.balancePaise,
            175_000
          );
          const wrongOrigin = await fetch(`${api}/admin/results/cancel`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Cookie: cookie,
              Origin: "http://evil.example",
            },
            body: JSON.stringify({ marketId: market._id.toHexString(), date }),
          });
          assert.equal(wrongOrigin.status, 403);
        } finally {
          await new Promise<void>((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve()))
          );
        }
      } finally {
        await client.close();
      }
    } catch (error) {
      throw error;
    }
  }
);
