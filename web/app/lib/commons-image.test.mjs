import assert from "node:assert/strict";
import test from "node:test";
import { COMMONS_WIDTHS, commonsLoader, commonsThumbnail, commonsWidth, photoFocus, photoLoader, photoThumbnail } from "./commons-image.ts";

const ORIGINAL = "https://upload.wikimedia.org/wikipedia/commons/a/ab/Stari_most_%282%29.JPG";

test("commonsThumbnail asks for the next standard width of a Commons original", () => {
  assert.equal(commonsThumbnail(ORIGINAL, 900),
    "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Stari_most_%282%29.JPG/960px-Stari_most_%282%29.JPG");
});

test("commonsWidth rounds up to a standard Commons step and caps at 3840", () => {
  assert.deepEqual([1, 960, 961, 1921, 5000].map(commonsWidth), [120, 960, 1280, 3840, 3840]);
  assert.deepEqual([...COMMONS_WIDTHS], [120, 250, 330, 500, 960, 1280, 1920, 3840]);
});

test("commonsThumbnail refuses anything that is not a thumbable Commons original", () => {
  assert.equal(commonsThumbnail("https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/960px-X.jpg", 500), null);
  assert.equal(commonsThumbnail("https://example.org/a/ab/X.jpg", 500), null);
  assert.equal(commonsThumbnail("https://upload.wikimedia.org/wikipedia/commons/a/ab/Map.svg", 500), null);
  assert.equal(commonsThumbnail("https://upload.wikimedia.org/wikipedia/commons/a/ab/Scan.tif", 500), null);
  assert.equal(commonsThumbnail("http://upload.wikimedia.org/wikipedia/commons/a/ab/X.jpg", 500), null);
  assert.equal(commonsThumbnail("not a url", 500), null);
});

test("commonsThumbnail accepts jpeg, png and webp originals in any case", () => {
  assert.equal(commonsThumbnail("https://upload.wikimedia.org/wikipedia/commons/1/1f/Una.jpeg", 250),
    "https://upload.wikimedia.org/wikipedia/commons/thumb/1/1f/Una.jpeg/250px-Una.jpeg");
  assert.equal(commonsThumbnail("https://upload.wikimedia.org/wikipedia/commons/1/1f/Una.PNG", 120),
    "https://upload.wikimedia.org/wikipedia/commons/thumb/1/1f/Una.PNG/120px-Una.PNG");
  assert.equal(commonsThumbnail("https://upload.wikimedia.org/wikipedia/commons/1/1f/Una.webp", 330),
    "https://upload.wikimedia.org/wikipedia/commons/thumb/1/1f/Una.webp/330px-Una.webp");
});

test("a Commons original keeps its size steps when the API of Commons added its tracking parameters", () => {
  const tracked = `${ORIGINAL}?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=original`;
  assert.equal(commonsThumbnail(tracked, 900), commonsThumbnail(ORIGINAL, 900));
  assert.equal(photoLoader({ src: tracked, width: 500 }), commonsThumbnail(ORIGINAL, 500));
});

test("commonsLoader keeps a non-Commons source as it is", () => {
  assert.equal(commonsLoader({ src: "https://example.org/x.jpg", width: 640 }), "https://example.org/x.jpg");
  assert.equal(commonsLoader({ src: ORIGINAL, width: 640 }),
    "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Stari_most_%282%29.JPG/960px-Stari_most_%282%29.JPG");
});

test("photoThumbnail sizes an Unsplash photo through its width parameter and keeps the rest", () => {
  assert.equal(photoThumbnail("https://images.unsplash.com/photo-1569086038412-d20a387dffc1?w=2560&q=80&fm=jpg&fit=max", 900),
    "https://images.unsplash.com/photo-1569086038412-d20a387dffc1?w=960&q=80&fm=jpg&fit=max");
  assert.equal(photoThumbnail("https://images.unsplash.com/photo-1", 100), "https://images.unsplash.com/photo-1?w=120");
});

test("a photo says in its own address which part of it matters", () => {
  const bridge = "#xywh=percent:0,50,100,30";
  assert.equal(photoFocus(`https://images.unsplash.com/photo-1?w=2560${bridge}`), 0.65);
  assert.equal(photoFocus(`${ORIGINAL}${bridge}`), 0.65);
  // Without that the best part lies a little above the middle, where a landscape has its horizon.
  for (const plain of [ORIGINAL, "https://images.unsplash.com/photo-1", `${ORIGINAL}#top`, `${ORIGINAL}#xywh=percent:0,90,100,30`, `${ORIGINAL}#xywh=10,20,30,40`]) {
    assert.equal(photoFocus(plain), 0.45);
  }
});

test("the part that matters is not a part of the request", () => {
  assert.equal(photoThumbnail("https://images.unsplash.com/photo-1?w=2560#xywh=percent:0,50,100,30", 900), "https://images.unsplash.com/photo-1?w=960");
  assert.equal(commonsThumbnail(`${ORIGINAL}?utm_source=commons.wikimedia.org#xywh=percent:0,50,100,30`, 900), commonsThumbnail(ORIGINAL, 900));
});

test("photoThumbnail uses Commons steps for Commons originals and leaves other hosts alone", () => {
  assert.equal(photoThumbnail(ORIGINAL, 900), commonsThumbnail(ORIGINAL, 900));
  assert.equal(photoThumbnail("https://example.org/photo-1?w=2560", 900), null);
  assert.equal(photoThumbnail("http://images.unsplash.com/photo-1", 900), null);
  assert.equal(photoLoader({ src: "https://example.org/a.jpg", width: 500 }), "https://example.org/a.jpg");
});
