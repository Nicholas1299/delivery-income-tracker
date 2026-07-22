const assert = require("assert");

globalThis.DITCalculations = require("../js/calculations.js");
const parser = require("../js/screenshot-parser.js");
const validation = require("../js/validation.js");

let money = parser.parseMoneyValue("S$86.45");
assert.strictEqual(money.value, 86.45, "S$ amount parsed");
assert.strictEqual(parser.parseMoneyValue("$86.45").value, 86.45, "dollar amount parsed");
assert.strictEqual(parser.parseMoneyValue("SGD 86.45").value, 86.45, "SGD amount parsed");
assert.strictEqual(parser.parseMoneyValue("86.45").value, 86.45, "plain amount parsed");
assert.strictEqual(parser.parseMoneyValue("86").ambiguous, true, "integer amount needs confirmation");

const grab = parser.parseScreenshotText([
  "Grab",
  "Date 22/07/2026",
  "Online time 22:00 - 01:00",
  "Total earnings S$86.45",
  "Bonus S$10.00",
  "Tips $5.50",
  "12 trips",
  "Area Punggol"
].join("\n"));
assert.strictEqual(grab.fields.platform, "grab", "Grab detection");
assert.strictEqual(grab.fields.date, "2026-07-22", "DD/MM/YYYY date parsing");
assert.strictEqual(grab.fields.startTime, "22:00", "start time parsing");
assert.strictEqual(grab.fields.endTime, "01:00", "end time parsing");
assert.strictEqual(globalThis.DITCalculations.calculateDurationHours(grab.fields.startTime, grab.fields.endTime), 3, "cross-midnight calculation");
assert.strictEqual(grab.fields.grossIncome, 86.45, "gross income parsing");
assert.strictEqual(grab.fields.bonus, 10, "bonus parsing");
assert.strictEqual(grab.fields.tips, 5.5, "tips parsing");
assert.strictEqual(grab.fields.orders, 12, "trip count parsing");

const panda = parser.parseScreenshotText([
  "Foodpanda",
  "Jul 22, 2026",
  "Working hours 4h 30m",
  "Earnings SGD 63.00",
  "Quest 3.00",
  "10 deliveries"
].join("\n"));
assert.strictEqual(panda.fields.platform, "foodpanda", "Foodpanda detection");
assert.strictEqual(panda.fields.date, "2026-07-22", "MMM DD, YYYY date parsing");
assert.strictEqual(panda.fields.durationHours, 4.5, "duration-only screenshots parsed");
assert.strictEqual(panda.fields.orders, 10, "delivery count parsing");

const empty = parser.parseScreenshotText("");
assert.ok(empty.warnings.length > 0, "empty OCR result has warning");
assert.strictEqual(empty.confidences.platform, "not detected", "empty OCR confidence");

const ambiguous = parser.parseScreenshotText("Grab\nEarnings SGD 86\nOrders 8");
assert.ok(ambiguous.warnings.some((warning) => warning.includes("decimal")), "ambiguous amount warning");

const corrected = {
  date: panda.fields.date,
  platform: panda.fields.platform,
  startTime: "",
  endTime: "",
  durationHours: 4.5,
  trustedDuration: true,
  source: "ocr",
  grossIncome: 63,
  bonus: 3,
  tips: 0,
  expenses: 0,
  orders: 10
};
assert.strictEqual(validation.validateInput(corrected).valid, true, "manual correction before OCR save is accepted");

console.log("screenshot-parser.test.js passed");
