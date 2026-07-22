(function (root) {
  "use strict";

  var DB_NAME = "delivery-income-tracker-v1";
  var DB_VERSION = 1;
  var STORE_NAME = "records";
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
    return transaction("readwrite", function (store) {
      store.delete(id);
      return id;
    });
  }

  function clearRecords() {
    return transaction("readwrite", function (store) {
      store.clear();
      return true;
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
    var defaults = { monthlyGoal: 0, theme: "light" };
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

  var api = {
    DB_NAME: DB_NAME,
    STORE_NAME: STORE_NAME,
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
    saveSettings: saveSettings
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DITStorage = api;
})(typeof window !== "undefined" ? window : globalThis);
