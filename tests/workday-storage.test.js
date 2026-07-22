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
}

function createIndexedDbMock() {
  const stores = {};
  const names = {
    contains: (name) => Boolean(stores[name])
  };
  function makeStore(name) {
    stores[name] = stores[name] || new Map();
    return {
      createIndex: () => {},
      getAll: () => {
        const req = new RequestMock();
        req.succeed(Array.from(stores[name].values()));
        return req;
      },
      get: (id) => {
        const req = new RequestMock();
        req.succeed(stores[name].get(id));
        return req;
      },
      add: (item) => stores[name].set(item.id, item),
      put: (item) => stores[name].set(item.id, item),
      delete: (id) => stores[name].delete(id),
      clear: () => stores[name].clear()
    };
  }
  return {
    stores,
    open() {
      const request = new RequestMock();
      const db = {
        objectStoreNames: names,
        createObjectStore: (name) => makeStore(name),
        close: () => {},
        transaction: (storeName) => {
          const name = Array.isArray(storeName) ? storeName[0] : storeName;
          const tx = { oncomplete: null, onerror: null, error: null };
          tx.objectStore = () => makeStore(name);
          setTimeout(() => tx.oncomplete && tx.oncomplete(), 1);
          return tx;
        }
      };
      request.result = db;
      setTimeout(() => {
        if (request.onupgradeneeded) request.onupgradeneeded();
        request.succeed(db);
      }, 0);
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

const session = {
  id: "session-a",
  date: "2026-07-20",
  platform: "grab",
  totalIncome: 86.30,
  totalOrders: 2,
  durationHours: 5,
  createdAt: "2026-07-20T00:00:00.000Z",
  updatedAt: "2026-07-20T00:00:00.000Z"
};
const orders = [
  { id: "order-a", sessionId: "session-a", date: "2026-07-20", time: "17:03", merchant: "WOK HEY", amount: 5.70, distanceKm: 2.78, status: "completed", fingerprint: "a" },
  { id: "order-b", sessionId: "session-a", date: "2026-07-20", time: "18:41", merchant: "ABC Chicken", amount: 10.40, distanceKm: 5.16, status: "completed", fingerprint: "b" }
];

(async () => {
  assert.strictEqual(storage.DB_VERSION, 3, "IndexedDB migration version");
  await storage.openDatabase();
  assert.ok(globalThis.indexedDB.stores.dailySessions, "dailySessions store created");
  assert.ok(globalThis.indexedDB.stores.deliveryOrders, "deliveryOrders store created");
  assert.ok(globalThis.indexedDB.stores.sourceImages, "sourceImages store created");

  await storage.saveWorkdaySession(session, orders, []);
  assert.strictEqual((await storage.getAllDailySessions()).length, 1, "session save");
  assert.strictEqual((await storage.getOrdersBySession("session-a")).length, 2, "linked order save");

  const duplicate = await storage.findDuplicateOrder({ ...orders[0], imageHash: "" });
  assert.strictEqual(duplicate.id, "order-a", "duplicate order prevention");

  await storage.deleteDailySession("session-a");
  assert.strictEqual((await storage.getAllDailySessions()).length, 0, "session deleted");
  assert.strictEqual((await storage.getAllDeliveryOrders()).length, 0, "delete session also deletes linked orders");

  console.log("workday-storage.test.js passed");
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
