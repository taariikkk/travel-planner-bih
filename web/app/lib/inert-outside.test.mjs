import assert from "node:assert/strict";
import test from "node:test";
import { inertOutside } from "./inert-outside.ts";

/** Just enough of a document: elements that know their parent, their children and whether they are inert. */
function element(name, children = [], inert = false) {
  const node = { name, children, inert, parentElement: null, ownerDocument: null };
  for (const child of children) child.parentElement = node;
  return node;
}

function page() {
  const map = element("map", [element("canvas")]);
  const list = element("list");
  const notices = element("notices", [], true);
  const main = element("main", [element("plan", [list, map]), notices]);
  const header = element("header");
  const body = element("body", [header, main, element("footer")]);
  element("html", [element("head"), body]);
  const all = [];
  (function visit(node) { all.push(node); node.children.forEach(visit); })(body.parentElement);
  for (const node of all) node.ownerDocument = { body };
  const inert = () => all.filter((node) => node.inert).map((node) => node.name).sort();
  return { map, inert };
}

test("everything beside the element and its ancestors is out of reach, the element and its ancestors are not", () => {
  const { map, inert } = page();
  inertOutside(map);

  assert.deepEqual(inert(), ["footer", "header", "list", "notices"]);
});

test("the way back restores the page and keeps what was out of reach before", () => {
  const { map, inert } = page();
  const restore = inertOutside(map);
  restore();

  assert.deepEqual(inert(), ["notices"]);
});
