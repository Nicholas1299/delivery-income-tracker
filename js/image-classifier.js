(function (root) {
  "use strict";

  function classifyText(text) {
    var raw = String(text || "");
    var lower = raw.toLowerCase();
    if (/order details|订单详情/.test(lower) || /订单详情/.test(raw)) return "order-detail";
    if (/history|order history|订单历史|completed jobs|完成工作/.test(lower) || /完成工作/.test(raw)) {
      if (/您的净收入|净收入|net earnings|total earnings/i.test(raw)) return "daily-summary";
      return "order-history";
    }
    if (/您的净收入|净收入|net earnings|total earnings/i.test(raw) && /完成工作|completed jobs|jobs completed/i.test(raw)) {
      return "daily-summary";
    }
    if (/basic earnings|基本收入|收入微调|earnings adjustment|及时奖金|incentive/i.test(raw)) return "order-detail";
    return "unknown";
  }

  function classifyResult(result) {
    var type = classifyText(result.rawOcrText || result.text || "");
    return Object.assign({}, result, { classification: type });
  }

  var api = { classifyText: classifyText, classifyResult: classifyResult };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DITImageClassifier = api;
})(typeof window !== "undefined" ? window : globalThis);
