import test from "node:test";
import assert from "node:assert/strict";
import { sameOrigin } from "../src/lib/request-origin";
test("accepts the browser host when Next normalizes the internal URL", () => {
  assert.doesNotThrow(() => sameOrigin(new Request("http://localhost:3010/api/admin", {headers:{host:"127.0.0.1:3010",origin:"http://127.0.0.1:3010"}})));
});
test("rejects cross-site origins and mismatched ports", () => {
  for (const origin of ["https://attacker.example", "http://127.0.0.1:3011", "null"]) {
    assert.throws(() => sameOrigin(new Request("http://localhost:3010/api/admin", {headers:{host:"127.0.0.1:3010",origin}})), /Same-origin/);
  }
});
test("rejects missing origin or host", () => {
  assert.throws(() => sameOrigin(new Request("http://localhost:3010/api/admin")), /Same-origin/);
});
