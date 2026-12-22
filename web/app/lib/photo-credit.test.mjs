import assert from "node:assert/strict";
import test from "node:test";
import { creditedPhoto, creditHtml } from "./photo-credit.ts";

const full = { author: " Mujo Hasanovic ", license: "CC BY-SA 4.0", url: "https://commons.wikimedia.org/wiki/File:Lukomir.jpg" };

test("creditedPhoto keeps a photo only with its full credit", () => {
  assert.deepEqual(creditedPhoto("https://upload.wikimedia.org/a.jpg", full), {
    src: "https://upload.wikimedia.org/a.jpg",
    credit: { author: "Mujo Hasanovic", license: "CC BY-SA 4.0", url: "https://commons.wikimedia.org/wiki/File:Lukomir.jpg" },
  });
  for (const credit of [null, { ...full, author: " " }, { ...full, license: "" }, { ...full, url: undefined }, { ...full, url: "javascript:alert(1)" }]) {
    assert.equal(creditedPhoto("https://upload.wikimedia.org/a.jpg", credit), null);
  }
  assert.equal(creditedPhoto("", full), null);
  assert.equal(creditedPhoto(null, full), null);
});

test("creditHtml escapes every value it puts into the map attribution", () => {
  assert.equal(
    creditHtml("Foto", { author: "<b>Ana</b> & Co", license: "CC \"BY\"", url: "https://example.org/?a=1&b='2'" }),
    '<a href="https://example.org/?a=1&amp;b=&#39;2&#39;" target="_blank" rel="noreferrer">Foto: &lt;b&gt;Ana&lt;/b&gt; &amp; Co, CC &quot;BY&quot;</a>',
  );
});

test("creditedPhoto keeps an https licence link and drops any other", () => {
  const credit = { ...full, licenseUrl: "https://unsplash.com/license" };
  assert.equal(creditedPhoto("https://images.unsplash.com/photo-1", credit).credit.licenseUrl, "https://unsplash.com/license");
  assert.equal(creditedPhoto("https://images.unsplash.com/photo-1", { ...full, licenseUrl: "javascript:alert(1)" }).credit.licenseUrl, undefined);
  assert.equal(creditedPhoto("https://images.unsplash.com/photo-1", { ...full, licenseUrl: null }).credit.licenseUrl, undefined);
});
