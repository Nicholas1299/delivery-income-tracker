(function (root) {
  "use strict";

  var EN_MONTHS = {
    jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
    may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9,
    sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11,
    dec: 12, december: 12
  };

  function pad(value) {
    return String(value).padStart(2, "0");
  }

  function isValidIsoDate(value) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
    if (!m) return false;
    var d = new Date(value + "T00:00:00");
    return d.getFullYear() === Number(m[1]) && d.getMonth() + 1 === Number(m[2]) && d.getDate() === Number(m[3]);
  }

  function parseGrabAmount(text) {
    var raw = String(text || "").replace(/,/g, " ");
    if (/(^|[^\d])-\s*(?:S\$)?\s*\d/.test(raw)) return null;
    var match = /(?:S\$\s*)?(\d+(?:\.\d{1,2})?)\b/.exec(raw);
    if (!match) return null;
    var amount = Number(match[1]);
    if (!Number.isFinite(amount) || amount < 0) return null;
    return Math.round(amount * 100) / 100;
  }

  function parseGrabDate(text) {
    var raw = String(text || "").replace(/\s+/g, " ");
    var m = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(raw);
    if (m && isValidIsoDate(m[0])) return m[0];
    m = /\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/.exec(raw);
    if (m) {
      var isoSlash = m[3] + "-" + pad(m[2]) + "-" + pad(m[1]);
      if (isValidIsoDate(isoSlash)) return isoSlash;
    }
    m = /\b(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})\b/.exec(raw);
    if (m && EN_MONTHS[m[2].toLowerCase()]) {
      var isoEn = m[3] + "-" + pad(EN_MONTHS[m[2].toLowerCase()]) + "-" + pad(m[1]);
      if (isValidIsoDate(isoEn)) return isoEn;
    }
    m = /\b(\d{1,2})\s+(\d{1,2})月\s+(\d{4})\b/.exec(raw);
    if (m) {
      var isoCn = m[3] + "-" + pad(m[2]) + "-" + pad(m[1]);
      if (isValidIsoDate(isoCn)) return isoCn;
    }
    m = /\b(\d{1,2})\s*(?:月|月份)\s*(\d{4})\b/.exec(raw);
    if (m) {
      var monthOnly = m[2] + "-" + pad(m[1]) + "-01";
      if (isValidIsoDate(monthOnly)) return monthOnly;
    }
    return "";
  }

  function parseGrabTime(text) {
    var raw = String(text || "").trim();
    var m = /(\d{1,2})[.:](\d{2})\s*(上午|下午|am|pm)?/i.exec(raw);
    if (!m) return "";
    var hour = Number(m[1]);
    var minute = Number(m[2]);
    var suffix = (m[3] || "").toLowerCase();
    if ((suffix === "pm" || suffix === "下午") && hour < 12) hour += 12;
    if ((suffix === "am" || suffix === "上午") && hour === 12) hour = 0;
    if (hour > 23 || minute > 59) return "";
    return pad(hour) + ":" + pad(minute);
  }

  function parseDistanceKm(text) {
    var m = /(\d+(?:\.\d+)?)\s*km\b/i.exec(String(text || ""));
    if (!m) return 0;
    return Math.round(Number(m[1]) * 100) / 100;
  }

  function lines(text) {
    return String(text || "").split(/\r?\n/).map(function (line) { return line.trim(); }).filter(Boolean);
  }

  function firstAmountAfter(allLines, labelPatterns) {
    for (var i = 0; i < allLines.length; i += 1) {
      var lower = allLines[i].toLowerCase();
      if (labelPatterns.some(function (p) { return p.test(lower) || p.test(allLines[i]); })) {
        var sameLine = parseGrabAmount(allLines[i]);
        if (sameLine !== null) return sameLine;
        for (var j = i + 1; j < Math.min(allLines.length, i + 3); j += 1) {
          var next = parseGrabAmount(allLines[j]);
          if (next !== null) return next;
        }
      }
    }
    return 0;
  }

  function parseCompletedJobs(text) {
    var raw = String(text || "");
    var m = /(\d+)[ \t]*(?:completed jobs|jobs completed|完成工作|次停留|orders?|trips?)/i.exec(raw);
    if (m) return Number(m[1]);
    m = /(?:completed jobs|jobs completed|完成工作|次停留|orders?|trips?)[ \t]*(\d+)/i.exec(raw);
    return m ? Number(m[1]) : 0;
  }

  function parseTimeRange(text) {
    var raw = String(text || "").replace(/\s+/g, " ");
    var m = /(\d{1,2}[.:]\d{2}\s*(?:上午|下午|am|pm)?)\s*(?:-|to|至|到)\s*(\d{1,2}[.:]\d{2}\s*(?:上午|下午|am|pm)?)/i.exec(raw);
    if (!m) return { startTime: "", endTime: "" };
    return { startTime: parseGrabTime(m[1]), endTime: parseGrabTime(m[2]) };
  }

  function parseDailySummary(text) {
    var allLines = lines(text);
    var amount = firstAmountAfter(allLines, [/net earnings/, /total earnings/, /您的净收入/, /净收入/]);
    var date = parseGrabDate(text);
    var timeRange = parseTimeRange(text);
    var completed = parseCompletedJobs(text);
    return {
      type: "daily-summary",
      date: date,
      platform: "grab",
      totalIncome: amount,
      totalOrders: completed,
      completedJobs: completed,
      startTime: timeRange.startTime,
      endTime: timeRange.endTime,
      rawOcrText: String(text || "")
    };
  }

  var api = {
    parseGrabAmount: parseGrabAmount,
    parseGrabDate: parseGrabDate,
    parseGrabTime: parseGrabTime,
    parseDistanceKm: parseDistanceKm,
    parseCompletedJobs: parseCompletedJobs,
    parseDailySummary: parseDailySummary,
    lines: lines,
    firstAmountAfter: firstAmountAfter
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DITGrabParser = api;
})(typeof window !== "undefined" ? window : globalThis);
