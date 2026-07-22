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
  const stores = {
    records: new Map(),
    screenshots: new Map()
  };
  return {
    stores,
    open() {
      const request = new RequestMock();
      const db = {
        objectStoreNames: { contains: (name) => Boolean(stores[name]) },
        createObjectStore: (name) => {
          stores[name] = new Map();
          return { createIndex: () => {} };
        },
        close: () => {},
        transaction: (storeName) => {
          const name = Array.isArray(storeName) ? storeName[0] : storeName;
          const data = stores[name];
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
            add: (item) => {
              if (data.has(item.id)) {
                tx.error = new Error("Duplicate key");
                setTimeout(() => tx.onerror && tx.onerror(), 0);
                return;
              }
              data.set(item.id, item);
            },
            put: (item) => data.set(item.id, item),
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

const mock = createIndexedDbMock();
globalThis.indexedDB = mock;
globalThis.localStorage = {
  value: {},
  getItem(key) { return this.value[key] || null; },
  setItem(key, value) { this.value[key] = value; }
};

const storage = require("../js/storage.js");

const baseRecord = {
  id: "record-ocr-1",
  date: "2026-07-22",
  platform: "grab",
  startTime: "",
  endTime: "",
  source: "ocr",
  trustedDuration: true,
  grossIncome: 86.45,
  bonus: 0,
  tips: 0,
  expenses: 0,
  orders: 12,
  area: "Punggol",
  notes: "",
  durationHours: 4,
  totalIncome: 86.45,
  netIncome: 86.45,
  hourlyRate: 21.61,
  imageHash: "hash-a",
  screenshotId: "shot-hash-a",
  createdAt: "2026-07-22T00:00:00.000Z",
  updatedAt: "2026-07-22T00:00:00.000Z"
};

(async () => {
  storage.saveSettings({ saveScreenshots: true });
  assert.strictEqual(storage.getSettings().saveScreenshots, true, "screenshot setting persists");

  const blob = new Blob(["image-bytes"], { type: "image/jpeg" });
  await storage.addScreenshot(blob, { id: "shot-hash-a", type: "image/jpeg" });
  await storage.addRecord(baseRecord);

  const savedRecords = await storage.getAllRecords();
  assert.strictEqual(savedRecords.length, 1, "OCR record IndexedDB persistence");

  const shot = await storage.getScreenshot("shot-hash-a");
  assert.strictEqual(shot.blob.size, blob.size, "image Blob saved");

  const duplicate = await storage.findLikelyDuplicate({
    platform: "grab",
    date: "2026-07-22",
    totalIncome: 86.45,
    orders: 12,
    durationHours: 4,
    imageHash: "hash-a"
  });
  assert.strictEqual(duplicate.id, "record-ocr-1", "duplicate screenshot record detected");

  await storage.deleteRecord("record-ocr-1");
  assert.strictEqual((await storage.getAllRecords()).length, 0, "OCR record deleted");
  assert.strictEqual(await storage.getScreenshot("shot-hash-a"), undefined, "image Blob deleted with record");

  console.log("ocr-storage.test.js passed");
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
