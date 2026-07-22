const assert = require("assert");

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
  fail(error) {
    this.error = error;
    setTimeout(() => this.onerror && this.onerror({ target: this }), 0);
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
            add: (record) => {
              if (data.has(record.id)) {
                tx.error = new Error("Duplicate key");
                setTimeout(() => tx.onerror && tx.onerror(), 0);
                return;
              }
              data.set(record.id, record);
            },
            put: (record) => data.set(record.id, record),
            delete: (id) => data.delete(id),
            clear: () => data.clear()
          };
          setTimeout(() => {
            if (!tx.error && tx.oncomplete) tx.oncomplete();
          }, 1);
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

const baseRecord = {
  id: "record-a",
  date: "2026-07-21",
  platform: "grab",
  startTime: "09:00",
  endTime: "10:00",
  grossIncome: 10,
  bonus: 0,
  tips: 0,
  expenses: 0,
  orders: 1,
  area: "",
  notes: "",
  durationHours: 1,
  totalIncome: 10,
  netIncome: 10,
  hourlyRate: 10,
  createdAt: "2026-07-21T00:00:00.000Z",
  updatedAt: "2026-07-21T00:00:00.000Z"
};

(async () => {
  await storage.clearRecords();
  await storage.addRecord(baseRecord);
  let records = await storage.getAllRecords();
  assert.strictEqual(records.length, 1, "IndexedDB add");

  await storage.updateRecord({ ...baseRecord, netIncome: 20, hourlyRate: 20 });
  records = await storage.getAllRecords();
  assert.strictEqual(records[0].netIncome, 20, "IndexedDB update");

  const importSummary = await storage.importRecords([
    { ...baseRecord, id: "record-a" },
    { ...baseRecord, id: "record-b", date: "2026-07-22", startTime: "11:00", endTime: "12:00" },
    { ...baseRecord, id: "record-c" }
  ]);
  assert.deepStrictEqual(importSummary, { imported: 1, skipped: 2 }, "duplicate import skipped by id and content");

  await storage.deleteRecord("record-a");
  records = await storage.getAllRecords();
  assert.strictEqual(records.length, 1, "IndexedDB delete");
  assert.strictEqual(records[0].id, "record-b", "remaining imported record");

  storage.saveSettings({ monthlyGoal: 1200, theme: "dark" });
  assert.strictEqual(storage.getSettings().theme, "dark", "settings saved");
  console.log("storage.test.js passed");
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
