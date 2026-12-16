import { useEffect, useState } from "react";
import { api } from "../services/api";
import {
  apps,
  owners,
  names,
  validatePayments,
  estimate,
} from "../../functions/payments.js";
import "../styles/payments.css";

const money = (n) =>
  n == null
    ? "חסר נתון"
    : n.toLocaleString("he-IL", { style: "currency", currency: "ILS" });
const labels = {
  received: "התקבל השנה",
  free: "תקרה ללא עמלת קבלה",
  limit: "תקרה מוחלטת",
  rate: "עמלה על החריגה (%)",
};
function Capacity({ account: a, field }) {
  if (!a[field] || !a.received) return null;
  const left = a[field] - a.received;
  const pct = +a[field] ? (100 * a.received) / a[field] : 100;
  const level = [100, 95, 85, 70].find((n) => pct >= n);
  return (
    <p className={level ? "warning" : ""}>
      {labels[field]} · נותרו {money(Math.max(0, left))}{" "}
      {level && (
        <strong>
          {level === 100 ? "הגעתם לתקרה" : "ניצול של לפחות " + level + "%"}
        </strong>
      )}
    </p>
  );
}
function Simulator({ data }) {
  const [inputs, set] = useState(["230", "", "", ""]);
  const [count, avg, digital, bit] = inputs.map(Number);
  const total = Math.round(count * avg * digital) / 100;
  const ready =
    inputs.every((n, i) => n !== "" && +n >= 0 && (i < 2 || +n <= 100)) &&
    Number.isInteger(count);
  const parts = [
    Math.round(total * bit) / 100,
    Math.round(total * 100 - Math.round(total * bit)) / 100,
  ];
  const results = apps.map((app, i) =>
    estimate(data[app][data[app].owner], parts[i]),
  );
  return (
    <section className="card">
      <h3>סימולטור עמלות</h3>
      <p>
        תרחיש בלבד לפי החשבונות שנבחרו, גם אם טרם הופעלו. הזינו למעלה את הנתונים
        לאותה שנה בשני השירותים. החלוקה מתייחסת למתנות באפליקציות בלבד.
      </p>
      <div className="pay-grid">
        {[
          "מספר אורחים",
          "מתנה ממוצעת לאורח (₪)",
          "אחוז המשלמים באפליקציות",
          "אחוז מתוכם ב־bit",
        ].map((text, i) => (
          <label key={text}>
            {text}
            <input
              type="number"
              min="0"
              max={i > 1 ? 100 : undefined}
              step={i === 0 ? 1 : 0.01}
              value={inputs[i]}
              onChange={(e) =>
                set(inputs.map((v, j) => (j === i ? e.target.value : v)))
              }
            />
          </label>
        ))}
      </div>
      {ready && (
        <>
          <h4>
            צפי דיגיטלי {money(total)} · PayBox {100 - bit}%
          </h4>
          {apps.map((app, i) => {
            const m = data[app],
              r = results[i],
              other = owners.find((o) => o !== m.owner),
              alt = estimate(m[other], parts[i]);
            return (
              <div key={app}>
                <strong>
                  {app} · {m.owner} · {money(parts[i])}{" "}
                  {!m.enabled && " (כבוי)"}
                </strong>
                <p>{r ? summary(r) : "חסרים סכומים או שהתקרות שגויות"}</p>
                {alt && (
                  <p>
                    חלופה לכל הסכום אצל {other} · {summary(alt)}{" "}
                    {r &&
                      (alt.excess < r.excess ||
                        (alt.excess === r.excess &&
                          alt.fee != null &&
                          r.fee != null &&
                          alt.fee < r.fee)) &&
                      " · כדאי לשקול בחירה בחשבון זה לאחר אימות הקישור והתנאים."}
                  </p>
                )}
              </div>
            );
          })}
          {results.every(Boolean) && data.bit.year === data.PayBox.year && (
            <strong>
              סה״כ ·{" "}
              {summary(
                Object.fromEntries(
                  ["free", "charged", "fee", "excess"].map((k) => [
                    k,
                    results.some((r) => r[k] == null)
                      ? null
                      : results[0][k] + results[1][k],
                  ]),
                ),
              )}
            </strong>
          )}
        </>
      )}
      <p>
        בחרו ידנית יעד מאומת לכל שירות עם מכסה מספקת ועמלה נמוכה. אין פיצול או
        החלפה אוטומטית. החישוב מניח שיעור אחיד מעל הסף ואינו כולל מגבלות יתרה,
        מגבלות תקופתיות או עמלות בנק.
      </p>
    </section>
  );
}
function summary(r) {
  return (
    "ללא עמלת קבלה " +
    money(r.free) +
    " · חייב אפשרי " +
    money(r.charged) +
    " · עמלה " +
    money(r.fee) +
    " · חורג מהמגבלה " +
    money(r.excess)
  );
}
export default function Payments() {
  const [p, set] = useState(),
    [legacy, old] = useState(),
    [msg, status] = useState(""),
    [busy, lock] = useState(false);
  useEffect(() => {
    api
      .payments()
      .then((r) => {
        set(r.settings);
        old(r.legacy);
      })
      .catch(() => status("טעינת ההגדרות נכשלה"));
  }, []);
  if (!p) return <p>{msg || "טוען…"}</p>;
  function change(k, patch) {
    set({ ...p, [k]: { ...p[k], ...patch } });
    status("");
  }
  function move(i) {
    const order = [...p.order];
    order.splice(i - 1, 0, ...order.splice(i, 1));
    set({ ...p, order });
    status("");
  }
  async function save(e) {
    e.preventDefault();
    let clean;
    try {
      clean = validatePayments(p);
    } catch {
      return status(
        "בדקו קישור רשמי ושונה לכל חשבון, יעד פעיל מלא, מקור רשמי, שנה ותקרות תקינות. פרטי בנק בטקסט פשוט בלבד.",
      );
    }
    const review = p.order
      .filter((k) => p[k].enabled)
      .map((k) =>
        k === "bank"
          ? p.bank.details
          : k + " · " + p[k].owner + " " + p[k][p[k].owner].url,
      );
    if (
      !confirm(
        "האם אימתתם את הבעלות והפרטים באפליקציה? ההגדרות יופיעו בהזמנות לאחר רענון.\n" +
          (review.join("\n") || "כל האפשרויות כבויות"),
      )
    )
      return;
    lock(true);
    try {
      const version = await api.savePayments(clean);
      set({ ...clean, version });
      status("ההגדרות נשמרו");
    } catch {
      status("השמירה נכשלה. רעננו ובדקו הרשאות ושינויים של מנהל אחר.");
    } finally {
      lock(false);
    }
  }
  return (
    <div className="payment-admin">
      <h2>ניהול מתנות ותשלומים</h2>
      <p>
        נתונים ידניים בשקלים והערכות בלבד. אין סנכרון עם האפליקציות. כללו גם
        תקבולים מחוץ לחתונה. בשינוי שנה עדכנו גם את הסכומים והתנאים. הזינו 0 רק
        כשידוע שהערך אפס.
      </p>
      <form onSubmit={save}>
        <fieldset disabled={busy}>
          {p.order.map((k, i) => {
            const m = p[k];
            return (
              <section className="card" key={k}>
                <h3>{names[k]}</h3>
                <label>
                  <input
                    type="checkbox"
                    checked={m.enabled}
                    onChange={(e) => change(k, { enabled: e.target.checked })}
                  />{" "}
                  הצגת {names[k]} לאורחים
                </label>
                {i > 0 && (
                  <button type="button" onClick={() => move(i)}>
                    העלאה בסדר התצוגה
                  </button>
                )}
                {k === "bank" ? (
                  <label>
                    שם מוטב, בנק, סניף וחשבון בלבד. הפרטים ייחשפו לכל בעל הזמנה
                    תקפה בעת הפעלה
                    <textarea
                      maxLength={180}
                      value={m.details}
                      onChange={(e) => change(k, { details: e.target.value })}
                    />
                  </label>
                ) : (
                  <>
                    {legacy && (
                      <p>
                        קישור קודם לא מאומת{" "}
                        {k === "PayBox" ? "לקבוצה" : "מהקוד"} ·{" "}
                        <bdi>{legacy[k]}</bdi>
                      </p>
                    )}
                    <p>
                      הדביקו רק קישור שיתוף אישי מהאפליקציה. ודאו שם מקבל, סוג
                      יעד ותוקף לפני הפעלה.
                    </p>
                    <div className="pay-grid">
                      <label>
                        חשבון פעיל ב־{k}
                        <select
                          value={m.owner}
                          onChange={(e) => change(k, { owner: e.target.value })}
                        >
                          {owners.map((o) => (
                            <option key={o}>{o}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        שנת מכסה
                        <input
                          value={m.year}
                          onChange={(e) => change(k, { year: e.target.value })}
                        />
                      </label>
                      <label>
                        עדכון אחרון של התנאים
                        <input
                          type="date"
                          value={m.date}
                          onChange={(e) => change(k, { date: e.target.value })}
                        />
                      </label>
                      <label>
                        מקור רשמי
                        <input
                          dir="ltr"
                          type="url"
                          value={m.source}
                          onChange={(e) =>
                            change(k, { source: e.target.value })
                          }
                        />
                      </label>
                    </div>
                    {owners.map((o) => {
                      const a = m[o];
                      function edit(key, v) {
                        change(k, { [o]: { ...a, [key]: v } });
                      }
                      return (
                        <div key={o}>
                          <label>
                            קישור {k} של {o}
                            <input
                              type="url"
                              dir="ltr"
                              value={a.url}
                              onChange={(e) =>
                                edit("url", e.target.value.trim())
                              }
                            />
                          </label>
                          <div className="pay-grid">
                            {Object.entries(labels).map(([key, text]) => (
                              <label key={key}>
                                {text}
                                <input
                                  type="number"
                                  min="0"
                                  step={key === "rate" ? 0.0001 : 0.01}
                                  value={a[key]}
                                  onChange={(e) => edit(key, e.target.value)}
                                />
                              </label>
                            ))}
                          </div>
                          <Capacity account={a} field="free" />
                          <Capacity account={a} field="limit" />
                        </div>
                      );
                    })}
                  </>
                )}
              </section>
            );
          })}
          <button className="primary">שמירת הגדרות מתנות</button>
          <p role="status">{msg}</p>
        </fieldset>
      </form>
      <Simulator data={p} />
    </div>
  );
}
