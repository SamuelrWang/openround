import assert from "node:assert/strict";
import { test } from "node:test";
import { ALLOWED, checkVerdict, coAuthor, handled, issueComment, issueKind, marker, markerAuthor, parseForm, prBody, targetFile, urls, type Verdict } from "./lib";

const FORM = "### Page\n\n/s/supabase\n\n### Company name\n\nSupabase\n\n### Founded (year)\n\n_No response_\n\n### Funding rounds\n\nSeries E · 2025-10-03 · $100M\n\n### Sources\n\nhttps://supabase.com/blog/series-e.\nhttps://techcrunch.com/x (TechCrunch)";

test("issue form body → fields", () => {
  const f = parseForm(FORM);
  assert.equal(f.page, "/s/supabase");
  assert.equal(f.company_name, "Supabase");
  assert.equal(f.founded, "");
  assert.match(f.funding_rounds, /Series E/);
});

test("cited URLs, trailing punctuation trimmed", () => {
  assert.deepEqual(urls(FORM), ["https://supabase.com/blog/series-e", "https://techcrunch.com/x"]);
});

test("page path → data file", () => {
  assert.equal(targetFile("/s/supabase"), "data/startups/supabase.yaml");
  assert.equal(targetFile("https://openround.example/investors/a16z/"), "data/investors/a16z.yaml");
  assert.equal(targetFile("/people/jane-doe"), "data/people/jane-doe.yaml");
  assert.equal(targetFile("/s/../../etc/passwd"), null);
  assert.equal(targetFile(""), null);
});

test("form kind from labels", () => {
  assert.equal(issueKind(["edit"]), "edit-startup");
  assert.equal(issueKind(["edit", "investor"]), "edit-investor");
  assert.equal(issueKind(["new startup"]), "new-startup");
  assert.equal(issueKind(["removal"]), "removal");
  assert.equal(issueKind(["bug"]), "other");
});

test("idempotency: PR exists, waiting on author, author replied", () => {
  const ours = { author: { login: "SamuelrWang" }, body: `no source ${marker(7, "ada")}`, createdAt: "2026-11-20T00:00:00Z" };
  assert.deepEqual(handled({ number: 7, author: "ada", comments: [] }, [{ state: "OPEN", body: "Fixes #7." }]), { handled: true, why: "PR open" });
  assert.deepEqual(handled({ number: 7, author: "ada", comments: [] }, [{ state: "CLOSED", body: "Fixes #7." }, { state: "MERGED", body: "Fixes #70" }]), { handled: false });
  assert.deepEqual(handled({ number: 7, author: "ada", comments: [ours] }, []), { handled: true, why: "waiting on the author" });
  assert.deepEqual(handled({ number: 7, author: "ada", comments: [ours, { author: { login: "Ada" }, body: "here: https://x.com", createdAt: "2026-11-21T00:00:00Z" }] }, []), { handled: false });
});

test("only data files may change", () => {
  assert.ok(ALLOWED.test("data/startups/supabase.yaml"));
  assert.ok(!ALLOWED.test("src/config.ts"));
  assert.ok(!ALLOWED.test("data/startups/../../x.yaml"));
  assert.ok(!ALLOWED.test(".github/workflows/x.yml"));
});

const V: Verdict = { decision: "pr", title: "Supabase: Series E", confirmed: [{ field: "rounds", value: "Series E 2025-10-03 $100M", url: "https://supabase.com/blog/series-e", quote: "raised $100M" }], rejected: [{ field: "founded", value: "2019", reason: "No cited page states it." }], comment: "" };

test("verdict validation", () => {
  assert.deepEqual(checkVerdict(V), []);
  assert.ok(checkVerdict({ ...V, confirmed: [] }).length);
  assert.ok(checkVerdict({ ...V, confirmed: [{ ...V.confirmed[0], url: "" }] }).length);
  assert.ok(checkVerdict(null).length);
});

test("PR body credits the author and round-trips the marker", () => {
  const body = prBody({ number: 7, author: "ada" }, V);
  assert.match(body, /Fixes #7/);
  assert.equal(markerAuthor(body), "ada");
  assert.match(issueComment({ number: 7, author: "ada" }, { ...V, decision: "reject" }), /public source/);
  assert.equal(coAuthor("ada", 42), "Co-authored-by: ada <42+ada@users.noreply.github.com>");
});
