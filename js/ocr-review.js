(function () {
  "use strict";

  var current = null;
  var duplicateRecord = null;
  var pendingSaveAnyway = false;
  var saving = false;

  function $(id) {
    return document.getElementById(id);
  }

  function setProgress(text, value) {
    $("ocr-progress-text").textContent = text;
    $("ocr-progress-fill").style.width = Math.max(0, Math.min(100, Math.round((value || 0) * 100))) + "%";
  }

  function setError(message) {
    $("ocr-error").hidden = !message;
    $("ocr-error").textContent = message || "";
  }

  function setWarnings(warnings) {
    var box = $("ocr-warnings");
    box.hidden = !warnings || warnings.length === 0;
    box.textContent = warnings && warnings.length ? warnings.join(" ") : "";
  }

  function confidenceText(value) {
    if (!value || value === "not detected") return "Not detected";
    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  function populateReview(result) {
    current = result;
    duplicateRecord = null;
    pendingSaveAnyway = false;
    $("ocr-review-panel").hidden = false;
    $("ocr-image-preview").src = result.image.originalDataUrl;
    $("ocr-raw-text").value = result.rawOcrText || "";
    setWarnings(result.warnings || []);
    Object.keys(result.fields).forEach(function (key) {
      var node = $("ocr-" + key);
      if (node) node.value = result.fields[key];
      var hint = $("ocr-" + key + "-confidence");
      if (hint) hint.textContent = confidenceText(result.confidences[key]);
    });
    updatePreview();
  }

  function readReview() {
    var hasDuration = Number($("ocr-durationHours").value || 0) > 0;
    var hasTimes = Boolean($("ocr-startTime").value && $("ocr-endTime").value);
    return {
      date: $("ocr-date").value,
      platform: $("ocr-platform").value,
      startTime: $("ocr-startTime").value,
      endTime: $("ocr-endTime").value,
      durationHours: Number($("ocr-durationHours").value || 0),
      trustedDuration: hasDuration && !hasTimes,
      source: "ocr",
      grossIncome: Number($("ocr-grossIncome").value || 0),
      bonus: Number($("ocr-bonus").value || 0),
      tips: Number($("ocr-tips").value || 0),
      expenses: Number($("ocr-expenses").value || 0),
      orders: Number($("ocr-orders").value || 0),
      area: $("ocr-area").value.trim(),
      notes: "Imported from earnings screenshot review.",
      rawOcrText: $("ocr-raw-text").value.trim(),
      imageHash: current && current.image ? current.image.imageHash : ""
    };
  }

  function buildRecord(values, screenshotId) {
    var now = new Date().toISOString();
    var calculated = DITCalculations.calculateRecord(values);
    return Object.assign({}, values, calculated, {
      id: crypto.randomUUID ? crypto.randomUUID() : "rec-" + now + "-" + Math.random().toString(36).slice(2),
      orders: Number(values.orders),
      screenshotId: screenshotId || "",
      createdAt: now,
      updatedAt: now
    });
  }

  function updatePreview() {
    try {
      var values = readReview();
      var calc = DITCalculations.calculateRecord(values);
      $("ocr-preview-total").textContent = DITDashboard.money(calc.totalIncome);
      $("ocr-preview-net").textContent = DITDashboard.money(calc.netIncome);
      $("ocr-preview-hourly").textContent = DITDashboard.hourly(calc.hourlyRate);
      var confidenceValues = current ? Object.keys(current.confidences).map(function (key) { return current.confidences[key]; }) : [];
      $("ocr-confidence-summary").textContent = confidenceValues.indexOf("low") >= 0 || confidenceValues.indexOf("not detected") >= 0 ? "Needs review" : "Medium";
    } catch (error) {
      $("ocr-preview-total").textContent = "SGD 0.00";
      $("ocr-preview-net").textContent = "SGD 0.00";
      $("ocr-preview-hourly").textContent = "SGD 0.00/h";
      $("ocr-confidence-summary").textContent = "Needs review";
    }
  }

  function handleFile(file) {
    if (!file) return;
    setError("");
    $("ocr-review-panel").hidden = true;
    setProgress("Processing image", 0.05);
    DITOcr.runOcr(file, { progress: setProgress }).then(populateReview).catch(function (error) {
      setError(error.message);
    });
  }

  function storeScreenshotIfEnabled(settings) {
    if (!settings.saveScreenshots || !current || !current.image) return Promise.resolve("");
    return DITStorage.addScreenshot(current.image.originalBlob, {
      id: "shot-" + current.image.imageHash,
      type: current.image.originalBlob.type
    }).then(function (item) { return item.id; });
  }

  function saveReviewedRecord(saveAnyway) {
    if (saving || !current) return;
    var values = readReview();
    var validation = DITValidation.validateInput(values);
    if (!validation.valid) {
      if (window.DITApp) window.DITApp.toast(validation.errors[0], "error");
      return;
    }
    var candidate = buildRecord(values, "");
    saving = true;
    $("ocr-confirm-save-button").disabled = true;
    DITStorage.findLikelyDuplicate(candidate).then(function (match) {
      if (match && !saveAnyway) {
        duplicateRecord = match;
        $("ocr-duplicate-warning").hidden = false;
        saving = false;
        $("ocr-confirm-save-button").disabled = false;
        return null;
      }
      return storeScreenshotIfEnabled(DITStorage.getSettings()).then(function (screenshotId) {
        return DITStorage.addRecord(buildRecord(values, screenshotId));
      }).then(function () {
        if (window.DITApp) {
          window.DITApp.toast("Screenshot record saved.");
          window.DITApp.refresh().then(function () { window.DITApp.navigate("records-view"); });
        }
        resetOcr();
      });
    }).catch(function (error) {
      if (window.DITApp) window.DITApp.toast(error.message, "error");
    }).finally(function () {
      saving = false;
      $("ocr-confirm-save-button").disabled = false;
    });
  }

  function resetOcr() {
    current = null;
    duplicateRecord = null;
    pendingSaveAnyway = false;
    $("ocr-image-input").value = "";
    $("ocr-camera-input").value = "";
    $("ocr-review-panel").hidden = true;
    $("ocr-duplicate-warning").hidden = true;
    setWarnings([]);
    setError("");
    setProgress("Select a Grab or Foodpanda earnings screenshot.", 0);
  }

  function bind() {
    $("scan-screenshot-button").addEventListener("click", function () {
      if (window.DITApp) window.DITApp.navigate("ocr-view");
    });
    $("ocr-cancel-button").addEventListener("click", function () {
      resetOcr();
      if (window.DITApp) window.DITApp.navigate("form-view");
    });
    $("ocr-retry-button").addEventListener("click", resetOcr);
    ["ocr-image-input", "ocr-camera-input"].forEach(function (id) {
      $(id).addEventListener("change", function (event) {
        handleFile(event.target.files[0]);
      });
    });
    $("ocr-review-form").addEventListener("input", updatePreview);
    $("ocr-review-form").addEventListener("submit", function (event) {
      event.preventDefault();
      pendingSaveAnyway = false;
      saveReviewedRecord(false);
    });
    $("ocr-save-anyway-button").addEventListener("click", function () {
      pendingSaveAnyway = true;
      $("ocr-duplicate-warning").hidden = true;
      saveReviewedRecord(true);
    });
    $("ocr-review-existing-button").addEventListener("click", function () {
      if (!duplicateRecord) return;
      alert([
        duplicateRecord.date + " " + DITRecords.platformName(duplicateRecord.platform),
        "Total: " + DITDashboard.money(duplicateRecord.totalIncome),
        "Orders: " + duplicateRecord.orders,
        "Hours: " + DITDashboard.hours(duplicateRecord.durationHours)
      ].join("\n"));
    });
  }

  document.addEventListener("DOMContentLoaded", bind);
  window.DITOcrReview = {
    readReview: readReview,
    updatePreview: updatePreview,
    resetOcr: resetOcr,
    saveReviewedRecord: saveReviewedRecord
  };
})();
