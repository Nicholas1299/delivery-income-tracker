(function (root) {
  "use strict";

  function id(prefix) {
    var now = new Date().toISOString();
    return prefix + "-" + now + "-" + Math.random().toString(36).slice(2);
  }

  function orderFingerprint(order) {
    if (root.DITStorage && root.DITStorage.orderFingerprint) return root.DITStorage.orderFingerprint(order);
    return [order.date, order.time, String(order.merchant || "").toLowerCase(), Number(order.amount || 0).toFixed(2), order.orderId || "", order.imageHash || ""].join("|");
  }

  function mergeImports(items) {
    var summaries = [];
    var orders = [];
    var unknown = [];
    var warnings = [];
    items.forEach(function (item) {
      var type = item.classification;
      if (type === "daily-summary" || type === "grab-history-summary") summaries.push(parseGrabHistorySummaryItem(item));
      else if (type === "order-detail") orders.push(Object.assign(root.DITOrderParser.parseOrderDetail(item.rawOcrText), { imageHash: item.imageHash || "" }));
      else if (type === "order-history") {
        root.DITOrderParser.parseOrderHistory(item.rawOcrText).orders.forEach(function (order) {
          orders.push(Object.assign(order, { imageHash: item.imageHash || "" }));
        });
      } else {
        unknown.push(item);
      }
    });
    var summary = summaries[0] || null;
    summaries.forEach(function (item) {
      (item.warnings || []).forEach(function (warning) { warnings.push(warning); });
    });
    if (!summary) warnings.push("Daily summary screenshot missing.");
    var date = summary && summary.date ? summary.date : firstDetectedDate(orders);
    if (!date) {
      date = "";
      warnings.push("Missing date. Please review the OCR text or enter the date manually.");
    }
    orders.forEach(function (order) {
      if (!order.date) order.date = date;
      if (!order.amount && order.status !== "cancelled") warnings.push("Missing amount for an order.");
      if (!order.merchant) warnings.push("Low-confidence merchant.");
      if (order.status === "cancelled") warnings.push("Cancelled order found.");
    });
    var unique = [];
    var seen = {};
    orders.forEach(function (order) {
      var key = orderFingerprint(order);
      if (seen[key]) {
        warnings.push("Duplicate order detected.");
        return;
      }
      seen[key] = true;
      unique.push(order);
    });
    var orderTotal = round(unique.filter(function (order) { return order.status !== "cancelled"; }).reduce(function (sum, order) {
      return sum + Number(order.amount || 0);
    }, 0));
    var summaryIncome = summary && summary.totalIncome ? Number(summary.totalIncome) : orderTotal;
    if (summary && !summary.totalIncome) warnings.push("Income amount was not detected. Please review the OCR text or enter it manually.");
    if (summary && Math.abs(orderTotal - summaryIncome) > 0.05) warnings.push("Sum of detected order amounts does not match daily total.");
    var distance = round(unique.reduce(function (sum, order) { return sum + Number(order.distanceKm || 0); }, 0));
    var durationHours = summary && summary.startTime && summary.endTime && root.DITCalculations ? root.DITCalculations.calculateDurationHours(summary.startTime, summary.endTime) : 0;
    return {
      date: date,
      summary: {
        date: date,
        platform: "grab",
        totalIncome: summary && summary.totalIncome ? round(summaryIncome) : "",
        totalOrders: summary && summary.totalOrders ? Number(summary.totalOrders) : "",
        completedJobs: summary && summary.completedJobs ? Number(summary.completedJobs) : "",
        startTime: summary ? summary.startTime || "" : "",
        endTime: summary ? summary.endTime || "" : "",
        durationHours: durationHours,
        rawOcrText: summary ? summary.rawOcrText || "" : "",
        normalizedOcrText: summary ? summary.normalizedOcrText || "" : "",
        matchedLabels: summary ? summary.matchedLabels || [] : [],
        confidenceScore: summary ? summary.confidenceScore || 0 : 0,
        detectedType: summary ? "grab-history-summary" : "unknown",
        extractedCandidates: summary ? {
          amounts: summary.extractedCandidates ? summary.extractedCandidates.amounts : root.DITGrabParser.extractAmountCandidates(summary.normalizedOcrText || summary.rawOcrText),
          orderRows: summary.extractedCandidates ? summary.extractedCandidates.orderRows : root.DITGrabParser.parseHistoryOrderRows(summary.normalizedOcrText || summary.rawOcrText),
          selectedIncome: summary.totalIncome || "",
          selectedDate: summary.date || "",
          selectedOrders: summary.totalOrders || ""
        } : { amounts: [], orderRows: [], selectedIncome: "", selectedDate: "", selectedOrders: "" }
      },
      orders: unique,
      unknown: unknown,
      warnings: uniqueWarnings(warnings),
      metrics: calculateMetrics({ totalIncome: summaryIncome, durationHours: durationHours }, unique, distance)
    };
  }

  function firstDetectedDate(orders) {
    var found = orders.find(function (order) { return order.date; });
    return found ? found.date : "";
  }

  function parseGrabHistorySummaryItem(item) {
    var crops = item.cropTexts || [];
    function regionText(names) {
      return crops.filter(function (crop) {
        return names.indexOf(crop.region) >= 0;
      }).map(function (crop) {
        return crop.normalizedText || crop.text || "";
      }).join("\n");
    }
    var dateText = regionText(["header-date", "selected-date-strip", "original-colour", "full"]);
    var incomeText = regionText(["income-rectangle", "daily-summary", "high-contrast", "upscaled-text"]);
    var jobsText = regionText(["completed-jobs-rectangle", "daily-summary", "upscaled-text", "orders-list"]);
    var ordersText = regionText(["orders-list"]);
    var combined = [dateText, incomeText, jobsText, item.normalizedOcrText || item.rawOcrText || ""].join("\n");
    var summary = root.DITGrabParser.parseDailySummary(combined);
    var income = root.DITGrabParser.parseSummaryIncome(incomeText) || summary.totalIncome;
    var date = root.DITGrabParser.parseGrabDate(dateText) || summary.date;
    var jobs = root.DITGrabParser.parseCompletedJobs(jobsText) || summary.totalOrders;
    summary.date = date;
    summary.totalIncome = income || 0;
    summary.totalOrders = jobs || 0;
    summary.completedJobs = jobs || 0;
    summary.normalizedOcrText = combined;
    summary.matchedLabels = root.DITGrabParser.matchedSummaryLabels ? root.DITGrabParser.matchedSummaryLabels(combined, summary) : summary.matchedLabels;
    summary.confidenceScore = Math.round((summary.matchedLabels || []).length / 3 * 100);
    summary.extractedCandidates = {
      amounts: root.DITGrabParser.extractAmountCandidates(incomeText || combined),
      orderRows: root.DITGrabParser.parseHistoryOrderRows(ordersText || combined),
      selectedIncome: summary.totalIncome || "",
      selectedDate: summary.date || "",
      selectedOrders: summary.totalOrders || ""
    };
    return summary;
  }

  function round(value) {
    return Math.round(Number(value || 0) * 100) / 100;
  }

  function uniqueWarnings(warnings) {
    var seen = {};
    return warnings.filter(function (warning) {
      if (seen[warning]) return false;
      seen[warning] = true;
      return true;
    });
  }

  function calculateMetrics(summary, orders, totalDistance) {
    var completed = orders.filter(function (order) { return order.status !== "cancelled"; });
    var totalIncome = round(summary.totalIncome || completed.reduce(function (sum, order) { return sum + Number(order.amount || 0); }, 0));
    var hours = Number(summary.durationHours || 0);
    var distance = round(totalDistance || completed.reduce(function (sum, order) { return sum + Number(order.distanceKm || 0); }, 0));
    return {
      totalIncome: totalIncome,
      totalOrders: completed.length,
      averagePerOrder: completed.length ? round(totalIncome / completed.length) : 0,
      earningsPerHour: hours ? round(totalIncome / hours) : 0,
      earningsPerKm: distance ? round(totalIncome / distance) : 0,
      totalDistanceKm: distance,
      topMerchant: topBy(completed, "merchant"),
      topArea: topArea(completed),
      highestValueOrder: completed.reduce(function (best, order) {
        return Number(order.amount || 0) > Number(best.amount || 0) ? order : best;
      }, { amount: 0 }),
      cancelledOrders: orders.filter(function (order) { return order.status === "cancelled"; }).length,
      peakEarningTime: peakTime(completed)
    };
  }

  function topBy(orders, field) {
    var counts = {};
    orders.forEach(function (order) {
      var key = String(order[field] || "").trim();
      if (key) counts[key] = (counts[key] || 0) + 1;
    });
    return Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; })[0] || "";
  }

  function topArea(orders) {
    var counts = {};
    orders.forEach(function (order) {
      var text = String(order.dropoffAddress || "");
      var area = /(?:,\s*)?([A-Za-z ]+)(?:\s+\d{5,6})?$/.exec(text);
      var key = area ? area[1].trim() : "";
      if (key) counts[key] = (counts[key] || 0) + 1;
    });
    return Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; })[0] || "";
  }

  function peakTime(orders) {
    var buckets = {};
    orders.forEach(function (order) {
      var hour = String(order.time || "").slice(0, 2);
      if (/^\d{2}$/.test(hour)) buckets[hour + ":00"] = (buckets[hour + ":00"] || 0) + Number(order.amount || 0);
    });
    return Object.keys(buckets).sort(function (a, b) { return buckets[b] - buckets[a]; })[0] || "";
  }

  function createSessionRecords(review) {
    var now = new Date().toISOString();
    var sessionId = id("session");
    var session = Object.assign({}, review.summary, review.metrics, {
      id: sessionId,
      platform: "grab",
      source: "grab-screenshots",
      createdAt: now,
      updatedAt: now
    });
    var orders = review.orders.map(function (order) {
      return Object.assign({}, order, {
        id: id("order"),
        sessionId: sessionId,
        platform: "grab",
        fingerprint: orderFingerprint(order),
        createdAt: now,
        updatedAt: now
      });
    });
    return { session: session, orders: orders };
  }

  var api = {
    mergeImports: mergeImports,
    calculateMetrics: calculateMetrics,
    createSessionRecords: createSessionRecords,
    orderFingerprint: orderFingerprint
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DITSessionManager = api;
})(typeof window !== "undefined" ? window : globalThis);
