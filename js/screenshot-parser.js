(function (root) {
  "use strict";

  var MONTHS = {
    jan: "01", january: "01", feb: "02", february: "02", mar: "03", march: "03",
    apr: "04", april: "04", may: "05", jun: "06", june: "06", jul: "07", july: "07",
    aug: "08", august: "08", sep: "09", sept: "09", september: "09", oct: "10", october: "10",
    nov: "11", november: "11", dec: "12", december: "12"
  };

  function today() {
    if (root.DITCalculations && root.DITCalculations.todayLocalDate) return root.DITCalculations.todayLocalDate();
    return new Date().toISOString().slice(0, 10);
  }

  function pad(value) {
    return String(value).padStart(2, "0");
  }

  function isValidDateIso(value) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
    if (!match) return false;
    var date = new Date(value + "T00:00:00");
    return date.getFullYear() === Number(match[1]) && date.getMonth() + 1 === Number(match[2]) && date.getDate() === Number(match[3]);
  }

  function detectPlatform(text) {
    var lower = String(text || "").toLowerCase();
    if (/\bgrab\b|total earnings|net earnings|trips|incentive/.test(lower)) return { value: "grab", confidence: "high" };
    if (/food\s*panda|foodpanda|quest|deliveries|working hours/.test(lower)) return { value: "foodpanda", confidence: "high" };
    return { value: "", confidence: "not detected" };
  }

  function parseMoneyValue(value) {
    var raw = String(value || "").replace(/,/g, "").trim();
    if (/(^|[^\d])-\s*(?:SGD\s*|S\$\s*|\$\s*)?\d/i.test(raw) || /(?:SGD\s*|S\$\s*|\$\s*)-\s*\d/i.test(raw)) return null;
    var match = /(?:SGD\s*|S\$\s*|\$\s*)?(\d+(?:\.\d{1,2})?)/i.exec(raw);
    if (!match) return null;
    var amount = Number(match[1]);
    if (!Number.isFinite(amount) || amount < 0) return null;
    return {
      value: Math.round(amount * 100) / 100,
      ambiguous: !/\.\d{1,2}/.test(match[1])
    };
  }

  function moneyFromLines(lines, labels, excluded) {
    for (var i = 0; i < lines.length; i += 1) {
      var line = lines[i];
      var lower = line.toLowerCase();
      if (excluded.some(function (pattern) { return pattern.test(lower); })) continue;
      if (!labels.some(function (pattern) { return pattern.test(lower); })) continue;
      var parsed = parseMoneyValue(line);
      if (parsed) return Object.assign(parsed, { line: line });
    }
    return null;
  }

  function parseDate(text) {
    var cleaned = String(text || "").replace(/\s+/g, " ");
    var m = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(cleaned);
    if (m && isValidDateIso(m[0])) return { value: m[0], confidence: "high" };
    m = /\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/.exec(cleaned);
    if (m) {
      var iso = m[3] + "-" + pad(m[2]) + "-" + pad(m[1]);
      if (isValidDateIso(iso)) return { value: iso, confidence: "high" };
    }
    m = /\b(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})\b/.exec(cleaned);
    if (m && MONTHS[m[2].toLowerCase()]) {
      var isoA = m[3] + "-" + MONTHS[m[2].toLowerCase()] + "-" + pad(m[1]);
      if (isValidDateIso(isoA)) return { value: isoA, confidence: "high" };
    }
    m = /\b([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})\b/.exec(cleaned);
    if (m && MONTHS[m[1].toLowerCase()]) {
      var isoB = m[3] + "-" + MONTHS[m[1].toLowerCase()] + "-" + pad(m[2]);
      if (isValidDateIso(isoB)) return { value: isoB, confidence: "high" };
    }
    return { value: today(), confidence: "low", warning: "Date was not detected. Today's date was filled for review." };
  }

  function normalizeTime(value, suffix) {
    var parts = /^(\d{1,2})(?::(\d{2}))?$/.exec(value);
    if (!parts) return "";
    var hour = Number(parts[1]);
    var minute = Number(parts[2] || 0);
    if (suffix) {
      var s = suffix.toLowerCase();
      if (s === "pm" && hour < 12) hour += 12;
      if (s === "am" && hour === 12) hour = 0;
    }
    if (hour > 23 || minute > 59) return "";
    return pad(hour) + ":" + pad(minute);
  }

  function parseTimes(text) {
    var cleaned = String(text || "").replace(/\s+/g, " ");
    var m = /\b(\d{1,2}(?::\d{2})?)\s*(am|pm)?\s*(?:-|to|until)\s*(\d{1,2}(?::\d{2})?)\s*(am|pm)?\b/i.exec(cleaned);
    if (m) {
      var start = normalizeTime(m[1], m[2] || m[4]);
      var end = normalizeTime(m[3], m[4] || m[2]);
      if (start && end) return { startTime: start, endTime: end, confidence: "medium" };
    }
    return { startTime: "", endTime: "", confidence: "not detected" };
  }

  function parseDuration(text) {
    var cleaned = String(text || "").toLowerCase();
    var m = /(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b(?:\s*(\d+)\s*(?:minutes?|mins?|m)\b)?/.exec(cleaned);
    if (m) return { value: Math.round((Number(m[1]) + Number(m[2] || 0) / 60) * 100) / 100, confidence: "high" };
    m = /(\d+)\s*h\s*(\d+)\s*m/.exec(cleaned);
    if (m) return { value: Math.round((Number(m[1]) + Number(m[2]) / 60) * 100) / 100, confidence: "high" };
    return { value: 0, confidence: "not detected" };
  }

  function parseOrders(text) {
    var m = /\b(\d+)\s*(?:orders?|trips?|deliveries)\b/i.exec(String(text || ""));
    if (m) return { value: Number(m[1]), confidence: "high" };
    return { value: 0, confidence: "not detected" };
  }

  function parseArea(lines) {
    for (var i = 0; i < lines.length; i += 1) {
      var m = /\b(?:area|zone|location)\s*[:\-]?\s*([A-Za-z][A-Za-z\s'-]{1,60})/i.exec(lines[i]);
      if (m) return { value: m[1].trim(), confidence: "medium" };
    }
    return { value: "", confidence: "not detected" };
  }

  function parseScreenshotText(text) {
    var raw = String(text || "").trim();
    var warnings = [];
    if (!raw) {
      warnings.push("No text was detected. Please enter the fields manually.");
    }
    var lines = raw.split(/\r?\n/).map(function (line) { return line.trim(); }).filter(Boolean);
    var excluded = [/orders?/, /trips?/, /deliveries/, /%/, /\d{1,2}:\d{2}/, /hours?/, /hrs?\b/, /minutes?/, /\bdate\b/];
    var platform = detectPlatform(raw);
    var date = parseDate(raw);
    if (date.warning) warnings.push(date.warning);
    var time = parseTimes(raw);
    var duration = parseDuration(raw);
    var incomeLabels = [/total earnings?/, /net earnings?/, /^earnings\b/, /\btotal\b/];
    var gross = moneyFromLines(lines, incomeLabels, excluded) || { value: 0, ambiguous: false };
    var bonus = moneyFromLines(lines, [/bonus/, /incentive/, /quest/], excluded) || { value: 0, ambiguous: false };
    var tips = moneyFromLines(lines, [/tips?/], excluded) || { value: 0, ambiguous: false };
    var expenses = moneyFromLines(lines, [/expenses?/, /costs?/, /fees?/], excluded) || { value: 0, ambiguous: false };
    [gross, bonus, tips, expenses].forEach(function (amount) {
      if (amount.ambiguous) warnings.push("Amount lacks decimal places; please confirm: " + amount.line);
    });
    var orders = parseOrders(raw);
    var area = parseArea(lines);
    return {
      rawOcrText: raw,
      warnings: warnings,
      fields: {
        platform: platform.value,
        date: date.value,
        startTime: time.startTime,
        endTime: time.endTime,
        durationHours: duration.value,
        grossIncome: gross.value,
        bonus: bonus.value,
        tips: tips.value,
        expenses: expenses.value,
        orders: orders.value,
        area: area.value
      },
      confidences: {
        platform: platform.confidence,
        date: date.confidence,
        startTime: time.startTime ? time.confidence : "not detected",
        endTime: time.endTime ? time.confidence : "not detected",
        durationHours: duration.confidence,
        grossIncome: gross.line ? (gross.ambiguous ? "medium" : "high") : "not detected",
        bonus: bonus.line ? (bonus.ambiguous ? "medium" : "high") : "not detected",
        tips: tips.line ? (tips.ambiguous ? "medium" : "high") : "not detected",
        expenses: expenses.line ? (expenses.ambiguous ? "medium" : "high") : "not detected",
        orders: orders.confidence,
        area: area.confidence
      }
    };
  }

  var api = {
    detectPlatform: detectPlatform,
    parseMoneyValue: parseMoneyValue,
    parseDate: parseDate,
    parseTimes: parseTimes,
    parseDuration: parseDuration,
    parseOrders: parseOrders,
    parseScreenshotText: parseScreenshotText
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DITScreenshotParser = api;
})(typeof window !== "undefined" ? window : globalThis);
