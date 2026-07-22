const assert = require("assert");

globalThis.DITGrabParser = require("../js/grab-parser.js");
const orderParser = require("../js/order-parser.js");
const classifier = require("../js/image-classifier.js");
const grab = globalThis.DITGrabParser;

assert.strictEqual(grab.parseGrabAmount("S$ 86.30"), 86.30, "daily income S$86.30");
assert.strictEqual(grab.parseGrabAmount("S$5.70"), 5.70, "S$5.70 parsing");
assert.strictEqual(grab.parseCompletedJobs("18 completed jobs"), 18, "18 completed jobs");
assert.strictEqual(grab.parseCompletedJobs("完成工作 18"), 18, "Chinese completed jobs");
assert.strictEqual(grab.parseGrabDate("20 Jul 2026"), "2026-07-20", "English date parsing");
assert.strictEqual(grab.parseGrabDate("20 7月 2026"), "2026-07-20", "Chinese date parsing");
assert.strictEqual(grab.parseGrabDate("20/07/2026"), "2026-07-20", "slash date parsing");
assert.strictEqual(grab.parseGrabTime("17.03"), "17:03", "17.03 time parsing");
assert.strictEqual(grab.parseGrabTime("18.41 下午"), "18:41", "18.41 afternoon parsing");
assert.strictEqual(grab.parseGrabTime("7:29 PM"), "19:29", "PM time parsing");
assert.strictEqual(grab.parseDistanceKm("2.78 km"), 2.78, "2.78 km parsing");

const detailText = [
  "订单详情",
  "20 7月 2026",
  "17.03",
  "WOK HEY - Waterway Point",
  "Dropoff",
  "470A Upp Serangoon Cres, Hougang Parkview",
  "Basic earnings S$4.20",
  "Earnings adjustment S$0.40",
  "Incentive S$1.10",
  "Net earnings S$5.70",
  "2.78 km"
].join("\n");
const detail = orderParser.parseOrderDetail(detailText);
assert.strictEqual(detail.merchant, "WOK HEY - Waterway Point", "merchant extraction");
assert.strictEqual(detail.dropoffAddress, "470A Upp Serangoon Cres, Hougang Parkview", "dropoff extraction");
assert.strictEqual(detail.incentive, 1.10, "incentive extraction");
assert.strictEqual(detail.amount, 5.70, "order amount extraction");
assert.strictEqual(detail.distanceKm, 2.78, "order distance extraction");
assert.strictEqual(classifier.classifyText(detailText), "order-detail", "order detail classification");

const cancelled = orderParser.parseOrderDetail("Order details\nCancelled\nNet earnings S$9.90\n17:03");
assert.strictEqual(cancelled.status, "cancelled", "cancelled order detected");
assert.strictEqual(cancelled.amount, 0, "cancelled order exclusion");

const summary = grab.parseDailySummary("您的净收入\nS$ 86.30\n完成工作 18\n20 Jul 2026\n17:03 - 22:03");
assert.strictEqual(summary.totalIncome, 86.30, "Chinese summary income");
assert.strictEqual(summary.completedJobs, 18, "summary completed jobs");
assert.strictEqual(classifier.classifyText("您的净收入\nS$ 86.30\n完成工作 18"), "daily-summary", "daily summary classification");

console.log("grab-parser.test.js passed");
