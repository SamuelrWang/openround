import assert from "node:assert/strict";
import { test } from "node:test";
import { latestRound, stageOf } from "./status";

const rounds = (...names: string[]) => names.map((round, i) => ({ round, date: `2026-0${9 - i}-01` }));

test("a recorded stage wins over the rounds", () => {
  assert.equal(stageOf("Series A", rounds("Series B")), "Series A");
});

test("an undisclosed or missing stage reads the newest equity round", () => {
  assert.equal(stageOf("Undisclosed", rounds("Series E", "Series D")), "Series D+");
  assert.equal(stageOf(undefined, rounds("Series B", "Seed")), "Series B");
  assert.equal(stageOf("Undisclosed", rounds("Debt", "Grant", "Series C")), "Series C");
});

test("no rounds, or a newest round without a series, stays undisclosed", () => {
  assert.equal(stageOf("Undisclosed", []), "Undisclosed");
  assert.equal(stageOf("Undisclosed", rounds("Growth", "Series A")), "Undisclosed");
  assert.equal(stageOf("Undisclosed", rounds("Other", "Series B")), "Undisclosed");
});

test("two rounds on the same date: the later series counts", () => {
  const same = ["Seed", "Series A"].map((round) => ({ round, date: "2026-05-01" }));
  assert.equal(stageOf("Undisclosed", same), "Series A");
});

test("the page header names the round itself", () => {
  assert.equal(latestRound(rounds("Debt", "Series F", "Series E")), "Series F");
  assert.equal(latestRound(rounds("Other", "Series F")), null);
  assert.equal(latestRound([]), null);
});
