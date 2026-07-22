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
        return recognizeImageSet(Tesseract, image, index, total, callbacks).then(function (ocrResult) {
          var text = ocrResult.text;
          var normalized = root.DITGrabParser.normalizeOcrText(text);
          return {
            fileName: file.name || "image-" + (index + 1),
            rawOcrText: text,
            normalizedOcrText: normalized,
            cropTexts: ocrResult.cropTexts,
            loadedLanguages: ocrResult.loadedLanguages,
            imageHash: image.imageHash,
            image: image,
            classification: classifyWithLayoutFallback(normalized, image)
          };
        });
      });
    });
  }

  function recognizeImageSet(Tesseract, image, index, total, callbacks) {
    var sources = image.ocrSources || [{ name: "full", dataUrl: image.processedDataUrl, psm: ["3"] }];
    var output = [];
    var cropTexts = [];
    var chain = Promise.resolve();
    sources.forEach(function (source, regionIndex) {
      (source.psm || ["3"]).forEach(function (psm) {
        chain = chain.then(function () {
          return Tesseract.recognize(source.dataUrl, "chi_sim+eng", {
            tessedit_pageseg_mode: psm,
            logger: function (message) {
              var sourceCount = sources.reduce(function (sum, item) { return sum + (item.psm || ["3"]).length; }, 0);
              var ordinal = cropTexts.length;
              var imageProgress = (ordinal + Math.max(0, Math.min(1, Number(message.progress || 0)))) / Math.max(1, sourceCount);
              var progress = (index + imageProgress) / total;
              emit(callbacks, "Reading " + source.name + " PSM " + psm, progress);
            }
          }).then(function (result) {
            var text = (result.data && result.data.text) || "";
            cropTexts.push({
              region: source.name,
              psm: psm,
              text: text,
              normalizedText: root.DITGrabParser.normalizeOcrText(text),
              confidence: result.data && typeof result.data.confidence === "number" ? result.data.confidence : 0
              ,
              boxes: (result.data && result.data.words || []).slice(0, 40).map(function (word) {
                return { text: word.text, bbox: word.bbox };
              })
            });
            output.push(text);
          }).catch(function (error) {
            if (/chi_sim|traineddata|language/i.test(error.message || "")) {
              throw new Error("Chinese OCR language data failed to load. Connect to the internet and retry.");
            }
            throw error;
          });
        });
      });
    });
    return chain.then(function () {
      return {
        text: mergeUniqueLines(output.join("\n")),
        cropTexts: cropTexts,
        loadedLanguages: "chi_sim+eng"
      };
    });
  }

  function mergeUniqueLines(text) {
    var seen = {};
    return String(text || "").split(/\r?\n/).map(function (line) {
      return line.trim();
    }).filter(function (line) {
      var key = root.DITGrabParser.normalizeOcrText(line).toLowerCase();
      if (!key || seen[key]) return false;
      seen[key] = true;
      return true;
    }).join("\n");
  }

  function classifyWithLayoutFallback(text, image) {
    var type = root.DITImageClassifier.classifyText(text);
    if (type !== "unknown") return type;
    var tallPhoneLayout = image && image.height > image.width * 1.35;
    var hasGrabHistoryText = /grabpay|punggol|compassvale|tuckshop|\u5df2\u53d6\u6d88|\u4e2a\u8ba2\u5355|\u56e2\u5355/i.test(text);
    return tallPhoneLayout && hasGrabHistoryText ? "grab-history-summary" : type;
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
