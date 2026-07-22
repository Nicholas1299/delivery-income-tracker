const assert = require("assert");

globalThis.DITCalculations = require("../js/calculations.js");
globalThis.DITGrabParser = require("../js/grab-parser.js");
globalThis.DITOrderParser = require("../js/order-parser.js");
globalThis.DITSessionManager = require("../js/session-manager.js");
const manager = globalThis.DITSessionManager;

const summaryText = "Net earnings\nS$86.30\n18 completed jobs\n20 Jul 2026\n17:03 - 22:03";
const orderA = "Order details\n20 Jul 2026\n17.03\nWOK HEY - Waterway Point\nDropoff\n167C\nNet earnings S$5.70\nIncentive S$1.10\n2.78 km";
const orderB = "Order details\n20 Jul 2026\n18.41 下午\nMerchant\nABC Chicken\nDropoff\n470A Upp Serangoon Cres, Hougang Parkview\nNet earnings S$10.40\n5.16km";
const cancelled = "Order details\n20 Jul 2026\n19:00\nCancelled\nNet earnings S$9.90\nMerchant\nCancelled Shop";

let review = manager.mergeImports([
  { classification: "daily-summary", rawOcrText: summaryText, imageHash: "summary" },
  { classification: "order-detail", rawOcrText: orderA, imageHash: "a" },
  { classification: "order-detail", rawOcrText: orderA, imageHash: "a" },
  { classification: "order-detail", rawOcrText: orderB, imageHash: "b" },
  { classification: "order-detail", rawOcrText: cancelled, imageHash: "c" }
]);

assert.strictEqual(review.date, "2026-07-20", "multiple screenshots same date merge");
assert.strictEqual(review.summary.totalIncome, 86.30, "summary total income retained");
assert.strictEqual(review.summary.totalOrders, 18, "summary total orders retained");
assert.strictEqual(review.orders.length, 3, "duplicate order prevention");
assert.ok(review.warnings.includes("Duplicate order detected."), "duplicate warning");
assert.ok(review.warnings.includes("Sum of detected order amounts does not match daily total."), "total order amount reconciliation");
assert.ok(review.warnings.includes("Cancelled order found."), "cancelled order warning");
assert.strictEqual(review.metrics.cancelledOrders, 1, "cancelled count metric");
assert.strictEqual(review.metrics.totalDistanceKm, 7.94, "distance metric");
assert.strictEqual(review.metrics.highestValueOrder.amount, 10.40, "highest-value order metric");
assert.strictEqual(review.metrics.earningsPerHour, 17.26, "earnings per hour metric");
assert.strictEqual(review.metrics.averagePerOrder, 43.15, "earnings per order metric");

review = manager.mergeImports([
  { classification: "order-detail", rawOcrText: orderA, imageHash: "a" }
]);
assert.ok(review.warnings.includes("Daily summary screenshot missing."), "missing daily summary warning");

console.log("session-manager.test.js passed");
