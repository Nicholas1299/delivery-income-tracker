const assert = require("assert");
globalThis.DITCalculations = require("../js/calculations.js");
const validation = require("../js/validation.js");

const validInput = {
  date: "2026-07-21",
  platform: "grab",
  startTime: "09:00",
  endTime: "11:00",
  grossIncome: 20,
  bonus: 0,
  tips: 0,
  expenses: 0,
  orders: 0
};

assert.strictEqual(validation.validateInput(validInput).valid, true, "zero orders allowed");
assert.strictEqual(validation.validateInput({ ...validInput, grossIncome: -1 }).valid, false, "negative income rejected");
assert.strictEqual(validation.validateInput({ ...validInput, expenses: -1 }).valid, false, "negative expense rejected");
assert.strictEqual(validation.validateInput({ ...validInput, orders: 1.5 }).valid, false, "non-integer orders rejected");
assert.strictEqual(validation.validateInput({ ...validInput, startTime: "99:00" }).valid, false, "invalid time rejected");
assert.strictEqual(validation.validateInput({ ...validInput, date: "2026-02-31" }).valid, false, "invalid date rejected");
assert.strictEqual(validation.validateInput({ ...validInput, platform: "other" }).valid, false, "invalid platform rejected");

const validRecord = {
  id: "record-12345",
  date: "2026-07-21",
  platform: "foodpanda",
  startTime: "22:00",
  endTime: "01:00",
  grossIncome: 60,
  bonus: 5,
  tips: 2,
  expenses: 7,
  orders: 8,
  area: "Central",
  notes: "",
  durationHours: 3,
  totalIncome: 67,
  netIncome: 60,
  hourlyRate: 20,
  createdAt: "2026-07-21T10:00:00.000Z",
  updatedAt: "2026-07-21T10:00:00.000Z"
};

assert.strictEqual(validation.validateImportPayload({ records: [validRecord] }).valid, true, "valid import accepted");
assert.strictEqual(validation.validateImportPayload({ wrong: [] }).valid, false, "invalid import structure rejected");
assert.strictEqual(validation.validateImportPayload({ records: [{ ...validRecord, id: "" }] }).valid, false, "invalid import record rejected");

console.log("validation.test.js passed");
