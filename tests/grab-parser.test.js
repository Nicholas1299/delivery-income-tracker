const assert = require("assert");

globalThis.DITGrabParser = require("../js/grab-parser.js");
const orderParser = require("../js/order-parser.js");
const classifier = require("../js/image-classifier.js");
const grab = globalThis.DITGrabParser;

const cnNetIncome = "\u60a8\u7684\u51c0\u6536\u5165";
const cnCompletedWork = "\u5b8c\u6210\u5de5\u4f5c";
const cnOrderDetails = "\u8ba2\u5355\u8be6\u60c5";
const cnJulyDate = "20 7\u6708 2026";
const cnPm = "\u4e0b\u5348";

assert.strictEqual(grab.parseGrabAmount("S$ 86.30"), 86.30, "daily income S$86.30");
assert.strictEqual(grab.parseGrabAmount("S$5.70"), 5.70, "S$5.70 parsing");
assert.strictEqual(grab.parseGrabAmount("S$86.30"), 86.30, "compact S$ amount parsing");
assert.strictEqual(grab.parseGrabAmount("S\uFF04 86.30"), 86.30, "full-width dollar amount parsing");
assert.strictEqual(grab.parseGrabAmount("S5 86.30"), 86.30, "S5 OCR amount parsing");
assert.strictEqual(grab.parseGrabAmount("86,30"), 86.30, "comma decimal amount parsing");
assert.strictEqual(grab.parseSummaryIncome("S$ 86.30"), 86.30, "summary rectangle amount without label");
assert.strictEqual(grab.parseSummaryIncome("\u4f60\u7684\u51c0\u6536\u5165\nSS 86.30"), 86.30, "OCR variant net income amount");
assert.strictEqual(grab.parseCompletedJobs("18 completed jobs"), 18, "18 completed jobs");
assert.strictEqual(grab.parseCompletedJobs(cnCompletedWork + " 18"), 18, "Chinese completed jobs");
assert.strictEqual(grab.parseCompletedJobs("\u5b8c\u621018\u4efd\u5de5\u4f5c"), 18, "compact Chinese completed jobs");
assert.strictEqual(grab.parseCompletedJobs("\u5b8c\u6210 18 \u5355"), 18, "Chinese completed orders");
assert.strictEqual(grab.parseCompletedJobs("\u5b8c\u6210 18\u5de5\u4f5c"), 18, "Chinese completed work without measure word");
assert.strictEqual(grab.parseCompletedJobs("18 jobs"), 18, "English jobs parsing");
assert.strictEqual(grab.parseGrabDate("20 Jul 2026"), "2026-07-20", "English date parsing");
assert.strictEqual(grab.parseGrabDate(cnJulyDate), "2026-07-20", "Chinese date parsing");
assert.strictEqual(grab.parseGrabDate("2026\u5e747\u670820\u65e5"), "2026-07-20", "Chinese year month day date parsing");
assert.strictEqual(grab.parseGrabDate("\u4e03\u6708 20 2026"), "2026-07-20", "Chinese named month date parsing");
assert.strictEqual(grab.parseGrabDate("2026 \u4e03\u6708\n20\u65e5"), "2026-07-20", "selected day with visible month and year");
assert.strictEqual(grab.parseGrabDate("7\u670820\u65e5"), "2026-07-20", "numeric Chinese month day date parsing");
assert.strictEqual(grab.parseGrabDate("20/07/2026"), "2026-07-20", "slash date parsing");
assert.strictEqual(grab.parseGrabTime("17.03"), "17:03", "17.03 time parsing");
assert.strictEqual(grab.parseGrabTime("18.41 " + cnPm), "18:41", "18.41 afternoon parsing");
assert.strictEqual(grab.parseGrabTime("7:29 PM"), "19:29", "PM time parsing");
assert.strictEqual(grab.parseDistanceKm("2.78 km"), 2.78, "2.78 km parsing");

const detailText = [
  cnOrderDetails,
  cnJulyDate,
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

const summary = grab.parseDailySummary([cnNetIncome, "S$ 86.30", cnCompletedWork + " 18", "20 Jul 2026", "17:03 - 22:03"].join("\n"));
assert.strictEqual(summary.totalIncome, 86.30, "Chinese summary income");
assert.strictEqual(summary.completedJobs, 18, "summary completed jobs");
assert.strictEqual(classifier.classifyText([cnNetIncome, "S$ 86.30", cnCompletedWork + " 18"].join("\n")), "grab-history-summary", "daily summary classification");
assert.strictEqual(classifier.classifyText("\u5386\u53f2\nGrabPay\n\u5df2\u53d6\u6d88"), "grab-history-summary", "partial history signals classify as grab-history-summary");

const fixture = [
  cnNetIncome,
  "S$ 86.30",
  "\u5b8c\u6210 18 \u4efd\u5de5\u4f5c",
  "2026\u5e747\u670820\u65e5"
].join("\n");
const fixtureSummary = grab.parseDailySummary(fixture);
assert.strictEqual(classifier.classifyText(fixture), "grab-history-summary", "fixture type is grab-history-summary");
assert.strictEqual(fixtureSummary.date, "2026-07-20", "fixture date");
assert.strictEqual(fixtureSummary.totalIncome, 86.30, "fixture total income");
assert.strictEqual(fixtureSummary.totalOrders, 18, "fixture total orders");
assert.ok(fixtureSummary.normalizedOcrText.includes("S$ 86.30"), "normalized OCR text visible");
assert.ok(fixtureSummary.matchedLabels.length >= 3, "matched labels captured");
assert.ok(fixtureSummary.confidenceScore >= 90, "confidence score captured");

const distorted = [
  "THY 18 \u4efd \u5de5 \u4f5c",
  "enderbest Makcik Tuckshop - Punggol Park 10.4(",
  "\u4e2a\u8ba2\u5355\uff0c\u56e2\u5355"
].join("\n");
assert.strictEqual(grab.parseCompletedJobs(distorted), 18, "distorted completed jobs parsing");
const distortedRows = grab.parseHistoryOrderRows(distorted);
assert.ok(distortedRows.some((row) => row.merchant.includes("Tenderbest Makcik Tuckshop")), "distorted merchant parsing");
assert.ok(distortedRows.some((row) => row.amount === 10.40), "distorted amount candidate parsing");

console.log("grab-parser.test.js passed");
