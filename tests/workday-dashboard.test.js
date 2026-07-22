const assert = require("assert");

globalThis.DITCalculations = require("../js/calculations.js");
globalThis.DITGrabParser = require("../js/grab-parser.js");
globalThis.DITOrderParser = require("../js/order-parser.js");
globalThis.DITSessionManager = require("../js/session-manager.js");

const nodes = {};
globalThis.document = {
  getElementById(id) {
    nodes[id] = nodes[id] || { textContent: "", style: {} };
    return nodes[id];
  }
};

const dashboard = require("../js/dashboard.js");
const today = globalThis.DITCalculations.todayLocalDate();
const sessions = [{
  id: "session-dashboard",
  date: today,
  platform: "grab",
  totalIncome: 86.30,
  totalOrders: 2,
  durationHours: 4,
  averagePerOrder: 43.15
}];
const orders = [
  { sessionId: "session-dashboard", date: today, time: "17:03", merchant: "WOK HEY", amount: 50, distanceKm: 2, status: "completed", dropoffAddress: "Hougang Parkview" },
  { sessionId: "session-dashboard", date: today, time: "18:41", merchant: "WOK HEY", amount: 36.30, distanceKm: 1, status: "completed", dropoffAddress: "Hougang Parkview" }
];

dashboard.updateDashboard([], { monthlyGoal: 100, theme: "light" }, sessions, orders);

assert.strictEqual(nodes["today-net"].textContent, "SGD 86.30", "dashboard refresh includes workday income");
assert.strictEqual(nodes["today-orders"].textContent, "2", "dashboard refresh includes workday orders");
assert.strictEqual(nodes["stat-grab"].textContent, "SGD 86.30", "statistics refresh includes Grab workday");
assert.strictEqual(nodes["stat-order-earning"].textContent, "SGD 43.15", "earnings per order statistic");
assert.strictEqual(nodes["stat-km-earning"].textContent, "SGD 28.77/km", "earnings per km statistic");
assert.strictEqual(nodes["stat-top-merchant"].textContent, "WOK HEY", "top merchant statistic");
assert.strictEqual(nodes["stat-top-area"].textContent, "Hougang Parkview", "top area statistic");

console.log("workday-dashboard.test.js passed");
