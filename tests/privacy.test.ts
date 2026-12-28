import test from "node:test";
import assert from "node:assert/strict";
import { clean, origin } from "../packages/privacy/index.ts";
test("drop sensitive and unapproved locations", () => {
  for (const s of [
    "file:///tmp",
    "https://127.1/a",
    "https://u:p@example.org",
    "https://example.org/%6Cogin",
    "https://mail.example.org",
    "https://example.org/%2520",
    "https://x.private.test/",
  ])
    assert.equal(clean(s, null, ["private.test"]), null, s);
  assert.equal(clean("https://eviltest.org", "", [""], ["test.org"]), null);
  assert.deepEqual(clean("https://Example.org/a?secret=x#id", "a@b.org"), {
    url: "https://example.org/a",
    domain: "example.org",
    title: null,
  });
});
test("destination validation", () => {
  assert.equal(origin("http://localhost:3000/"), "http://localhost:3000");
  for (const s of [
    "http://example.org",
    "https://a:b@example.org",
    "https://example.org/path",
  ])
    assert.throws(() => origin(s));
});
