// ===================== DATA =====================
// loadMemento(from, to) returns a Promise of an array of Holidays entries with Date from..to:
//   { date: Date, title: Title, calendar: Calendar, holiday: Holiday (bool), outOfDuty: OutOfDuty (bool) }
// The only function that talks to Memento (through repo in repository.js, made by the Memento Builder).
// Read only, never write.
async function loadMemento(from, to) {
  var connected = false;
  try { connected = typeof repo != "undefined" && !!repo.holidays; } catch (e) { connected = false; }
  if (!connected) throw new Error("NOT_CONNECTED");   // outside Memento (mockup)
  var dayString = function (date) {
    return date.getFullYear() + "-" + ("0" + (date.getMonth() + 1)).slice(-2) + "-" + ("0" + date.getDate()).slice(-2);
  };
  var asDate = function (value) {
    if (!value) return null;
    if (value instanceof Date) return new Date(value.getFullYear(), value.getMonth(), value.getDate());
    var match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    var parsed = new Date(value);
    return isNaN(parsed.getTime()) ? null : new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
  };
  var list = await repo.holidays.list({ where: { date: { $gte: dayString(from), $lte: dayString(to) } } });
  return list.map(function (entry) {
    return {
      date: asDate(entry.date),
      title: entry.title_2,
      calendar: entry.calendar,
      holiday: !!entry.holiday,
      outOfDuty: !!entry.outofduty
    };
  }).filter(function (item) { return item.date; });
}

// Demo data (made up) used when Memento is not connected, e.g. in the mockup.
function demoData(year, month) {
  var H = function (d, title, calendar, holiday) { return { date: new Date(year, month, d), title: title, calendar: calendar, holiday: !!holiday, outOfDuty: false }; };
  var out = [];
  var firstSat = 1 + (6 - new Date(year, month, 1).getDay());   // first Saturday of the month
  [firstSat - 3, firstSat + 1, firstSat + 4, firstSat + 7, firstSat + 11, firstSat + 18].forEach(function (d) { out.push(H(d, "Uro", "Kim")); });
  out.push(H(firstSat + 4, "วันหยุดตัวอย่าง", "Holidays", true), H(firstSat + 11, "Consult", "Kim"), H(firstSat, "ORนอกเวลา", "Kim"), H(firstSat + 2, "Uro", "Sak"));
  return out;
}

// ===================== VIEW =====================
var TH_M = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
var TH_DL = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];
var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
var $ = function (id) { return document.getElementById(id); };

var NOW = new Date();
var cur = { y: NOW.getFullYear(), m: NOW.getMonth() };
var loadSeq = 0;

function render(s, demo) {
  $("demo").hidden = !demo;
  $("title").textContent = TH_M[cur.m] + " " + (cur.y + 543);
  var h = '<div class="total"><span class="lbl">OT รวมเดือนนี้</span><b>' + s.ot + '</b><span class="lbl">' + s.shifts + " เวร</span></div>";
  h += '<table class="sum"><thead><tr><th></th><th>เวร</th><th>OT</th></tr></thead><tbody>' +
    "<tr><td>วันธรรมดา <span class=\"rate\">×" + myd.OT.weekday + "</span></td><td>" + s.weekday + "</td><td>" + s.otWeekday + "</td></tr>" +
    "<tr><td>วันหยุด <span class=\"rate\">×" + myd.OT.weekend + "</span><div class=\"sub\">เสาร์-อาทิตย์ + นักขัตฯ" + (s.public ? " (นักขัตฯ " + s.public + ")" : "") + "</div></td><td>" + s.holidayDays + "</td><td>" + s.otHoliday + "</td></tr>" +
    '</tbody><tfoot><tr><td>รวม</td><td>' + s.shifts + "</td><td>" + s.ot + "</td></tr></tfoot></table>";
  if (s.duplicates) h += '<div class="warn">มีเวร Uro ซ้ำวันเดียวกัน ' + s.duplicates + " วัน (นับวันละครั้ง) ควรลบรายการซ้ำใน Holidays</div>";
  $("summary").innerHTML = h;
  var l = "";
  if (!s.rows.length) l = '<div class="empty">ไม่มีเวร Uro ในเดือนนี้</div>';
  s.rows.forEach(function (r) {
    l += '<div class="row ' + r.type + '"><div class="d"><b>' + r.date.getDate() + "</b><span>" + TH_DL[r.date.getDay()] + "</span></div>" +
      '<div class="t">' + myd.LABEL[r.type] + (r.holidayName ? '<div class="sub">' + esc(r.holidayName) + "</div>" : "") + "</div>" +
      '<div class="ot">' + r.ot + "<span>OT</span></div></div>";
  });
  $("list").innerHTML = l;
}

function load() {
  var seq = ++loadSeq;
  var from = new Date(cur.y, cur.m, 1), to = new Date(cur.y, cur.m + 1, 0);
  $("err").textContent = "";
  $("title").textContent = TH_M[cur.m] + " " + (cur.y + 543);
  $("list").innerHTML = '<div class="empty">กำลังโหลด…</div>';
  loadMemento(from, to).then(function (hols) {
    if (seq == loadSeq) render(myd.month(hols, cur.y, cur.m), false);
  }).catch(function (err) {
    if (seq != loadSeq) return;
    if (String(err && err.message) != "NOT_CONNECTED") $("err").textContent = "อ่านข้อมูลจาก Memento ไม่ได้: " + (err && err.message || err);
    render(myd.month(demoData(cur.y, cur.m), cur.y, cur.m), true);
  });
}

var step = function (n) { cur.m += n; if (cur.m < 0) { cur.m = 11; cur.y--; } if (cur.m > 11) { cur.m = 0; cur.y++; } load(); };
$("prev").onclick = function () { step(-1); };
$("nextm").onclick = function () { step(1); };
$("today").onclick = function () { cur = { y: NOW.getFullYear(), m: NOW.getMonth() }; load(); };
load();
