import assert from "node:assert/strict";
import test from "node:test";
import { activeFilterKeys, buildExploreHref, parseExploreSearchParams, withoutFilter } from "../explore/search-params.ts";
import { formatDestinationType, formatRegion } from "./i18n.ts";

test("parses the first URL value and trims filters", () => {
  assert.deepEqual(parseExploreSearchParams({ q: ["  Mostar ", "ignored"], type: " grad ", region: undefined }), {
    q: "Mostar", type: "grad", region: "",
  });
});

test("builds shareable explore URLs and drops empty filters", () => {
  assert.equal(buildExploreHref({ q: "Banja Luka", type: "grad", region: "" }), "/explore?q=Banja+Luka&type=grad");
  assert.equal(buildExploreHref({}), "/explore");
});

test("localizes destination type labels", () => {
  assert.equal(formatDestinationType("planina", "bs"), "Planina");
  assert.equal(formatDestinationType("selo", "en"), "Village");
});

test("localizes the three entity regions and leaves other values as they are", () => {
  assert.equal(formatRegion("Federacija BiH", "bs"), "Federacija BiH");
  assert.equal(formatRegion("Federacija BiH", "en"), "Federation of BiH");
  assert.equal(formatRegion("Republika Srpska", "en"), "Republika Srpska");
  assert.equal(formatRegion("Brčko distrikt", "en"), "Brčko District");
  assert.equal(formatRegion("Nepoznata regija", "en"), "Nepoznata regija");
});

test("lists the active filters in URL order", () => {
  assert.deepEqual(activeFilterKeys({ q: "Mostar", type: "", region: "Federacija BiH" }), ["q", "region"]);
});

test("removes one filter and keeps the others in the URL", () => {
  assert.equal(buildExploreHref(withoutFilter({ q: "Mostar", type: "", region: "Federacija BiH" }, "q")), "/explore?region=Federacija+BiH");
});
