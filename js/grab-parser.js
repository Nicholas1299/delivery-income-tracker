(function (root) {
  "use strict";

  var EN_MONTHS = {
    jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
    may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9,
    sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11,
    dec: 12, december: 12
  };
  var CN_MONTHS = {
    "\u4e00\u6708": 1, "\u4e8c\u6708": 2, "\u4e09\u6708": 3, "\u56db\u6708": 4,
    "\u4e94\u6708": 5, "\u516d\u6708": 6, "\u4e03\u6708": 7, "\u516b\u6708": 8,
    "\u4e5d\u6708": 9, "\u5341\u6708": 10, "\u5341\u4e00\u6708": 11, "\u5341\u4e8c\u6708": 12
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

  function normalizeNumericErrors(value) {
    return String(value).replace(/[OlI](?=[\d.,])/g, function (char) {
      return char === "I" || char === "l" ? "1" : "0";
    }).replace(/(?<=[\d.,])[OlI]/g, function (char) {
      return char === "I" || char === "l" ? "1" : "0";
    });
  }

  function normalizeOcrText(text) {
    var raw = String(text || "").normalize("NFKC");
    raw = raw.replace(/S\s*5(?=\s*\d)/gi, "S$");
    raw = raw.replace(/S\s*S(?=\s*\d)/gi, "S$");
    raw = raw.replace(/S[\uff04$]\s*/g, "S$ ");
    raw = raw.replace(/(\d)[,\uFF0C](\d{2})(?!\d)/g, "$1.$2");
    raw = raw.replace(/\uFF0C/g, ",").replace(/\u3002/g, ".");
    raw = raw.replace(/[ \t]+/g, " ");
    for (var i = 0; i < 3; i += 1) {
      raw = raw.replace(/([\u4e00-\u9fff])\s+([\u4e00-\u9fff])/g, "$1$2");
    }
    return raw.split(/\r?\n/).map(normalizeNumericErrors).join("\n").trim();
  }

  function parseGrabAmount(text) {
    var raw = normalizeOcrText(text);
    if (/(^|[^\d])-\s*(?:S\$)?\s*\d/.test(raw)) return null;
    var match = /(?:S\$\s*)?(\d+(?:\.\d{1,2})?)\b/.exec(raw);
    if (!match) return null;
    var amount = Number(match[1]);
    if (!Number.isFinite(amount) || amount < 0) return null;
    return Math.round(amount * 100) / 100;
  }

  function parseGrabDate(text) {
    var raw = normalizeOcrText(text).replace(/\s+/g, " ");
    var m = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(raw);
    if (m && isValidIsoDate(m[0])) return m[0];
    m = /\b(\d{4})\s*\u5e74\s*(\d{1,2})\s*\u6708\s*(\d{1,2})\s*\u65e5?\b/.exec(raw);
    if (m) {
      var yearCn = m[1] + "-" + pad(m[2]) + "-" + pad(m[3]);
      if (isValidIsoDate(yearCn)) return yearCn;
    }
    m = /\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/.exec(raw);
    if (m) {
      var slash = m[3] + "-" + pad(m[2]) + "-" + pad(m[1]);
      if (isValidIsoDate(slash)) return slash;
    }
    m = /\b(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})\b/.exec(raw);
    if (m && EN_MONTHS[m[2].toLowerCase()]) {
      var en = m[3] + "-" + pad(EN_MONTHS[m[2].toLowerCase()]) + "-" + pad(m[1]);
      if (isValidIsoDate(en)) return en;
    }
    m = /\b(\d{1,2})\s+(\d{1,2})\s*\u6708\s+(\d{4})\b/.exec(raw);
    if (m) {
      var cn = m[3] + "-" + pad(m[2]) + "-" + pad(m[1]);
      if (isValidIsoDate(cn)) return cn;
    }
    m = /(\u5341\u4e00\u6708|\u5341\u4e8c\u6708|\u4e00\u6708|\u4e8c\u6708|\u4e09\u6708|\u56db\u6708|\u4e94\u6708|\u516d\u6708|\u4e03\u6708|\u516b\u6708|\u4e5d\u6708|\u5341\u6708)\s*(\d{1,2})(?:\s*\u65e5)?(?:\s+(\d{4}))?/.exec(raw);
    if (m) {
      var named = (m[3] || inferYear(raw)) + "-" + pad(CN_MONTHS[m[1]]) + "-" + pad(m[2]);
      if (isValidIsoDate(named)) return named;
    }
    m = /(\d{1,2})\s*\u65e5/.exec(raw);
    if (m) {
      var inferred = inferMonthYear(raw);
      if (inferred) {
        var dayOnly = inferred.year + "-" + pad(inferred.month) + "-" + pad(m[1]);
        if (isValidIsoDate(dayOnly)) return dayOnly;
      }
    }
    return "";
  }

  function parseGrabTime(text) {
    var raw = normalizeOcrText(text).trim();
    var m = /(\d{1,2})[.:](\d{2})\s*(\u4e0a\u5348|\u4e0b\u5348|am|pm)?/i.exec(raw);
    if (!m) return "";
    var hour = Number(m[1]);
    var minute = Number(m[2]);
    var suffix = (m[3] || "").toLowerCase();
    if ((suffix === "pm" || suffix === "\u4e0b\u5348") && hour < 12) hour += 12;
    if ((suffix === "am" || suffix === "\u4e0a\u5348") && hour === 12) hour = 0;
    if (hour > 23 || minute > 59) return "";
    return pad(hour) + ":" + pad(minute);
  }

  function parseDistanceKm(text) {
    var m = /(\d+(?:\.\d+)?)\s*km\b/i.exec(normalizeOcrText(text));
    if (!m) return 0;
    return Math.round(Number(m[1]) * 100) / 100;
  }

  function lines(text) {
    return normalizeOcrText(text).split(/\r?\n/).map(function (line) { return line.trim(); }).filter(Boolean);
  }

  function firstAmountAfter(allLines, labelPatterns) {
    for (var i = 0; i < allLines.length; i += 1) {
      var lower = allLines[i].toLowerCase();
      if (labelPatterns.some(function (p) { return p.test(lower) || p.test(allLines[i]); })) {
        var sameLine = parseGrabAmount(allLines[i]);
        if (sameLine !== null) return sameLine;
        for (var j = i + 1; j < Math.min(allLines.length, i + 4); j += 1) {
          var next = parseGrabAmount(allLines[j]);
          if (next !== null) return next;
        }
      }
    }
    return 0;
  }

  function parseCompletedJobs(text) {
    var raw = normalizeOcrText(text);
    var m = /(?:THY\s*)?(?:\u5b8c\u6210|completed|jobs completed)?[ \t]*(\d+)[ \t]*(?:\u4efd\u5de5\u4f5c|\u5de5\u4f5c|\u4e2a\u8ba2\u5355|\u5355|jobs?|orders?|trips?)/i.exec(raw);
    if (m) return Number(m[1]);
    m = /(?:\u5b8c\u6210\u5de5\u4f5c|completed jobs|jobs completed)[ \t]*(\d+)/i.exec(raw);
    if (m) return Number(m[1]);
    m = /(\d+)[ \t]*(?:\u4efd\u5de5\u4f5c|\u5de5\u4f5c|\u4e2a\u8ba2\u5355|\u5355|completed jobs|jobs completed|orders?|trips?)/i.exec(raw);
    return m ? Number(m[1]) : 0;
  }

  function parseTimeRange(text) {
    var raw = normalizeOcrText(text).replace(/\s+/g, " ");
    var m = /(\d{1,2}[.:]\d{2}\s*(?:\u4e0a\u5348|\u4e0b\u5348|am|pm)?)\s*(?:-|to|\u81f3|\u5230)\s*(\d{1,2}[.:]\d{2}\s*(?:\u4e0a\u5348|\u4e0b\u5348|am|pm)?)/i.exec(raw);
    if (!m) return { startTime: "", endTime: "" };
    return { startTime: parseGrabTime(m[1]), endTime: parseGrabTime(m[2]) };
  }

  function parseDailySummary(text) {
    var normalized = normalizeOcrText(text);
    var allLines = lines(normalized);
    var amount = parseSummaryIncome(normalized);
    var date = parseGrabDate(normalized);
    var timeRange = parseTimeRange(normalized);
    var completed = parseCompletedJobs(normalized);
    var matchedLabels = matchedSummaryLabels(normalized, { totalIncome: amount, date: date, totalOrders: completed });
    var warnings = [];
    if (!amount) warnings.push("Income amount was not detected. Please review the OCR text or enter it manually.");
    return {
      type: "grab-history-summary",
      date: date,
      platform: "grab",
      totalIncome: amount,
      totalOrders: completed,
      completedJobs: completed,
      startTime: timeRange.startTime,
      endTime: timeRange.endTime,
      rawOcrText: String(text || ""),
      normalizedOcrText: normalized,
      matchedLabels: matchedLabels,
      confidenceScore: Math.round(matchedLabels.length / 3 * 100),
      warnings: warnings
    };
  }

  function extractAmountCandidates(text) {
    var allLines = lines(text);
    var candidates = [];
    allLines.forEach(function (line, index) {
      var amount = parseGrabAmount(line);
      if (amount !== null) {
        candidates.push({ amount: amount, line: line, lineIndex: index });
      }
    });
    return candidates;
  }

  function parseSummaryIncome(text) {
    var allLines = lines(text);
    var labeled = firstAmountAfter(allLines, [/net earnings/, /total earnings/, /\u4f60\u7684\u51c0\u6536\u5165/, /\u60a8\u7684\u51c0\u6536\u5165/, /\u51c0\u6536\u5165\u603b\u989d/, /\u51c0\u6536\u5165/]);
    if (labeled) return labeled;
    var candidates = extractAmountCandidates(text).filter(function (candidate) {
      return candidate.amount >= 1 && candidate.amount < 1000;
    });
    return candidates.length ? candidates[0].amount : 0;
  }

  function matchedSummaryLabels(text, summary) {
    var raw = normalizeOcrText(text);
    var matched = [];
    if (/net earnings|total earnings|\u4f60\u7684\u51c0\u6536\u5165|\u60a8\u7684\u51c0\u6536\u5165|\u51c0\u6536\u5165\u603b\u989d|\u51c0\u6536\u5165/i.test(raw) || Number(summary.totalIncome || 0) > 0) matched.push("net income");
    if (parseGrabDate(raw) || summary.date) matched.push("date");
    if (parseCompletedJobs(raw) || Number(summary.totalOrders || 0) > 0) matched.push("completed jobs");
    return matched;
  }

  function parseHistoryOrderRows(text) {
    var allLines = lines(text);
    var rows = [];
    for (var i = 0; i < allLines.length; i += 1) {
      var line = allLines[i];
      var time = parseGrabTime(line);
      var rowText = [line, allLines[i + 1] || "", allLines[i + 2] || ""].join(" ");
      var amount = parseGrabAmount(rowText);
      if (!time && !amount && /(?:\u4e2a\u8ba2\u5355|\u56e2\u5355|orders?|jobs?)/i.test(rowText)) amount = parseGrabAmount(rowText);
      if (time || amount !== null) {
        var merchantLine = time ? (allLines[i + 1] || "") : line;
        if (/^\d{1,2}[:.]\d{2}/.test(merchantLine)) merchantLine = allLines[i + 1] || "";
        merchantLine = normalizeMerchant(merchantLine.replace(/S?\$?\s*\d+(?:\.\d{1,2})?.*$/, ""));
        rows.push({
          time: time,
          merchant: merchantLine.replace(/^\W+/, "").trim(),
          amount: amount === null ? 0 : amount,
          orderCount: parseCompletedJobs(rowText),
          status: /\u5df2\u53d6\u6d88|cancelled|canceled/i.test(rowText) ? "cancelled" : "completed",
          rawText: rowText
        });
      }
    }
    return rows;
  }

  function normalizeMerchant(value) {
    var merchant = String(value || "").trim();
    merchant = merchant.replace(/^enderbest/i, "Tenderbest");
    return merchant;
  }

  function inferYear(text) {
    var m = /\b(20\d{2})\b/.exec(text);
    return m ? m[1] : String(new Date().getFullYear());
  }

  function inferMonthYear(text) {
    var named = /(\u5341\u4e00\u6708|\u5341\u4e8c\u6708|\u4e00\u6708|\u4e8c\u6708|\u4e09\u6708|\u56db\u6708|\u4e94\u6708|\u516d\u6708|\u4e03\u6708|\u516b\u6708|\u4e5d\u6708|\u5341\u6708)/.exec(text);
    if (named) return { month: CN_MONTHS[named[1]], year: inferYear(text) };
    var numeric = /(\d{1,2})\s*\u6708/.exec(text);
    if (numeric) return { month: Number(numeric[1]), year: inferYear(text) };
    return null;
  }

  var api = {
    parseGrabAmount: parseGrabAmount,
    parseGrabDate: parseGrabDate,
    parseGrabTime: parseGrabTime,
    parseDistanceKm: parseDistanceKm,
    parseCompletedJobs: parseCompletedJobs,
    parseDailySummary: parseDailySummary,
    parseSummaryIncome: parseSummaryIncome,
    matchedSummaryLabels: matchedSummaryLabels,
    extractAmountCandidates: extractAmountCandidates,
    parseHistoryOrderRows: parseHistoryOrderRows,
    normalizeMerchant: normalizeMerchant,
    normalizeOcrText: normalizeOcrText,
    lines: lines,
    firstAmountAfter: firstAmountAfter
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DITGrabParser = api;
})(typeof window !== "undefined" ? window : globalThis);
