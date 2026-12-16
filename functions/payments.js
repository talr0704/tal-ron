export const apps = ["bit", "PayBox"];
export const owners = ["טל", "רון"];
export const methods = [...apps, "bank"];
export const names = { bit: "bit", PayBox: "PayBox", bank: "העברה בנקאית" };
const patterns = {
  bit: /^https:\/\/www\.bitpay\.co\.il\/app\/me\/[\da-fA-F]{8}(?:-[\da-fA-F]{4}){3}-[\da-fA-F]{12}(?:[\da-fA-F]{4})?$/,
  PayBox: /^https:\/\/links\.payboxapp\.com\/[a-zA-Z0-9]{8,32}$/,
};
export function validLink(app, url) {
  return (
    apps.includes(app) && typeof url === "string" && patterns[app].test(url)
  );
}
export function initialPayments() {
  const data = {
    version: 0,
    order: [...methods],
    bank: { enabled: false, details: "" },
  };
  for (const app of apps) {
    data[app] = {
      enabled: false,
      owner: owners[0],
      source:
        app === "bit"
          ? "https://www.bankhapoalim.co.il/fee-list"
          : "https://www.payboxapp.com/tos",
      date: "",
      year: "2027",
    };
    for (const owner of owners)
      data[app][owner] = {
        url: "",
        received: "",
        free: "",
        limit: "",
        rate: "",
      };
  }
  return data;
}
function check(ok) {
  if (!ok) throw Error("invalid payment settings");
}
export function validatePayments(input) {
  const out = initialPayments();
  check(Number.isSafeInteger(input.version) && input.version >= 0);
  out.version = input.version;
  check(
    Array.isArray(input.order) &&
      input.order.length === 3 &&
      methods.every((k) => input.order.includes(k)),
  );
  out.order = [...input.order];
  for (const app of methods) {
    const m = input[app];
    check(typeof m.enabled === "boolean");
    out[app].enabled = m.enabled;
    if (app === "bank") {
      check(
        typeof m.details === "string" &&
          /^[א-תa-zA-Z0-9 .,'״׳"()\n-]{0,180}$/.test(m.details) &&
          (!m.enabled || m.details.trim()),
      );
      out.bank.details = m.details.trim();
      continue;
    }
    check(
      owners.includes(m.owner) &&
        typeof m.year === "string" &&
        /^20\d\d$/.test(m.year),
    );
    check(
      typeof m.date === "string" &&
        (!m.date ||
          (/^20\d\d-\d\d-\d\d$/.test(m.date) &&
            new Date(m.date).toISOString().startsWith(m.date))),
    );
    check(typeof m.source === "string" && m.source.length <= 500);
    if (m.source) {
      const u = new URL(m.source);
      check(
        u.protocol === "https:" &&
          !u.username &&
          !u.password &&
          !u.port &&
          (app === "bit"
            ? ["www.bitpay.co.il", "www.bankhapoalim.co.il"]
            : ["www.payboxapp.com"]
          ).includes(u.hostname),
      );
    }
    Object.assign(out[app], {
      owner: m.owner,
      year: m.year,
      date: m.date,
      source: m.source,
    });
    for (const owner of owners) {
      const a = m[owner];
      check(
        a.url === "" ? !m.enabled || owner !== m.owner : validLink(app, a.url),
      );
      out[app][owner].url = a.url;
      for (const k of ["received", "free", "limit", "rate"]) {
        const n = a[k];
        check(
          typeof n === "string" &&
            (n === "" ||
              (/^\d{1,10}(\.\d{1,4})?$/.test(n) &&
                (k === "rate" ? +n <= 100 : /^\d+(\.\d{1,2})?$/.test(n)))),
        );
        out[app][owner][k] = n;
      }
      check(!a.free || !a.limit || +a.free <= +a.limit);
    }
    check(!m[owners[0]].url || m[owners[0]].url !== m[owners[1]].url);
  }
  return out;
}
export function publicPayments(data) {
  if (!data) return [];
  const p = validatePayments(data);
  return p.order
    .filter((k) => p[k].enabled)
    .map((k) =>
      k === "bank"
        ? { key: k, details: p.bank.details }
        : { key: k, url: p[k][p[k].owner].url },
    );
}
export function estimate(a, amount) {
  if (
    !a ||
    ["received", "free", "limit"].some((k) => a[k] === "") ||
    +a.free > +a.limit
  )
    return null;
  const cents = (n) => Math.round(n * 100);
  const room = Math.max(0, cents(a.limit) - cents(a.received));
  const available = Math.max(0, cents(a.free) - cents(a.received));
  const accepted = Math.min(room, cents(amount));
  const free = Math.min(accepted, available);
  const charged = accepted - free;
  return {
    free: free / 100,
    charged: charged / 100,
    fee:
      charged && a.rate === ""
        ? null
        : Math.round((charged * Number(a.rate)) / 100) / 100,
    excess: (cents(amount) - accepted) / 100,
  };
}
