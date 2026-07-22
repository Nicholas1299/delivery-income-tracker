const assert = require("assert");
const calculations = require("../js/calculations.js");

assert.strictEqual(calculations.calculateDurationHours("09:00", "17:30"), 8.5, "normal duration");
assert.strictEqual(calculations.calculateDurationHours("22:00", "01:00"), 3, "cross-midnight duration");
assert.strictEqual(calculations.getWeekStart("2026-07-21"), "2026-07-20", "local week starts Monday");
assert.strictEqual(calculations.getWeekStart("2026-07-26"), "2026-07-20", "Sunday belongs to same local week");

const record = calculations.calculateRecord({
  startTime: "10:00",
  endTime: "14:00",
  grossIncome: 80,
  bonus: 10,
  tips: 5,
  expenses: 15
});

assert.strictEqual(record.totalIncome, 95, "total income");
assert.strictEqual(record.netIncome, 80, "net income");
assert.strictEqual(record.hourlyRate, 20, "hourly rate");

const zeroIncome = calculations.calculateRecord({
  startTime: "10:00",
  endTime: "11:00",
  grossIncome: 0,
  bonus: 0,
  tips: 0,
  expenses: 0
});

assert.strictEqual(zeroIncome.totalIncome, 0, "zero total income");
assert.strictEqual(zeroIncome.netIncome, 0, "zero net income");
assert.strictEqual(zeroIncome.hourlyRate, 0, "zero hourly income");
assert.throws(() => calculations.calculateDurationHours("10:00", "10:00"), /zero/, "zero duration rejected");
assert.throws(() => calculations.calculateDurationHours("25:00", "10:00"), /Invalid time/, "invalid time rejected");

console.log("calculations.test.js passed");
