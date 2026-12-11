import assert from "node:assert/strict";
import { test } from "node:test";
import { ObjectId, type Bet, type MarketDay } from "../src/db.ts";
import { previewResultBets } from "../src/game.ts";
import {
  acceptBet,
  DEFAULT_RATE_CARD,
  DEFAULT_STAKE_LIMITS,
  type BetRequest,
} from "../src/matka-rules/index.ts";

const marketId = new ObjectId();
const userId = new ObjectId();
const date = "2026-11-23";

function bet(request: BetRequest): Bet {
  const accepted = acceptBet("preOpen", request, DEFAULT_RATE_CARD, DEFAULT_STAKE_LIMITS);
  return {
    _id: new ObjectId(),
    marketId,
    userId,
    date,
    request,
    totalStakePaise: accepted.totalStakePaise,
    slips: accepted.slips.map((slip) => ({
      ...slip,
      status: "pending",
      winningPaise: 0,
    })),
    createdAt: new Date("2026-11-23T00:00:00Z"),
  };
}

const openDay: MarketDay = {
  _id: new ObjectId(),
  marketId,
  date,
  openPanna: "479",
  cancelled: false,
  revision: 1,
};

test("open preview uses entered panna and locked rates without modifying bets", () => {
  const bets = [
    bet({ game: "single", side: "open", ank: 0, stakePaise: 1000 }),
    bet({ game: "sp", side: "open", panna: "479", stakePaise: 1000 }),
    bet({ game: "single", side: "open", ank: 1, stakePaise: 1000 }),
    bet({ game: "single", side: "close", ank: 0, stakePaise: 1000 }),
    bet({ game: "single", side: "open", ank: 0, stakePaise: 1000 }),
  ];
  bets[0].slips[0].lockedRate = { numerator: 12, denominator: 1 };
  bets[0].slips[0].status = "lost";
  bets[3].slips[0].winningPaise = 9500;
  bets[4].slips[0].status = "refunded";
  const before = structuredClone(bets.map((entry) => entry.slips));

  const preview = previewResultBets(bets, null, "open", "974");

  assert.deepEqual(preview.map((entry) => entry.slips[0].winningPaise), [
    12000, 140000, 0, 0, 0,
  ]);
  assert.deepEqual(bets.map((entry) => entry.slips), before);
  assert.equal(previewResultBets(bets, openDay, "open", "123")[0].slips[0].winningPaise, 0);
});

test("close preview includes close, jodi and sangam winners but not open or refunded slips", () => {
  const bets = [
    bet({ game: "single", side: "close", ank: 2, stakePaise: 1000 }),
    bet({ game: "jodi", jodi: "02", stakePaise: 1000 }),
    bet({ game: "halfSangam", variant: "openPannaCloseAnk", panna: "479", ank: 2, stakePaise: 1000 }),
    bet({ game: "fullSangam", openPanna: "479", closePanna: "499", stakePaise: 1000 }),
    bet({ game: "jodi", jodi: "01", stakePaise: 1000 }),
    bet({ game: "single", side: "open", ank: 0, stakePaise: 1000 }),
    bet({ game: "jodi", jodi: "02", stakePaise: 1000 }),
    bet({ game: "dp", side: "close", panna: "499", stakePaise: 1000 }),
  ];
  bets[1].slips[0].status = "lost";
  bets[5].slips[0].winningPaise = 9500;
  bets[6].slips[0].status = "refunded";

  const preview = previewResultBets(bets, openDay, "close", "994");

  assert.deepEqual(preview.map((entry) => entry.slips[0].winningPaise), [
    9500, 95000, 1000000, 10000000, 0, 0, 0, 280000,
  ]);
  assert.deepEqual(
    previewResultBets(bets, null, "close", "994").map((entry) => entry.slips[0].winningPaise),
    [9500, 0, 0, 0, 0, 0, 0, 280000]
  );
  assert.throws(
    () => previewResultBets(bets, { ...openDay, cancelled: true }, "close", "994"),
    /cancelled/
  );
});
