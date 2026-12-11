import assert from "node:assert/strict";
import { test } from "node:test";
import { editSangamSlip } from "../src/game.ts";
import {
  acceptBet,
  buildFullResult,
  DEFAULT_RATE_CARD,
  DEFAULT_STAKE_LIMITS,
  settleSlip,
  type BetRequest,
} from "../src/matka-rules/index.ts";

test("sangam edits preserve the variant and settle using the changed numbers and locked rate", () => {
  const cases: Array<{ request: BetRequest; value: string; expected: string }> = [
    {
      request: { game: "halfSangam", variant: "openAnkClosePanna", ank: 7, panna: "123", stakePaise: 1000 },
      value: "0994",
      expected: "openAnkClosePanna",
    },
    {
      request: { game: "halfSangam", variant: "openPannaCloseAnk", ank: 7, panna: "123", stakePaise: 1000 },
      value: "9742",
      expected: "openPannaCloseAnk",
    },
    {
      request: { game: "fullSangam", openPanna: "123", closePanna: "456", stakePaise: 1000 },
      value: "974994",
      expected: "fullSangam",
    },
  ];
  for (const { request, value, expected } of cases) {
    const priced = acceptBet("preOpen", request, DEFAULT_RATE_CARD, DEFAULT_STAKE_LIMITS).slips[0];
    if (priced.slip.type !== "halfSangam" && priced.slip.type !== "fullSangam") {
      throw new Error("Expected a sangam slip.");
    }
    const updated = editSangamSlip(priced.slip, value);
    if (updated.type === "halfSangam") {
      assert.equal(updated.variant, expected);
      assert.equal(updated.panna, expected === "openAnkClosePanna" ? "499" : "479");
      assert.equal(updated.ank, expected === "openAnkClosePanna" ? 0 : 2);
    } else {
      assert.equal(expected, "fullSangam");
      assert.equal(updated.openPanna, "479");
      assert.equal(updated.closePanna, "499");
    }
    const outcome = settleSlip(buildFullResult("479", "499"), { ...priced, slip: updated });
    assert.equal(outcome.status, "won");
    assert.equal(outcome.winningPaise, expected === "fullSangam" ? 10_000_000 : 1_000_000);
    assert.equal(updated.stake, priced.slip.stake);
  }
});

test("sangam edits reject missing, extra and non-numeric digits", () => {
  const half = acceptBet("preOpen", {
    game: "halfSangam", variant: "openAnkClosePanna", panna: "123", ank: 0, stakePaise: 1000,
  }, DEFAULT_RATE_CARD, DEFAULT_STAKE_LIMITS).slips[0].slip;
  const full = acceptBet("preOpen", {
    game: "fullSangam", openPanna: "123", closePanna: "456", stakePaise: 1000,
  }, DEFAULT_RATE_CARD, DEFAULT_STAKE_LIMITS).slips[0].slip;
  if (half.type !== "halfSangam" || full.type !== "fullSangam") {
    throw new Error("Expected sangam slips.");
  }
  for (const value of ["123", "12345", "a123"]) {
    assert.throws(() => editSangamSlip(half, value), /Half sangam requires/);
  }
  for (const value of ["12345", "1234567", "123a56"]) {
    assert.throws(() => editSangamSlip(full, value), /Full sangam requires/);
  }
});
