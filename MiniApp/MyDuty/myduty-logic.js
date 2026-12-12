// MyDuty: count kim's Uro duty shifts and OT for one month, from Holidays entries.
// Same rules as the MyDuty tab of the old Google Sheet (kim, 2026-12-12):
// - A duty = Holidays entry with Calendar "Kim" and Title "Uro".
// - Day type: public holiday if a Holidays entry with Calendar "Holidays" and Holiday = true is on that date,
//   else Saturday/Sunday, else weekday. OutOfDuty is ignored. Consult and OR นอกเวลา are not counted.
// - OT per shift: weekday 2 (บ่าย+ดึก), weekend or public holiday 3 (เช้า+บ่าย+ดึก).
// No Memento API here.
var myd = {
  OT: { weekday: 2, weekend: 3, public: 3 },
  LABEL: { weekday: "วันธรรมดา", weekend: "เสาร์-อาทิตย์", public: "วันหยุดนักขัตฯ" },
  CALENDAR: "Kim",
  TITLE: "Uro",

  key: function (d) { return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); },

  isDuty: function (h) {
    return String(h.calendar || "").trim() == myd.CALENDAR && String(h.title || "").trim() == myd.TITLE;
  },

  // Public holiday name on that date, or null.
  publicHoliday: function (date, hols) {
    var k = myd.key(date);
    for (var i = 0; i < hols.length; i++) {
      var h = hols[i];
      if (h.holiday && h.date && String(h.calendar || "").trim() == "Holidays" && myd.key(h.date) == k) return h.title || "วันหยุด";
    }
    return null;
  },

  dayType: function (date, hols) {
    if (myd.publicHoliday(date, hols)) return "public";
    var w = date.getDay();
    return w == 0 || w == 6 ? "weekend" : "weekday";
  },

  // year: Christian year, month: 0-11. hols: [{ date: Date, title, calendar, holiday }]
  // Returns { rows: [{ date, type, ot, holidayName }], weekday, weekend, public, holidayDays, shifts,
  //           otWeekday, otHoliday, ot, duplicates }
  month: function (hols, year, month) {
    var seen = {}, rows = [];
    hols.forEach(function (h) {
      var d = h.date;
      if (!d || d.getFullYear() != year || d.getMonth() != month || !myd.isDuty(h)) return;
      var k = myd.key(d);
      if (seen[k]) { seen[k].dup++; return; }   // same date twice counts once (flagged in the app)
      var type = myd.dayType(d, hols);
      seen[k] = { date: new Date(d.getFullYear(), d.getMonth(), d.getDate()), type: type, ot: myd.OT[type], holidayName: myd.publicHoliday(d, hols), dup: 0 };
      rows.push(seen[k]);
    });
    rows.sort(function (a, b) { return a.date - b.date; });
    var count = function (t) { return rows.filter(function (r) { return r.type == t; }).length; };
    var s = { rows: rows, weekday: count("weekday"), weekend: count("weekend"), public: count("public") };
    s.holidayDays = s.weekend + s.public;
    s.shifts = rows.length;
    s.otWeekday = s.weekday * myd.OT.weekday;
    s.otHoliday = s.weekend * myd.OT.weekend + s.public * myd.OT.public;
    s.ot = s.otWeekday + s.otHoliday;
    s.duplicates = rows.filter(function (r) { return r.dup; }).length;
    return s;
  }
};
if (typeof module != "undefined") module.exports = myd;
