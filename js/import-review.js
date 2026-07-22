(function () {
  "use strict";

  var currentReview = null;
  var currentFiles = [];
  var saving = false;

  function $(id) {
    return document.getElementById(id);
  }

  function setProgress(text, value) {
    $("grab-import-progress-text").textContent = text;
    $("grab-import-progress-fill").style.width = Math.max(0, Math.min(100, Math.round((value || 0) * 100))) + "%";
  }

  function setError(message) {
    $("grab-import-error").hidden = !message;
    $("grab-import-error").textContent = message || "";
  }

  function setWarnings(warnings) {
    $("grab-review-warnings").hidden = !warnings || warnings.length === 0;
    $("grab-review-warnings").textContent = warnings && warnings.length ? warnings.join(" ") : "";
  }

  function renderThumbnails(files) {
    var list = $("grab-thumbnail-list");
    list.innerHTML = "";
    Array.prototype.slice.call(files).forEach(function (file) {
      var card = document.createElement("div");
      card.className = "thumbnail-card";
      var img = document.createElement("img");
      img.alt = file.name || "Selected Grab screenshot";
      img.src = URL.createObjectURL(file);
      img.onload = function () { URL.revokeObjectURL(img.src); };
      var label = document.createElement("span");
      label.textContent = file.name || "Screenshot";
      card.appendChild(img);
      card.appendChild(label);
      list.appendChild(card);
    });
  }

  function populateReview(review) {
    currentReview = review;
    $("grab-review-panel").hidden = false;
    $("grab-session-date").value = review.summary.date || "";
    $("grab-session-income").value = review.summary.totalIncome === "" ? "" : Number(review.summary.totalIncome || 0).toFixed(2);
    $("grab-session-orders").value = review.summary.totalOrders === "" ? "" : review.summary.totalOrders || review.orders.length;
    $("grab-session-start").value = review.summary.startTime || "";
    $("grab-session-end").value = review.summary.endTime || "";
    $("grab-session-duration").value = review.summary.durationHours || "";
    $("grab-debug-type").value = review.summary.detectedType || "unknown";
    $("grab-debug-confidence").value = String(review.summary.confidenceScore || 0) + "%";
    $("grab-debug-languages").value = (review.images || []).map(function (item) { return item.loadedLanguages || ""; }).filter(Boolean).join(", ") || "Not loaded";
    $("grab-debug-labels").value = (review.summary.matchedLabels || []).join(", ");
    $("grab-debug-candidates").value = JSON.stringify(review.summary.extractedCandidates || {}, null, 2);
    $("grab-debug-raw").value = (review.images || []).map(function (item) { return item.rawOcrText || ""; }).join("\n\n--- image ---\n\n");
    $("grab-debug-normalized").value = (review.images || []).map(function (item) {
      var crops = (item.cropTexts || []).map(function (crop) {
        var boxes = (crop.boxes || []).map(function (box) {
          return box.text + " " + JSON.stringify(box.bbox || {});
        }).join("\n");
        return "[" + crop.region + " PSM " + crop.psm + " confidence " + Math.round(crop.confidence || 0) + "]\n" + crop.normalizedText + (boxes ? "\n\nboxes:\n" + boxes : "");
      }).join("\n\n");
      return (item.normalizedOcrText || "") + (crops ? "\n\n--- crops ---\n\n" + crops : "");
    }).join("\n\n--- image ---\n\n");
    renderOrders(review.orders);
    setWarnings(review.warnings);
    updateMetrics();
  }

  function renderOrders(orders) {
    var body = $("grab-orders-body");
    body.innerHTML = "";
    orders.forEach(function (order, index) {
      var row = document.createElement("tr");
      row.dataset.index = String(index);
      row.innerHTML = [
        cell("time", order.time || "", "time"),
        cell("merchant", order.merchant || "", "text"),
        cell("dropoffAddress", order.dropoffAddress || "", "text"),
        cell("amount", Number(order.amount || 0).toFixed(2), "number"),
        cell("distanceKm", Number(order.distanceKm || 0).toFixed(2), "number"),
        cell("incentive", Number(order.incentive || 0).toFixed(2), "number"),
        '<td><select data-field="status"><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select></td>'
      ].join("");
      body.appendChild(row);
      row.querySelector('[data-field="status"]').value = order.status || "completed";
    });
  }

  function cell(field, value, type) {
    var step = type === "number" ? ' step="0.01" min="0" inputmode="decimal"' : "";
    return '<td><input data-field="' + field + '" type="' + type + '"' + step + ' value="' + escapeAttr(value) + '"></td>';
  }

  function escapeAttr(value) {
    return String(value).replace(/[&<>"']/g, function (char) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[char];
    });
  }

  function readReview() {
    var rows = Array.prototype.slice.call($("grab-orders-body").querySelectorAll("tr"));
    var orders = rows.map(function (row, index) {
      var original = currentReview.orders[index] || {};
      function field(name) {
        return row.querySelector('[data-field="' + name + '"]').value;
      }
      return Object.assign({}, original, {
        date: $("grab-session-date").value,
        time: field("time"),
        merchant: field("merchant").trim(),
        dropoffAddress: field("dropoffAddress").trim(),
        amount: Number(field("amount") || 0),
        distanceKm: Number(field("distanceKm") || 0),
        incentive: Number(field("incentive") || 0),
        status: field("status")
      });
    });
    var summary = {
      date: $("grab-session-date").value,
      totalIncome: Number($("grab-session-income").value || 0),
      totalOrders: Number($("grab-session-orders").value || 0),
      completedJobs: Number($("grab-session-orders").value || 0),
      startTime: $("grab-session-start").value,
      endTime: $("grab-session-end").value,
      durationHours: Number($("grab-session-duration").value || 0),
      platform: "grab"
    };
    return {
      date: summary.date,
      summary: summary,
      orders: orders,
      warnings: currentReview.warnings || [],
      metrics: DITSessionManager.calculateMetrics(summary, orders)
    };
  }

  function updateMetrics() {
    if (!currentReview) return;
    var review = readReview();
    $("grab-review-per-order").textContent = DITDashboard.money(review.metrics.averagePerOrder);
    $("grab-review-per-hour").textContent = DITDashboard.hourly(review.metrics.earningsPerHour);
    $("grab-review-per-km").textContent = DITDashboard.money(review.metrics.earningsPerKm) + "/km";
    $("grab-review-cancelled").textContent = String(review.metrics.cancelledOrders);
  }

  function validateReview(review) {
    if (!DITValidation.isValidDate(review.summary.date)) return "Date is required and must be valid.";
    if (!Number.isFinite(review.summary.totalIncome) || review.summary.totalIncome < 0) return "Total income cannot be negative.";
    if (!Number.isInteger(Number(review.summary.totalOrders)) || Number(review.summary.totalOrders) < 0) return "Total orders must be a non-negative integer.";
    if (review.summary.startTime && !DITValidation.isValidTime(review.summary.startTime)) return "Start time must be valid.";
    if (review.summary.endTime && !DITValidation.isValidTime(review.summary.endTime)) return "End time must be valid.";
    if (!Number.isFinite(Number(review.summary.durationHours)) || Number(review.summary.durationHours) < 0) return "Total duration must be non-negative.";
    var bad = review.orders.find(function (order) {
      return order.status !== "cancelled" && (!Number.isFinite(Number(order.amount)) || Number(order.amount) < 0);
    });
    if (bad) return "Order amounts must be non-negative.";
    return "";
  }

  function saveReview(event) {
    event.preventDefault();
    if (saving || !currentReview) return;
    var review = readReview();
    var error = validateReview(review);
    if (error) {
      window.DITApp.toast(error, "error");
      return;
    }
    saving = true;
    $("grab-confirm-save-button").disabled = true;
    var records = DITSessionManager.createSessionRecords(review);
    Promise.all(records.orders.map(function (order) {
      return DITStorage.findDuplicateOrder(order);
    })).then(function (duplicates) {
      if (duplicates.some(Boolean) && !confirm("Duplicate order detected. Save this workday anyway?")) return null;
      var sourceImages = currentReview.images.map(function (item) {
        return {
          id: "source-" + item.imageHash,
          sessionId: records.session.id,
          imageHash: item.imageHash,
          classification: item.classification,
          blob: item.image.originalBlob,
          createdAt: new Date().toISOString()
        };
      });
      return DITStorage.saveWorkdaySession(records.session, records.orders, sourceImages);
    }).then(function (result) {
      if (!result) return;
      window.DITApp.toast("Grab workday saved.");
      return window.DITApp.refresh().then(function () {
        if (window.DITApp.showWorkdayDetails) window.DITApp.showWorkdayDetails(result.session.id);
      });
    }).catch(function (saveError) {
      window.DITApp.toast(saveError.message, "error");
    }).finally(function () {
      saving = false;
      $("grab-confirm-save-button").disabled = false;
    });
  }

  function resetImport() {
    currentReview = null;
    currentFiles = [];
    $("grab-import-input").value = "";
    $("grab-thumbnail-list").innerHTML = "";
    $("grab-review-panel").hidden = true;
    setWarnings([]);
    setError("");
    setProgress("Select daily summary, order detail, or order history screenshots.", 0);
  }

  function processFiles(files) {
    currentFiles = Array.prototype.slice.call(files || []);
    renderThumbnails(currentFiles);
    setError("");
    $("grab-review-panel").hidden = true;
    DITGrabImport.importFiles(currentFiles, { progress: setProgress }).then(populateReview).catch(function (error) {
      setError(error.message);
    });
  }

  function bind() {
    $("grab-import-button").addEventListener("click", function () {
      window.DITApp.navigate("grab-import-view");
    });
    $("grab-import-cancel-button").addEventListener("click", function () {
      resetImport();
      window.DITApp.navigate("form-view");
    });
    $("grab-import-retry-button").addEventListener("click", resetImport);
    $("grab-import-input").addEventListener("change", function (event) {
      processFiles(event.target.files);
    });
    $("grab-review-form").addEventListener("input", updateMetrics);
    $("grab-review-form").addEventListener("submit", saveReview);
  }

  document.addEventListener("DOMContentLoaded", bind);
  window.DITImportReview = {
    readReview: readReview,
    populateReview: populateReview,
    updateMetrics: updateMetrics,
    resetImport: resetImport
  };
})();
