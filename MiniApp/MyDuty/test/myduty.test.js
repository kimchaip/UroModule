// node MiniApp/MyDuty/test/myduty.test.js
const assert = require("assert");
const myd = require("../myduty-logic.js");
const H = (y, m, d, title, calendar, holiday, outOfDuty) => ({ date: new Date(y, m, d), title, calendar, holiday: !!holiday, outOfDuty: !!outOfDuty });
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok -", name); };

t("Nov 2026 matches the old sheet: 4 weekday + 2 weekend = 6 shifts, 14 OT", () => {
  const hols = [6, 8, 11, 18, 21, 25].map(d => H(2026, 10, d, "Uro", "Kim"))
    .concat([H(2026, 10, 6, "Consult", "Kim"), H(2026, 10, 7, "ORนอกเวลา", "Kim"), H(2026, 10, 9, "Uro", "Sak")]);
  const s = myd.month(hols, 2026, 10);
  assert.deepStrictEqual(s.rows.map(r => [r.date.getDate(), r.type, r.ot]),
    [[6, "weekday", 2], [8, "weekend", 3], [11, "weekday", 2], [18, "weekday", 2], [21, "weekend", 3], [25, "weekday", 2]]);
  assert.strictEqual(s.weekday, 4); assert.strictEqual(s.holidayDays, 2); assert.strictEqual(s.public, 0);
  assert.strictEqual(s.otWeekday, 8); assert.strictEqual(s.otHoliday, 6); assert.strictEqual(s.shifts, 6); assert.strictEqual(s.ot, 14);
});

t("public holiday on a weekday counts 3; OutOfDuty ignored; holiday flag on other calendars ignored", () => {
  const hols = [
    H(2026, 11, 7, "Uro", "Kim"), H(2026, 11, 7, "วันหยุดชดเชยวันพ่อ", "Holidays", true),
    H(2026, 11, 9, "Uro", "Kim"), H(2026, 11, 9, "ไม่อยู่", "Kim", false, true),
    H(2026, 11, 10, "Uro", "Kim"), H(2026, 11, 10, "อะไรก็ได้", "Remind", true),
  ];
  const s = myd.month(hols, 2026, 11);
  assert.deepStrictEqual(s.rows.map(r => r.type), ["public", "weekday", "weekday"]);
  assert.strictEqual(s.rows[0].holidayName, "วันหยุดชดเชยวันพ่อ");
  assert.strictEqual(s.public, 1); assert.strictEqual(s.holidayDays, 1); assert.strictEqual(s.ot, 7);
});

t("public holiday on Saturday counts as public holiday (3 OT, like the sheet)", () => {
  const s = myd.month([H(2026, 11, 5, "Uro", "Kim"), H(2026, 11, 5, "วันพ่อ", "Holidays", true)], 2026, 11);
  assert.strictEqual(s.rows[0].type, "public"); assert.strictEqual(s.ot, 3);
});

t("other months excluded; same date twice counts once and is flagged", () => {
  const s = myd.month([H(2026, 10, 30, "Uro", "Kim"), H(2026, 11, 1, " Uro ", "Kim"), H(2026, 11, 1, "Uro", "Kim")], 2026, 11);
  assert.strictEqual(s.shifts, 1); assert.strictEqual(s.duplicates, 1);
});

t("empty month", () => {
  const s = myd.month([], 2027, 0);
  assert.strictEqual(s.shifts, 0); assert.strictEqual(s.ot, 0);
});

console.log(n + " tests passed");
