import test from "node:test";
import assert from "node:assert/strict";
import { factory } from "./factory.js";
test("construction requires delivery and twenty seconds in a bay", () => {
  assert.equal(factory(29).queue, 0);
  assert.equal(factory(30).queue, 1);
  assert.equal(factory(49).births.length, 0);
  assert.equal(factory(50).births.length, 1);
  assert.equal(factory(90).ore, 1);
});
test("resources balance through expansion and after offline catch-up", () => {
  let delivered = 0;
  for (let t = 0; t <= 1800; t++) {
    const s = factory(t);
    if (t && t % 30 === 0) delivered += 2 + s.teams;
    assert.equal(s.ore + s.spent, delivered);
    assert.equal(s.ice, s.ore);
    assert.equal(s.spent, 2 * (s.births.length + s.queue));
    assert.ok(s.ore >= 0 && s.queue <= s.capacity && s.capacity <= 4);
    assert.equal(s.miners + s.haulers + s.assemblers, s.births.length);
  }
  const end = factory(86400);
  assert.equal(end.births.length, 60);
  assert.equal(end.ore - factory(1800).ore, 22 * (2880 - 60));
});
