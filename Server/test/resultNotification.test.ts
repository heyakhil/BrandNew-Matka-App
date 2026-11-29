import assert from "node:assert/strict";
import { test } from "node:test";
import { buildFullResult, buildOpenResult } from "../src/matka-rules/index.ts";
import { formatResultDeclarationNotification } from "../src/notification.ts";

test("result declaration notification formats Open as XXX-X and Close as XXX-XX-XXX without Open/Close labels", () => {
  const openResult = buildOpenResult("120");
  const openNotif = formatResultDeclarationNotification("MAIN BAZAR", openResult.line);
  assert.deepEqual(openNotif, {
    title: "MAIN BAZAR",
    body: "120-3",
  });

  const closeResult = buildFullResult("339", "400");
  const closeNotif = formatResultDeclarationNotification("RAJDHANI NIGHT", closeResult.line);
  assert.deepEqual(closeNotif, {
    title: "RAJDHANI NIGHT",
    body: "339-54-400",
  });
});
