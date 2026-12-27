import assert from "node:assert/strict";
import test from "node:test";
import { ANY_DAY, freePath, minuteAt, skyAt, SKIES, stopHours, sunHeight, sunPath } from "./day-sky.ts";

/** Early January in Mostar, and the end of June. */
const WINTER = { rise: 448, set: 991 };
const SUMMER = { rise: 311, set: 1233 };
const stop = (time, minutes = 60) => ({ time, minutes });
const rising = (list) => list.every((value, index) => index === 0 || value > list[index - 1]);

test("the sky has six layers at every hour, and none of them jumps", () => {
  assert.equal(SKIES.length, 6);
  for (const sun of [WINTER, SUMMER, ANY_DAY]) {
    let before = skyAt(0, sun);
    for (let minute = 0; minute <= 1500; minute += 1) {
      const now = skyAt(minute, sun);
      assert.equal(now.length, 6);
      assert.equal(now[0], 1, "the lowest layer always covers the ground");
      now.forEach((strength, layer) => {
        assert.ok(strength >= 0 && strength <= 1);
        assert.ok(Math.abs(strength - before[layer]) < 0.03, `layer ${layer} jumps at ${minute}`);
      });
      before = now;
    }
  }
});

test("each part of the day has its own light", () => {
  const top = (minute) => SKIES[skyAt(minute, WINTER).findLastIndex((strength) => strength > 0.5)].name;
  assert.deepEqual([300, 445, 720, 960, 1015, 1200].map(top), ["before", "dawn", "day", "gold", "dusk", "night"]);
});

test("the sun is on the horizon when it rises and sets, highest between them and under it at night", () => {
  assert.equal(sunHeight(WINTER.rise, WINTER), 0);
  assert.ok(Math.abs(sunHeight(WINTER.set, WINTER)) < 1e-9);
  assert.ok(Math.abs(sunHeight((WINTER.rise + WINTER.set) / 2, WINTER) - 1) < 1e-9);
  for (const minute of [0, WINTER.rise - 10, WINTER.set + 10, 1400]) assert.ok(sunHeight(minute, WINTER) < 0);
  assert.equal(sunHeight(1400, WINTER), -0.5);
});

test("a stop with a time is met at that time, and the evening comes last", () => {
  assert.deepEqual(stopHours([stop("10:30"), stop("13:00", 75)], WINTER), [630, 780, 1101]);
});

test("stops without a time get an hour between the ones that have it", () => {
  const hours = stopHours([stop(null), stop(null), stop(null), stop("10:00"), stop(null)], WINTER);
  assert.equal(hours[3], 600);
  assert.ok(rising(hours));
  assert.ok(hours[0] >= 360);
});

test("the hours rise when times are out of order or after midnight", () => {
  assert.ok(rising(stopHours([stop("14:00"), stop("10:00"), stop("09:00")], SUMMER)));
  assert.deepEqual(stopHours([stop("22:30"), stop("01:15")], SUMMER).slice(0, 2), [1350, 1515]);
  assert.ok(rising(stopHours([stop("23:55"), stop(null), stop(null)], WINTER)));
});

test("one stop and fifteen long ones both fit in a day", () => {
  assert.equal(stopHours([stop(null)], WINTER).length, 2);
  const many = stopHours(Array.from({ length: 15 }, () => stop(null, 180)), WINTER);
  assert.equal(many.length, 16);
  assert.ok(rising(many));
  assert.ok(many.at(-1) <= 1440, `the evening is at ${many.at(-1)}`);
});

test("the sun goes from stop to stop, before the first one and past the evening", () => {
  const hours = stopHours([stop("10:30"), stop("13:00")], WINTER);
  const path = sunPath(hours, WINTER);
  hours.forEach((minute, index) => assert.ok(Math.abs(minuteAt(path, index / 3) - minute) < 1e-9));
  assert.ok(path[0][0] < 0 && path[0][1] < WINTER.rise);
  assert.ok(minuteAt(path, 1) > hours[2]);
  assert.equal(minuteAt(path, -5), path[0][1]);
  assert.equal(minuteAt(path, 5), path.at(-1)[1]);
});

test("a first stop in the dark still starts before it", () => {
  const path = sunPath(stopHours([stop("05:00")], WINTER), WINTER);
  assert.ok(rising(path.map(([, minute]) => minute)));
});

test("a free day only sees the light pass, from before sunrise until after sunset", () => {
  const path = freePath(WINTER);
  assert.ok(rising(path.map(([share]) => share)) && rising(path.map(([, minute]) => minute)));
  assert.ok(minuteAt(path, path[0][0]) < WINTER.rise);
  assert.ok(minuteAt(path, 1) > WINTER.set);
});

test("a day without a date has an even light of its own", () => {
  assert.equal((ANY_DAY.rise + ANY_DAY.set) / 2, 750);
  assert.ok(rising(stopHours([stop(null), stop("12:00")], ANY_DAY)));
});
