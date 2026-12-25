import assert from "node:assert/strict";
import test from "node:test";
import { lockPageScroll } from "./scroll-lock.ts";

const root = (clientWidth, style = {}) => ({ clientWidth, style: { overflow: "", scrollbarGutter: "", ...style } });

test("locking keeps a classic scrollbar's gutter so the page behind does not shift", () => {
  const html = root(1263);
  const unlock = lockPageScroll(html, 1280);
  assert.deepEqual(html.style, { overflow: "hidden", scrollbarGutter: "stable" });
  unlock();
  assert.deepEqual(html.style, { overflow: "", scrollbarGutter: "" });
});

test("a page under two layers stays locked until both are gone, whichever goes first", () => {
  for (const [first, second] of [[0, 1], [1, 0]]) {
    const html = root(1263);
    const unlock = [lockPageScroll(html, 1280), lockPageScroll(html, 1280)];
    unlock[first]();
    unlock[first]();
    assert.deepEqual(html.style, { overflow: "hidden", scrollbarGutter: "stable" });
    unlock[second]();
    assert.deepEqual(html.style, { overflow: "", scrollbarGutter: "" });
  }
});

test("locking adds no gutter when scrollbars overlay the page, and unlocking restores the old values", () => {
  const html = root(390, { overflow: "auto" });
  const unlock = lockPageScroll(html, 390);
  assert.deepEqual(html.style, { overflow: "hidden", scrollbarGutter: "" });
  unlock();
  assert.deepEqual(html.style, { overflow: "auto", scrollbarGutter: "" });
});
