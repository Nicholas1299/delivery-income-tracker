(function (root) {
  "use strict";

  function isCancelled(text) {
    return /cancelled|canceled|已取消/i.test(String(text || ""));
  }

  function nearbyAmount(allLines, labels) {
    return root.DITGrabParser.firstAmountAfter(allLines, labels);
  }

  function cleanAddress(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  function extractMerchant(allLines) {
    for (var i = 0; i < allLines.length; i += 1) {
      var line = allLines[i];
      if (/^[A-Z0-9][A-Z0-9 &'.-]{2,}\s+-\s+.+/.test(line)) return line;
      if (/merchant|商家|餐厅|restaurant/i.test(line) && allLines[i + 1]) return allLines[i + 1];
    }
    return "";
  }

  function extractDropoff(allLines) {
    for (var i = 0; i < allLines.length; i += 1) {
      if (/drop\s*off|dropoff|送达|送餐|目的地|delivery/i.test(allLines[i]) && allLines[i + 1]) {
        return cleanAddress(allLines[i + 1]);
      }
    }
    for (var j = 0; j < allLines.length; j += 1) {
      if (/\b\d{2,4}[A-Z]?\b.*(?:street|road|cres|ave|drive|hougang|punggol|sengkang|view|point)/i.test(allLines[j])) {
        return cleanAddress(allLines[j]);
      }
    }
    return "";
  }

  function extractPickup(allLines) {
    for (var i = 0; i < allLines.length; i += 1) {
      if (/pickup|取餐|取货|上车/i.test(allLines[i]) && allLines[i + 1]) return cleanAddress(allLines[i + 1]);
    }
    return "";
  }

  function extractOrderId(text) {
    var m = /(?:order\s*id|booking\s*id|订单(?:编号|号)?)\s*[:#-]?\s*([A-Za-z0-9-]{5,})/i.exec(String(text || ""));
    return m ? m[1] : "";
  }

  function extractPaymentType(text) {
    var m = /\b(cash|card|wallet|grabpay|credit)\b/i.exec(String(text || ""));
    return m ? m[1] : "";
  }

  function extractOrderType(text) {
    if (/food|餐|restaurant/i.test(String(text || ""))) return "Food";
    if (/mart|shop|store/i.test(String(text || ""))) return "Mart";
    return "";
  }

  function parseOrderDetail(text) {
    var raw = String(text || "");
    var allLines = root.DITGrabParser.lines(raw);
    var date = root.DITGrabParser.parseGrabDate(raw);
    var time = root.DITGrabParser.parseGrabTime(raw);
    var cancelled = isCancelled(raw);
    var amount = nearbyAmount(allLines, [/net earnings/, /您的净收入/, /净收入/, /^amount\b/, /^收入\b/]);
    var incentive = nearbyAmount(allLines, [/incentive/, /及时奖金/, /bonus/]);
    var bonus = nearbyAmount(allLines, [/bonus/, /及时奖金/]);
    var baseIncome = nearbyAmount(allLines, [/basic earnings/, /base income/, /基本收入/]);
    var adjustment = nearbyAmount(allLines, [/earnings adjustment/, /adjustment/, /收入微调/]);
    return {
      type: "order-detail",
      date: date,
      time: time,
      merchant: extractMerchant(allLines),
      pickupAddress: extractPickup(allLines),
      dropoffAddress: extractDropoff(allLines),
      amount: cancelled ? 0 : amount,
      baseIncome: baseIncome,
      adjustment: adjustment,
      incentive: incentive,
      bonus: bonus,
      distanceKm: root.DITGrabParser.parseDistanceKm(raw),
      orderType: extractOrderType(raw),
      paymentType: extractPaymentType(raw),
      status: cancelled ? "cancelled" : "completed",
      orderId: extractOrderId(raw),
      rawOcrText: raw
    };
  }

  function parseOrderHistory(text) {
    var raw = String(text || "");
    var allLines = root.DITGrabParser.lines(raw);
    var date = root.DITGrabParser.parseGrabDate(raw);
    var orders = [];
    allLines.forEach(function (line, index) {
      var amount = root.DITGrabParser.parseGrabAmount(line);
      var time = root.DITGrabParser.parseGrabTime(line);
      if (amount !== null && time) {
        orders.push({
          type: "order-detail",
          date: date,
          time: time,
          merchant: allLines[index - 1] || "",
          pickupAddress: "",
          dropoffAddress: "",
          amount: amount,
          baseIncome: 0,
          adjustment: 0,
          incentive: 0,
          bonus: 0,
          distanceKm: root.DITGrabParser.parseDistanceKm(line),
          orderType: "",
          paymentType: "",
          status: isCancelled(line) ? "cancelled" : "completed",
          orderId: "",
          rawOcrText: line
        });
      }
    });
    return { type: "order-history", date: date, orders: orders, rawOcrText: raw };
  }

  var api = {
    parseOrderDetail: parseOrderDetail,
    parseOrderHistory: parseOrderHistory,
    extractMerchant: extractMerchant,
    extractDropoff: extractDropoff,
    isCancelled: isCancelled
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DITOrderParser = api;
})(typeof window !== "undefined" ? window : globalThis);
