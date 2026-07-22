(function (root) {
  "use strict";

  function emit(callbacks, state, percent) {
    if (callbacks && typeof callbacks.progress === "function") callbacks.progress(state, percent);
  }

  function ensureTesseract() {
    if (root.Tesseract && typeof root.Tesseract.recognize === "function") return Promise.resolve(root.Tesseract);
    if (root.navigator && root.navigator.onLine === false) {
      return Promise.reject(new Error("OCR resources are not available offline yet. Connect once to download Chinese and English recognition files."));
    }
    return Promise.reject(new Error("OCR engine could not load. Check your connection and retry."));
  }

  function recognizeOne(file, index, total, callbacks) {
    emit(callbacks, "Processing image " + (index + 1) + " of " + total, index / total);
    return root.DITImageProcessing.preprocessImage(file).then(function (image) {
      return ensureTesseract().then(function (Tesseract) {
        return recognizeImageSet(Tesseract, image, index, total, callbacks).then(function (text) {
          var normalized = root.DITGrabParser.normalizeOcrText(text);
          return {
            fileName: file.name || "image-" + (index + 1),
            rawOcrText: text,
            normalizedOcrText: normalized,
            imageHash: image.imageHash,
            image: image,
            classification: root.DITImageClassifier.classifyText(normalized)
          };
        });
      });
    });
  }

  function recognizeImageSet(Tesseract, image, index, total, callbacks) {
    var sources = [image.processedDataUrl].concat(image.regionDataUrls || []);
    var output = [];
    var chain = Promise.resolve();
    sources.forEach(function (dataUrl, regionIndex) {
      chain = chain.then(function () {
        return Tesseract.recognize(dataUrl, "chi_sim+eng", {
          logger: function (message) {
            var regionShare = 1 / Math.max(1, sources.length);
            var imageProgress = (regionIndex * regionShare) + Math.max(0, Math.min(1, Number(message.progress || 0))) * regionShare;
            var progress = (index + imageProgress) / total;
            emit(callbacks, regionIndex === 0 ? "Reading text " + (index + 1) + " of " + total : "Reading fallback region " + regionIndex, progress);
          }
        }).then(function (result) {
          output.push((result.data && result.data.text) || "");
        });
      });
    });
    return chain.then(function () { return output.join("\n"); });
  }

  function importFiles(files, callbacks) {
    var list = Array.prototype.slice.call(files || []);
    if (list.length === 0) return Promise.reject(new Error("Select at least one Grab screenshot."));
    var checks = list.map(root.DITImageProcessing.validateImageFile);
    var invalid = checks.find(function (check) { return !check.valid; });
    if (invalid) return Promise.reject(new Error(invalid.error));
    var chain = Promise.resolve([]);
    list.forEach(function (file, index) {
      chain = chain.then(function (results) {
        return recognizeOne(file, index, list.length, callbacks).then(function (result) {
          results.push(result);
          return results;
        });
      });
    });
    return chain.then(function (results) {
      emit(callbacks, "Extracting fields", 0.95);
      var review = root.DITSessionManager.mergeImports(results);
      emit(callbacks, "Complete", 1);
      return Object.assign(review, { images: results });
    }).catch(function (error) {
      emit(callbacks, "Failed", 1);
      throw error;
    });
  }

  var api = { importFiles: importFiles };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DITGrabImport = api;
})(typeof window !== "undefined" ? window : globalThis);
