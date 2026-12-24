import test from "node:test";
import assert from "node:assert/strict";
import { colony } from "./civilization.js";
test("paired materials fund construction and crews recharge", () => {
  assert.equal(colony(29).stock, 0);
  assert.equal(colony(30).stock, 2);
  assert.equal(colony(60).stock, 0);
  assert.equal(colony(60).building, true);
  assert.equal(colony(73).stations, 4);
  assert.equal(colony(89).crews[0].task, "Charging");
  assert.equal(colony(90).crews[0].z, -5);
});
test("offline progression stays bounded and preserves surplus", () => {
  const s = colony(86400);
  assert.equal(s.stations, 12);
  assert.equal(s.stock, 2 * (2880 - 9));
  for (let i = 0; i < 330; i++) {
    const { crews } = colony(i);
    assert.equal(new Set(crews.map((b) => [b.x, b.z].join())).size, 4);
  }
});
test("crews stay at new stations", () =>
  assert.equal(colony(89).crews[0].z, colony(90).crews[0].z));
