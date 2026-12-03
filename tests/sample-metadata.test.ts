import test from "node:test";
import assert from "node:assert/strict";
import { generateMetadata } from "../src/lib/project-metadata";
test("sample metadata is noindex while normal project metadata remains indexable", async t => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://fixture.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fixture";
  let sample = true;
  t.mock.method(globalThis, "fetch", async () => Response.json({ name: "Fixture", eligibility_text: "Fixture", is_sample: sample }));
  assert.deepEqual((await generateMetadata({ params: Promise.resolve({ slug: "fixture" }) })).robots, { index: false, follow: false });
  sample = false;
  assert.equal((await generateMetadata({ params: Promise.resolve({ slug: "fixture" }) })).robots, undefined);
});
