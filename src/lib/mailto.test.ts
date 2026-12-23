import assert from "node:assert/strict";
import { test } from "node:test";
import { issueMail, mailto } from "./mailto";

const SITE = "https://openround.test";
/** What a mail app shows: percent-decoding only, so a "+" stays a plus. */
const read = (href: string) => {
  const [, to, subject, body] = /^mailto:([^?]+)\?subject=([^&]*)&body=([^&]*)$/.exec(href)!;
  return { to, subject: decodeURIComponent(subject), body: decodeURIComponent(body) };
};

test("spaces and line breaks are %20 and %0A, never +", () => {
  assert.equal(mailto("a@b.co", "Fix a fact", ["Page: x", "Source:"]), "mailto:a@b.co?subject=Fix%20a%20fact&body=Page%3A%20x%0ASource%3A");
});

test("names with & ? # + and quotes survive", () => {
  const name = `Edit: A&B? #1 + "Zoë"`;
  assert.equal(read(issueMail("a@b.co", SITE, "edit-startup.yml", { title: name, page: "/s/a-b" })).subject, name);
});

test("an edit names the page's full URL and leaves out the form's prefilled fields", () => {
  const mail = read(issueMail("a@b.co", SITE, "edit-person.yml", { title: "Edit: Ada", page: "/people/ada", about: "long text" }));
  assert.deepEqual(mail, { to: "a@b.co", subject: "Edit: Ada", body: "Page: https://openround.test/people/ada\nWhat's wrong or missing:\nSource link:" });
});

test("new startup, removal and a bare report have their own subject and prompts", () => {
  assert.deepEqual(read(issueMail("a@b.co", SITE, "new-startup.yml", { category: "Climate" })), { to: "a@b.co", subject: "Suggest a startup", body: "Startup:\nWebsite:\nCategory: Climate\nSource link:" });
  assert.match(read(issueMail("a@b.co", SITE, "removal.yml", { title: "Removal request: Ada", page: "/people/ada" })).body, /^Page: https:\/\/openround\.test\/people\/ada\nWhat to remove:/);
  assert.deepEqual(read(issueMail("a@b.co", SITE, "correction.yml", {})), { to: "a@b.co", subject: "Correction", body: "Page: \nWhat's wrong or missing:\nSource link:" });
});
