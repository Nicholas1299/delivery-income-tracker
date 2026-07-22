const assert = require("assert");
const fs = require("fs");

globalThis.DITCalculations = require("../js/calculations.js");
const calculations = globalThis.DITCalculations;
const validation = require("../js/validation.js");
const recordsModule = require("../js/records.js");
const exportModule = require("../js/export.js");

class RequestMock {
  constructor() {
    this.result = undefined;
    this.error = null;
    this.onsuccess = null;
    this.onerror = null;
  }
  succeed(result) {
    this.result = result;
    setTimeout(() => this.onsuccess && this.onsuccess({ target: this }), 0);
  }
}

function createIndexedDbMock() {
  const data = new Map();
  return {
    open() {
      const request = new RequestMock();
      const db = {
        objectStoreNames: { contains: () => true },
        createObjectStore: () => ({ createIndex: () => {} }),
        close: () => {},
        transaction: () => {
          const tx = { oncomplete: null, onerror: null, error: null };
          const store = {
            getAll: () => {
              const req = new RequestMock();
              req.succeed(Array.from(data.values()));
              return req;
            },
            get: (id) => {
              const req = new RequestMock();
              req.succeed(data.get(id));
              return req;
            },
            add: (record) => data.set(record.id, record),
            put: (record) => data.set(record.id, record),
            delete: (id) => data.delete(id),
            clear: () => data.clear()
          };
          setTimeout(() => tx.oncomplete && tx.oncomplete(), 1);
          tx.objectStore = () => store;
          return tx;
        }
      };
      request.succeed(db);
      return request;
    }
  };
}

globalThis.indexedDB = createIndexedDbMock();
globalThis.localStorage = {
  value: {},
  getItem(key) { return this.value[key] || null; },
  setItem(key, value) { this.value[key] = value; }
};

const storage = require("../js/storage.js");

function makeRecord(input) {
  const now = "2026-07-21T12:00:00.000Z";
  return {
    ...input,
    ...calculations.calculateRecord(input),
    createdAt: input.createdAt || now,
    updatedAt: input.updatedAt || now
  };
}

const today = calculations.todayLocalDate();

const grab = makeRecord({
  id: "accept-grab-1",
  date: today,
  platform: "grab",
  startTime: "18:00",
  endTime: "22:00",
  grossIncome: 80,
  bonus: 10,
  tips: 5,
  expenses: 8,
  orders: 12,
  area: "Punggol",
  notes: ""
});

const foodpanda = makeRecord({
  id: "accept-foodpanda-1",
  date: today,
  platform: "foodpanda",
  startTime: "22:00",
  endTime: "01:00",
  grossIncome: 60,
  bonus: 0,
  tips: 3,
  expenses: 5,
  orders: 8,
  area: "Sengkang",
  notes: ""
});

assert.deepStrictEqual(
  {
    durationHours: grab.durationHours,
    totalIncome: grab.totalIncome,
    netIncome: grab.netIncome,
    hourlyRate: grab.hourlyRate
  },
  { durationHours: 4, totalIncome: 95, netIncome: 87, hourlyRate: 21.75 },
  "Grab acceptance record calculates correctly"
);

assert.deepStrictEqual(
  {
    durationHours: foodpanda.durationHours,
    totalIncome: foodpanda.totalIncome,
    netIncome: foodpanda.netIncome,
    hourlyRate: foodpanda.hourlyRate
  },
  { durationHours: 3, totalIncome: 63, netIncome: 58, hourlyRate: 19.33 },
  "Foodpanda cross-midnight acceptance record calculates correctly"
);

(async () => {
  await storage.clearRecords();
  await storage.addRecord(grab);
  await storage.addRecord(foodpanda);

  let stored = await storage.getAllRecords();
  assert.strictEqual(stored.length, 2, "IndexedDB records added");
  assert.strictEqual(stored[0].id, "accept-foodpanda-1", "records sorted newest start time first");

  const totals = calculations.summarize(stored, today);
  assert.strictEqual(totals.todayNet, 145, "dashboard today net updates");
  assert.strictEqual(totals.todayHours, 7, "dashboard today hours updates");
  assert.strictEqual(totals.todayOrders, 20, "dashboard today orders updates");
  assert.strictEqual(totals.todayHourly, 20.71, "dashboard today hourly rate updates");
  assert.strictEqual(totals.weekNet, 145, "weekly income updates");
  assert.strictEqual(totals.monthNet, 145, "monthly income updates");
  assert.strictEqual(totals.grabNet, 87, "Grab statistics update");
  assert.strictEqual(totals.foodpandaNet, 58, "Foodpanda statistics update");

  assert.strictEqual(recordsModule.filterRecords(stored, today, "").length, 2, "date filter works");
  assert.strictEqual(recordsModule.filterRecords(stored, "", "grab").length, 1, "platform filter works");

  await storage.updateRecord({ ...grab, id: "accept-grab-1", orders: 13, updatedAt: "2026-07-21T13:00:00.000Z" });
  stored = await storage.getAllRecords();
  assert.strictEqual(stored.find((record) => record.id === "accept-grab-1").orders, 13, "edit record works");

  await storage.deleteRecord("accept-grab-1");
  stored = await storage.getAllRecords();
  assert.strictEqual(stored.length, 1, "delete record works after confirmation path");

  storage.saveSettings({ monthlyGoal: 1200, theme: "dark" });
  assert.deepStrictEqual(storage.getSettings(), { monthlyGoal: 1200, theme: "dark", saveScreenshots: false }, "monthly target and dark mode save after refresh");

  const json = exportModule.toJson([grab, foodpanda]);
  const parsed = JSON.parse(json);
  assert.strictEqual(validation.validateImportPayload(parsed).valid, true, "JSON export imports cleanly");

  await storage.clearRecords();
  let summary = await storage.importRecords(parsed.records);
  assert.deepStrictEqual(summary, { imported: 2, skipped: 0 }, "JSON import restores records");
  summary = await storage.importRecords(parsed.records);
  assert.deepStrictEqual(summary, { imported: 0, skipped: 2 }, "duplicate JSON import skips duplicates");

  const csv = exportModule.toCsv(parsed.records);
  assert.ok(csv.charCodeAt(0) === 0xFEFF, "CSV has Excel UTF-8 BOM");
  assert.ok(csv.includes("Punggol") && csv.includes("Sengkang"), "CSV contains acceptance records");

  assert.strictEqual(validation.validateInput({ ...grab, grossIncome: -1 }).valid, false, "negative income is blocked");
  assert.strictEqual(validation.validateInput({ ...grab, expenses: -1 }).valid, false, "negative expenses are blocked");
  assert.strictEqual(validation.validateInput({ ...grab, startTime: "18:00", endTime: "18:00" }).valid, false, "zero-hour entry is blocked");
  assert.strictEqual(validation.validateInput({ ...grab, startTime: "99:00" }).valid, false, "invalid time is blocked");
  assert.strictEqual(validation.validateInput({ ...grab, date: "2026-02-31" }).valid, false, "invalid date is blocked");
  assert.strictEqual(validation.validateInput({ ...grab, platform: "other" }).valid, false, "invalid platform is blocked");

  const app = fs.readFileSync("js/app.js", "utf8");
  assert.ok(app.includes("if (submitting) return;"), "duplicate form submission is blocked");
  assert.ok(app.includes("Delete this record? This cannot be undone."), "delete requires confirmation");
  assert.ok(app.includes("Invalid JSON import file."), "invalid JSON has clear message");
  assert.ok(app.includes("toast("), "success and error actions use visible feedback");

  console.log("acceptance.test.js passed");
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
