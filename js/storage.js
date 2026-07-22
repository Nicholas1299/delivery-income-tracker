(function (root) {
  "use strict";

  var DB_NAME = "delivery-income-tracker-v1";
  var DB_VERSION = 3;
  var STORE_NAME = "records";
  var SCREENSHOT_STORE = "screenshots";
  var DAILY_SESSION_STORE = "dailySessions";
  var DELIVERY_ORDER_STORE = "deliveryOrders";
  var SOURCE_IMAGE_STORE = "sourceImages";
  var SETTINGS_KEY = "delivery-income-tracker-settings-v1";

  function openDatabase() {
    return new Promise(function (resolve, reject) {
      if (!root.indexedDB) {
        reject(new Error("IndexedDB is not available in this browser."));
        return;
      }
      var request = root.indexedDB.open(DB_NAME, DB_VERSION);
      request.onerror = function () { reject(new Error("IndexedDB open failed: " + request.error.message)); };
      request.onupgradeneeded = function () {
        var db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          var store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
          store.createIndex("date", "date", { unique: false });
          store.createIndex("platform", "platform", { unique: false });
          store.createIndex("updatedAt", "updatedAt", { unique: false });
        }
        if (!db.objectStoreNames.contains(SCREENSHOT_STORE)) {
          db.createObjectStore(SCREENSHOT_STORE, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(DAILY_SESSION_STORE)) {
          var sessions = db.createObjectStore(DAILY_SESSION_STORE, { keyPath: "id" });
          sessions.createIndex("date", "date", { unique: false });
          sessions.createIndex("platform", "platform", { unique: false });
        }
        if (!db.objectStoreNames.contains(DELIVERY_ORDER_STORE)) {
          var orders = db.createObjectStore(DELIVERY_ORDER_STORE, { keyPath: "id" });
          orders.createIndex("sessionId", "sessionId", { unique: false });
          orders.createIndex("date", "date", { unique: false });
          orders.createIndex("fingerprint", "fingerprint", { unique: false });
        }
        if (!db.objectStoreNames.contains(SOURCE_IMAGE_STORE)) {
          var images = db.createObjectStore(SOURCE_IMAGE_STORE, { keyPath: "id" });
          images.createIndex("sessionId", "sessionId", { unique: false });
          images.createIndex("imageHash", "imageHash", { unique: false });
        }
      };
      request.onsuccess = function () { resolve(request.result); };
    });
  }

  function transaction(storeMode, callback) {
    return openDatabase().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE_NAME, storeMode);
        var store = tx.objectStore(STORE_NAME);
        var result;
        tx.oncomplete = function () {
          db.close();
          resolve(result);
        };
        tx.onerror = function () {
          db.close();
          reject(new Error("IndexedDB transaction failed: " + tx.error.message));
        };
        try {
          result = callback(store);
        } catch (error) {
          db.close();
          reject(error);
        }
      });
    });
  }

  function namedTransaction(storeName, storeMode, callback) {
    return openDatabase().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(storeName, storeMode);
        var store = tx.objectStore(storeName);
        var result;
        tx.oncomplete = function () {
          db.close();
          resolve(result);
        };
        tx.onerror = function () {
          db.close();
          reject(new Error("IndexedDB transaction failed: " + tx.error.message));
        };
        try {
          result = callback(store);
        } catch (error) {
          db.close();
          reject(error);
        }
      });
    });
  }

  function requestToPromise(request) {
    return new Promise(function (resolve, reject) {
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { reject(request.error); };
    });
  }

  function getAllRecords() {
    return transaction("readonly", function (store) {
      return requestToPromise(store.getAll());
    }).then(function (recordsPromise) {
      return recordsPromise;
    }).then(function (records) {
      return records.sort(function (a, b) {
        return (b.date + "T" + b.startTime + b.updatedAt).localeCompare(a.date + "T" + a.startTime + a.updatedAt);
      });
    });
  }

  function getRecord(id) {
    return transaction("readonly", function (store) {
      return requestToPromise(store.get(id));
    }).then(function (recordPromise) { return recordPromise; });
  }

  function addRecord(record) {
    return transaction("readwrite", function (store) {
      store.add(record);
      return record;
    });
  }

  function updateRecord(record) {
    return transaction("readwrite", function (store) {
      store.put(record);
      return record;
    });
  }

  function deleteRecord(id) {
    return getRecord(id).then(function (record) {
      return transaction("readwrite", function (store) {
        store.delete(id);
        return id;
      }).then(function () {
        if (record && record.screenshotId) {
          return deleteScreenshot(record.screenshotId).then(function () { return id; });
        }
        return id;
      });
    });
  }

  function clearRecords() {
    return transaction("readwrite", function (store) {
      store.clear();
      return true;
    }).then(function () {
      return namedTransaction(SCREENSHOT_STORE, "readwrite", function (store) {
        store.clear();
        return true;
      });
    }).then(function () {
      return namedTransaction(DAILY_SESSION_STORE, "readwrite", function (store) {
        store.clear();
        return true;
      });
    }).then(function () {
      return namedTransaction(DELIVERY_ORDER_STORE, "readwrite", function (store) {
        store.clear();
        return true;
      });
    }).then(function () {
      return namedTransaction(SOURCE_IMAGE_STORE, "readwrite", function (store) {
        store.clear();
        return true;
      });
    });
  }

  function importRecords(records) {
    return getAllRecords().then(function (existing) {
      var existingIds = {};
      var existingFingerprints = {};
      existing.forEach(function (record) {
        existingIds[record.id] = true;
        existingFingerprints[recordFingerprint(record)] = true;
      });
      var seenIncoming = {};
      var uniqueRecords = records.filter(function (record) {
        var fingerprint = recordFingerprint(record);
        if (existingIds[record.id] || existingFingerprints[fingerprint] || seenIncoming[fingerprint]) return false;
        seenIncoming[fingerprint] = true;
        return true;
      });
      return transaction("readwrite", function (store) {
        uniqueRecords.forEach(function (record) { store.add(record); });
        return { imported: uniqueRecords.length, skipped: records.length - uniqueRecords.length };
      });
    });
  }

  function recordFingerprint(record) {
    return [
      record.date,
      record.platform,
      record.startTime,
      record.endTime,
      Number(record.grossIncome || 0).toFixed(2),
      Number(record.bonus || 0).toFixed(2),
      Number(record.tips || 0).toFixed(2),
      Number(record.expenses || 0).toFixed(2),
      Number(record.orders || 0),
      String(record.area || "").trim().toLowerCase(),
      String(record.notes || "").trim()
    ].join("|");
  }

  function getSettings() {
    var defaults = { monthlyGoal: 0, theme: "light", saveScreenshots: false };
    try {
      return Object.assign(defaults, JSON.parse(root.localStorage.getItem(SETTINGS_KEY) || "{}"));
    } catch (error) {
      return defaults;
    }
  }

  function saveSettings(settings) {
    var next = Object.assign(getSettings(), settings);
    root.localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    return next;
  }

  function addScreenshot(blob, metadata) {
    var now = new Date().toISOString();
    var item = {
      id: metadata && metadata.id ? metadata.id : "shot-" + now + "-" + Math.random().toString(36).slice(2),
      blob: blob,
      type: metadata && metadata.type ? metadata.type : blob.type,
      size: blob.size,
      createdAt: now
    };
    return namedTransaction(SCREENSHOT_STORE, "readwrite", function (store) {
      store.put(item);
      return item;
    });
  }

  function getScreenshot(id) {
    return namedTransaction(SCREENSHOT_STORE, "readonly", function (store) {
      return requestToPromise(store.get(id));
    }).then(function (screenshotPromise) { return screenshotPromise; });
  }

  function deleteScreenshot(id) {
    return namedTransaction(SCREENSHOT_STORE, "readwrite", function (store) {
      store.delete(id);
      return id;
    });
  }

  function findLikelyDuplicate(candidate) {
    return getAllRecords().then(function (records) {
      return records.find(function (record) {
        if (candidate.imageHash && record.imageHash && candidate.imageHash === record.imageHash) return true;
        return record.platform === candidate.platform &&
          record.date === candidate.date &&
          Math.abs(Number(record.totalIncome || 0) - Number(candidate.totalIncome || 0)) < 0.01 &&
          Number(record.orders || 0) === Number(candidate.orders || 0) &&
          Math.abs(Number(record.durationHours || 0) - Number(candidate.durationHours || 0)) < 0.05;
      }) || null;
    });
  }

  function getAllFromStore(storeName) {
    return namedTransaction(storeName, "readonly", function (store) {
      return requestToPromise(store.getAll());
    }).then(function (itemsPromise) { return itemsPromise; });
  }

  function addDailySession(session) {
    return namedTransaction(DAILY_SESSION_STORE, "readwrite", function (store) {
      store.add(session);
      return session;
    });
  }

  function updateDailySession(session) {
    return namedTransaction(DAILY_SESSION_STORE, "readwrite", function (store) {
      store.put(session);
      return session;
    });
  }

  function getAllDailySessions() {
    return getAllFromStore(DAILY_SESSION_STORE).then(function (sessions) {
      return sessions.sort(function (a, b) {
        return (b.date + b.updatedAt).localeCompare(a.date + a.updatedAt);
      });
    });
  }

  function addDeliveryOrders(orders) {
    return namedTransaction(DELIVERY_ORDER_STORE, "readwrite", function (store) {
      orders.forEach(function (order) { store.add(order); });
      return orders;
    });
  }

  function getAllDeliveryOrders() {
    return getAllFromStore(DELIVERY_ORDER_STORE);
  }

  function getOrdersBySession(sessionId) {
    return getAllDeliveryOrders().then(function (orders) {
      return orders.filter(function (order) { return order.sessionId === sessionId; }).sort(function (a, b) {
        return String(a.time || "").localeCompare(String(b.time || ""));
      });
    });
  }

  function addSourceImages(images) {
    if (!images || images.length === 0) return Promise.resolve([]);
    return namedTransaction(SOURCE_IMAGE_STORE, "readwrite", function (store) {
      images.forEach(function (image) { store.put(image); });
      return images;
    });
  }

  function getAllSourceImages() {
    return getAllFromStore(SOURCE_IMAGE_STORE);
  }

  function orderFingerprint(order) {
    return [
      order.date,
      order.time,
      String(order.merchant || "").trim().toLowerCase(),
      Number(order.amount || 0).toFixed(2),
      String(order.orderId || "").trim().toLowerCase(),
      String(order.imageHash || "").trim()
    ].join("|");
  }

  function findDuplicateOrder(candidate) {
    return getAllDeliveryOrders().then(function (orders) {
      var fingerprint = orderFingerprint(candidate);
      return orders.find(function (order) {
        if (candidate.imageHash && order.imageHash && candidate.imageHash === order.imageHash) return true;
        if (candidate.orderId && order.orderId && candidate.orderId === order.orderId) return true;
        return orderFingerprint(order) === fingerprint;
      }) || null;
    });
  }

  function saveWorkdaySession(session, orders, sourceImages) {
    return addDailySession(session).then(function () {
      return addDeliveryOrders(orders);
    }).then(function () {
      return addSourceImages(sourceImages);
    }).then(function () {
      return { session: session, orders: orders, sourceImages: sourceImages || [] };
    });
  }

  function deleteDailySession(sessionId) {
    return getAllDeliveryOrders().then(function (orders) {
      return namedTransaction(DELIVERY_ORDER_STORE, "readwrite", function (store) {
        orders.filter(function (order) { return order.sessionId === sessionId; }).forEach(function (order) {
          store.delete(order.id);
        });
        return true;
      });
    }).then(function () {
      return getAllSourceImages().then(function (images) {
        return namedTransaction(SOURCE_IMAGE_STORE, "readwrite", function (store) {
          images.filter(function (image) { return image.sessionId === sessionId; }).forEach(function (image) {
            store.delete(image.id);
          });
          return true;
        });
      });
    }).then(function () {
      return namedTransaction(DAILY_SESSION_STORE, "readwrite", function (store) {
        store.delete(sessionId);
        return sessionId;
      });
    });
  }

  var api = {
    DB_NAME: DB_NAME,
    DB_VERSION: DB_VERSION,
    STORE_NAME: STORE_NAME,
    SCREENSHOT_STORE: SCREENSHOT_STORE,
    DAILY_SESSION_STORE: DAILY_SESSION_STORE,
    DELIVERY_ORDER_STORE: DELIVERY_ORDER_STORE,
    SOURCE_IMAGE_STORE: SOURCE_IMAGE_STORE,
    openDatabase: openDatabase,
    getAllRecords: getAllRecords,
    getRecord: getRecord,
    addRecord: addRecord,
    updateRecord: updateRecord,
    deleteRecord: deleteRecord,
    clearRecords: clearRecords,
    importRecords: importRecords,
    recordFingerprint: recordFingerprint,
    getSettings: getSettings,
    saveSettings: saveSettings,
    addScreenshot: addScreenshot,
    getScreenshot: getScreenshot,
    deleteScreenshot: deleteScreenshot,
    findLikelyDuplicate: findLikelyDuplicate,
    addDailySession: addDailySession,
    updateDailySession: updateDailySession,
    getAllDailySessions: getAllDailySessions,
    addDeliveryOrders: addDeliveryOrders,
    getAllDeliveryOrders: getAllDeliveryOrders,
    getOrdersBySession: getOrdersBySession,
    addSourceImages: addSourceImages,
    getAllSourceImages: getAllSourceImages,
    orderFingerprint: orderFingerprint,
    findDuplicateOrder: findDuplicateOrder,
    saveWorkdaySession: saveWorkdaySession,
    deleteDailySession: deleteDailySession
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DITStorage = api;
})(typeof window !== "undefined" ? window : globalThis);
