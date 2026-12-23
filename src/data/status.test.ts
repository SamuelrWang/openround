import assert from "node:assert/strict";
import { test } from "node:test";
import { stageOf } from "./status";

const rounds = (...names: string[]) => names.map((round) => ({ round }));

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
});
