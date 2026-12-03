import assert from "node:assert/strict";
import { test } from "node:test";
import {
  baseWeek,
  budgetForGoal,
  challengeGoal,
  isEventWeek,
  ladderRate,
  serviceDays,
} from "../../src/lib/placar/regua";
import { lad } from "./helpers";

test("ladderRate custo reproduz a régua de hoje", () => {
  assert.equal(Math.round(1000 * ladderRate(lad(20, { tier: "prata", limit: 25 }), false)!.rate), 55); // stretch
  assert.equal(Math.round(1000 * ladderRate(lad(40, { tier: "prata", limit: 25 }), false)!.rate), 38); // teto 37,5
});

test("ladderRate ROAS: teto, stretch e sem leitura", () => {
  assert.equal(Math.round(5000 * ladderRate(lad(3, { tier: "prata", limit: 6 }), true)!.rate), 22500);
  assert.equal(Math.round(5000 * ladderRate(lad(10.13, { tier: "ouro", limit: 8 }), true)!.rate), 55715);
  assert.equal(ladderRate(lad(null, { tier: "prata", limit: 6 }), true)!.rate, 6);
});

test("budgetForGoal sobe de 10 em 10", () => {
  assert.equal(budgetForGoal(100, 0.0625), 1600);
  assert.equal(budgetForGoal(101, 0.0625), 1620);
  assert.equal(budgetForGoal(30000, 6), 5000);
});

test("semana de evento pelo mês da quinta-feira", () => {
  assert.equal(isEventWeek("2026-11-02"), true);
  assert.equal(isEventWeek("2026-10-26"), false); // quinta 29/10
  assert.equal(isEventWeek("2026-11-30"), false); // quinta 03/12
});

test("baseWeek tira o evento da janela", () => {
  assert.equal(baseWeek("2026-11-23"), "2026-10-26");
  assert.equal(baseWeek("2026-12-21"), "2026-12-21");
  assert.equal(baseWeek("2027-05-24"), "2027-04-26");
  assert.equal(baseWeek("2027-06-14"), "2027-04-26");
});

test("serviceDays", () => {
  assert.deepEqual(serviceDays("2026-12", "2026-12-01", "2026-12-20"), { days: 20, total: 31 });
  assert.deepEqual(serviceDays("2027-02", null, null), { days: 28, total: 28 });
  assert.deepEqual(serviceDays("2026-12", "2026-12-10", null), { days: 22, total: 31 }); // só início
  assert.deepEqual(serviceDays("2026-12", "2026-11-20", "2027-01-05"), { days: 31, total: 31 }); // recortado ao mês
});

test("challengeGoal: casos de dezembro (spec, Peça 1c)", () => {
  const full = { soma: true, weeks: 4, days: 31, total: 31 };
  assert.equal(challengeGoal({ ...full, regua: 148, sum: 157 }).to, 188); // Ceani
  assert.deepEqual(challengeGoal({ ...full, regua: 90, sum: 57 }).review, false); // DAFE
  assert.equal(challengeGoal({ ...full, regua: 90, sum: 57 }).to, 90);
  assert.equal(challengeGoal({ ...full, regua: 679, sum: 578, days: 20 }).to, 448); // Removink, 20 de 31
  const k = challengeGoal({ ...full, regua: 420, sum: 159 }); // Klein
  assert.deepEqual([k.to, k.review], [420, true]);
});

test("challengeGoal: cobertura parcial, sem dado e taxa", () => {
  assert.equal(challengeGoal({ regua: 100, sum: 300, weeks: 3, soma: true, days: 30, total: 30 }).to, 480);
  assert.deepEqual(challengeGoal({ regua: 100, sum: 0, weeks: 0, soma: true, days: 30, total: 30 }), {
    to: 100,
    floor: null,
    delivered: null,
    review: false,
  });
  assert.equal(challengeGoal({ regua: 100, sum: 900, weeks: 4, soma: false, days: 30, total: 30 }).to, 100);
});

test("budgetForGoal de meta zero ou inválida é 0, nunca -0", () => {
  assert.ok(Object.is(budgetForGoal(0, 0.0625), 0));
  assert.ok(Object.is(budgetForGoal(-5, 0.0625), 0));
  assert.ok(Object.is(budgetForGoal(Number.NaN, 0.0625), 0));
});
