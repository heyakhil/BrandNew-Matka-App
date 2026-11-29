import assert from "node:assert/strict";
import { test } from "node:test";
import { ObjectId, type User } from "../src/db.ts";

test("refresh token verifies active player, rejects access tokens, disabled users, and stale password versions", async () => {
  process.env.JWT_SECRET =
    "test-jwt-secret-at-least-thirty-two-characters-long";
  const { issueRefreshToken, issueToken, verifyRefreshToken } = await import(
    "../src/auth.ts"
  );

  const player: User = {
    _id: new ObjectId(),
    name: "Test Player",
    phone: "9876543210",
    passwordHash: "hash",
    passwordVersion: 1,
    role: "player",
    disabled: false,
    balancePaise: 0,
    createdAt: new Date(),
  };

  const accessToken = await issueToken(player);
  const refreshToken = await issueRefreshToken(player);

  const valid = await verifyRefreshToken(
    refreshToken,
    async () => player,
    "player"
  );
  assert.equal(valid.status, 200);
  assert.equal(valid.user?._id.toHexString(), player._id.toHexString());

  const accessAsRefresh = await verifyRefreshToken(
    accessToken,
    async () => player,
    "player"
  );
  assert.equal(accessAsRefresh.status, 401);
  assert.equal(accessAsRefresh.user, null);

  const disabledOutcome = await verifyRefreshToken(
    refreshToken,
    async () => ({ ...player, disabled: true }),
    "player"
  );
  assert.equal(disabledOutcome.status, 403);
  assert.equal(disabledOutcome.user, null);

  const staleVersion = await verifyRefreshToken(
    refreshToken,
    async () => ({ ...player, passwordVersion: 2 }),
    "player"
  );
  assert.equal(staleVersion.status, 403);
  assert.equal(staleVersion.user, null);
});
