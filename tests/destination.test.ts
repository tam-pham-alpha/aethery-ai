import test from "node:test";
import assert from "node:assert/strict";
import { destination } from "../apps/extension/defaults.ts";
test("unconfigured Aethery stays local and does not inherit custom hosts", () => {
  assert.equal(destination(false, "https://custom.example", ""), "");
  assert.equal(
    destination(false, "https://custom.example", "https://service.example/"),
    "https://service.example",
  );
  assert.throws(() => destination(false, "", "http://localhost:3000"));
  assert.equal(
    destination(true, "http://localhost:3000", "https://service.example"),
    "http://localhost:3000",
  );
  assert.throws(() => destination(true, "http://custom.example", ""));
});
