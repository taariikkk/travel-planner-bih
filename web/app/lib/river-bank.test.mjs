import assert from "node:assert/strict";
import test from "node:test";
import { BANK_REACH, bankOffset, riverLine, riverPath } from "./river-bank.ts";

const calm = { surge: 0, phase: 0, lean: 0, leanAt: 0 };
const numbers = (d) => d.match(/-?\d+(\.\d+)?/g).map(Number);
const points = (d) => numbers(d).reduce((all, value, index) => (index % 2 ? (all.at(-1).push(value), all) : [...all, [value]]), []);

test("the bank stays within its reach, however hard the water pushes", () => {
  for (const surge of [0, 0.5, 1]) for (const lean of [-0.2, 0, 1, 1.6]) for (const phase of [0, 2.4, 40]) {
    for (let along = 0; along <= 1200; along += 7) {
      const offset = bankOffset(along, { surge, phase, lean, leanAt: 500 });
      assert.ok(Math.abs(offset) < BANK_REACH, `${offset} at ${along}`);
    }
  }
});

test("the water reaches furthest beside the field in use and leaves the far bank alone", () => {
  const push = (along) => bankOffset(along, { ...calm, lean: 1, leanAt: 420 }) - bankOffset(along, calm);
  const pushes = Array.from({ length: 100 }, (_, index) => push(index * 10));
  const furthest = pushes.indexOf(Math.max(...pushes)) * 10;
  assert.ok(Math.abs(furthest - 420) <= 30, `furthest at ${furthest}`);
  assert.ok(push(420) > 20);
  assert.ok(Math.abs(push(900)) < 0.5);
});

test("a surge makes the wave taller", () => {
  const height = (surge) => Math.max(...Array.from({ length: 120 }, (_, index) => Math.abs(bankOffset(index * 8, { ...calm, surge }))));
  assert.ok(height(1) > height(0) * 1.8);
});

test("an upright river has both banks inside its box and runs from top to bottom", () => {
  const all = points(riverPath(800, 900, { ...calm, surge: 1, lean: 1, leanAt: 300 }, "upright"));
  for (const [x, y] of all) assert.ok(x >= 0 && x <= 800 && y >= 0 && y <= 900, `${x},${y}`);
  assert.equal(Math.min(...all.map(([, y]) => y)), 0);
  assert.equal(Math.max(...all.map(([, y]) => y)), 900);
  assert.ok(all.every(([x]) => x < 2 * BANK_REACH || x > 800 - 2 * BANK_REACH), "nothing cuts through the middle");
});

test("a band across a phone is wavy only below", () => {
  const all = points(riverPath(390, 340, { ...calm, surge: 1 }, "across"));
  assert.ok(all.every(([, y]) => y === 0 || y > 340 - 2 * BANK_REACH));
  assert.ok(all.some(([x, y]) => x === 0 && y === 0) && all.some(([x, y]) => x === 390 && y === 0));
  assert.equal(Math.max(...all.map(([x]) => x)), 390);
});

test("the depth lines follow the bank from inside the water", () => {
  const line = points(riverLine(390, 340, calm, "across", 10));
  const bank = points(riverPath(390, 340, calm, "across")).filter(([, y]) => y > 0);
  assert.ok(Math.abs(Math.max(...bank.map(([, y]) => y)) - Math.max(...line.map(([, y]) => y)) - 10) < 0.2);
  assert.equal(riverLine(800, 900, calm, "upright", 10).match(/M/g).length, 2);
});

test("a box without a size gives an empty path instead of broken numbers", () => {
  assert.equal(riverPath(0, 0, calm, "upright"), "");
  assert.equal(riverLine(0, 900, calm, "upright", 8), "");
});
