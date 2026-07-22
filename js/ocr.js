(function (root) {
  "use strict";

  function emit(callbacks, state, percent) {
    if (callbacks && typeof callbacks.progress === "function") callbacks.progress(state, percent);
  }

  function normalizeStatus(status) {
    var text = String(status || "").toLowerCase();
    if (/load|init/.test(text)) return "Loading OCR engine";
    if (/recogniz|text/.test(text)) return "Reading text";
    return "Processing image";
  }

  function ensureTesseract() {
    if (root.Tesseract && typeof root.Tesseract.recognize === "function") return Promise.resolve(root.Tesseract);
    if (root.navigator && root.navigator.onLine === false) {
      return Promise.reject(new Error("OCR resources are not available offline yet. Connect once to download them."));
    }
    return Promise.reject(new Error("OCR engine could not load. Check your connection and retry."));
  }

  function runOcr(file, callbacks) {
    emit(callbacks, "Processing image", 0.08);
    return root.DITImageProcessing.preprocessImage(file).then(function (image) {
      emit(callbacks, "Loading OCR engine", 0.18);
      return ensureTesseract().then(function (Tesseract) {
        return Tesseract.recognize(image.processedDataUrl, "chi_sim+eng", {
          logger: function (message) {
            var percent = typeof message.progress === "number" ? 0.2 + message.progress * 0.62 : 0.25;
            emit(callbacks, normalizeStatus(message.status), percent);
          }
        }).then(function (result) {
          emit(callbacks, "Extracting fields", 0.88);
          var parsed = root.DITScreenshotParser.parseScreenshotText((result.data && result.data.text) || "");
          emit(callbacks, "Complete", 1);
          return Object.assign(parsed, { image: image });
        });
      });
    }).catch(function (error) {
      emit(callbacks, "Failed", 1);
      throw error;
    });
  }

  var api = { runOcr: runOcr };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DITOcr = api;
})(typeof window !== "undefined" ? window : globalThis);
