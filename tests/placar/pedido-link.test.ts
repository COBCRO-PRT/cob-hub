import assert from "node:assert/strict";
import { test } from "node:test";
import { isSentinelId, outcomeParams, shortLinkTarget } from "../../src/lib/placar/pedido-link";

const now = new Date("2026-12-10T12:00:00-03:00");

test("isSentinelId", () => {
  assert.equal(isSentinelId("c8da6bcd-b732-4f7e-b913-236a125bc309"), true);
  assert.equal(isSentinelId("C8DA6BCD-B732-4F7E-B913-236A125BC309"), true);
  for (const s of ["klein", "", "c8da6bcd-b732-4f7e-b913"]) assert.equal(isSentinelId(s), false);
});

test("outcomeParams aceita só mês da janela e inteiro", () => {
  assert.deepEqual(outcomeParams({ mes: "2026-11", leads: "8" }, now), { month: "2026-11", leads: 8 });
  assert.deepEqual(outcomeParams({ mes: "2026-10", leads: "0" }, now), { month: "2026-10", leads: 0 });
  for (const sp of [
    { mes: "2026-09", leads: "8" },
    { mes: "2026-11", leads: "abc" },
    { mes: "2026-11", leads: "-1" },
    { mes: "2026-11", leads: "8.5" },
    { mes: "2026-11", leads: "100001" },
    { mes: ["2026-11"], leads: "8" },
    { mes: "2026-11" },
  ])
    assert.equal(outcomeParams(sp, now), null);
});

test("shortLinkTarget", () => {
  assert.equal(shortLinkTarget("klein", "abc123def0", { month: "2026-11", leads: 8 }), "/meta/klein/abc123def0?mes=2026-11&leads=8");
  assert.equal(shortLinkTarget("klein", "abc123def0", null), "/meta/klein/abc123def0");
});
