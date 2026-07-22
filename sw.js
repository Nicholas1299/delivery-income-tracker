(function () {
  "use strict";

  var CACHE_NAME = "delivery-income-tracker-v3-grab-import-static";
  var APP_SHELL = [
    "./",
    "./index.html",
    "./manifest.json",
    "./css/styles.css",
    "./js/calculations.js",
    "./js/validation.js",
    "./js/storage.js",
    "./js/dashboard.js",
    "./js/records.js",
    "./js/export.js",
    "./js/image-processing.js",
    "./js/screenshot-parser.js",
    "./js/grab-parser.js",
    "./js/order-parser.js",
    "./js/image-classifier.js",
    "./js/session-manager.js",
    "./js/grab-import.js",
    "./js/ocr.js",
    "./js/ocr-review.js",
    "./js/import-review.js",
    "./js/app.js"
  ];

  self.addEventListener("install", function (event) {
    event.waitUntil(
      caches.open(CACHE_NAME).then(function (cache) {
        return cache.addAll(APP_SHELL);
      }).then(function () {
        return self.skipWaiting();
      })
    );
  });

  self.addEventListener("activate", function (event) {
    event.waitUntil(
      caches.keys().then(function (names) {
        return Promise.all(names.filter(function (name) {
          return name !== CACHE_NAME;
        }).map(function (name) {
          return caches.delete(name);
        }));
      }).then(function () {
        return self.clients.claim();
      })
    );
  });

  self.addEventListener("fetch", function (event) {
    if (event.request.method !== "GET") return;
    var url = new URL(event.request.url);
    if (url.hostname === "cdn.jsdelivr.net" || url.hostname.indexOf("tesseract.projectnaptha.com") >= 0) {
      event.respondWith(
        caches.open(CACHE_NAME).then(function (cache) {
          return cache.match(event.request).then(function (cached) {
            return cached || fetch(event.request).then(function (response) {
              if (response && response.ok) cache.put(event.request, response.clone());
              return response;
            });
          });
        })
      );
      return;
    }
    event.respondWith(
      caches.match(event.request).then(function (cached) {
        return cached || fetch(event.request);
      })
    );
  });
})();
