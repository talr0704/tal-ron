import test from "node:test";
import assert from "node:assert/strict";
import {
  estimate,
  initialPayments,
  publicPayments,
  validatePayments,
  validLink,
} from "../functions/payments.js";
const url = "https://links.payboxapp.com/abcdefghij";
test("strict link allowlist rejects redirects and overrides", () => {
  for (const target of [
    url + "?next=https://example.org",
    url + "#x",
    url + "/",
    url.replace(".com/", ".com.evil/"),
    url.replace(".com/", ".com@evil/"),
    url.replace("https", "http"),
    "javascript:void(0)",
    url + "%2F",
    url + "\n",
  ])
    assert.equal(validLink("PayBox", target), false);
  assert.equal(validLink("bit", url), false);
});
test("only active verified-format targets are projected", () => {
  const p = initialPayments();
  assert.deepEqual(publicPayments(p), []);
  p.PayBox.enabled = true;
  assert.throws(() => validatePayments(p));
  p.PayBox.טל.url = url;
  p.PayBox.רון.url = url + "X";
  p.PayBox.טל.received = "423";
  p.bank.details = "בדיקה";
  assert.deepEqual(publicPayments(p), [{ key: "PayBox", url }]);
  p.PayBox.owner = "רון";
  assert.equal(publicPayments(p)[0].url, url + "X");
  p.PayBox.enabled = false;
  assert.deepEqual(publicPayments(p), []);
  p.order = ["bank", "bank", "bit"];
  assert.throws(() => validatePayments(p));
});
test("exclude unreceivable amounts and distinguish missing rates", () => {
  const a = { received: "80", free: "100", limit: "140", rate: "2" };
  assert.deepEqual(estimate(a, 80), {
    free: 20,
    charged: 40,
    excess: 20,
    fee: 0.8,
  });
  assert.equal(estimate(a, 20).charged, 0);
  assert.equal(estimate({ ...a, received: "150" }, 10).excess, 10);
  assert.equal(estimate({ ...a, rate: "" }, 30).fee, null);
  assert.equal(estimate({ ...a, received: "" }, 20), null);
  assert.equal(estimate({ ...a, received: "99.99" }, 0.02).charged, 0.01);
});
