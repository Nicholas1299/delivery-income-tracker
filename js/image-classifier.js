(function (root) {
  "use strict";

  function normalized(text) {
    return root.DITGrabParser && root.DITGrabParser.normalizeOcrText ? root.DITGrabParser.normalizeOcrText(text) : String(text || "");
  }

  function classifyText(text) {
    var raw = normalized(text);
    var lower = raw.toLowerCase();
    if (/order details|\u8ba2\u5355\u8be6\u60c5/.test(lower) || /\u8ba2\u5355\u8be6\u60c5/.test(raw)) return "order-detail";
    if (/basic earnings|\u57fa\u672c\u6536\u5165|\u6536\u5165\u5fae\u8c03|earnings adjustment|\u53ca\u65f6\u5956\u91d1|incentive/i.test(raw)) return "order-detail";
    var hasNetIncome = /net earnings|total earnings|\u4f60\u7684\u51c0\u6536\u5165|\u60a8\u7684\u51c0\u6536\u5165|\u51c0\u6536\u5165\u603b\u989d|\u51c0\u6536\u5165/.test(lower) || /\u4f60\u7684\u51c0\u6536\u5165|\u60a8\u7684\u51c0\u6536\u5165|\u51c0\u6536\u5165/.test(raw);
    var hasCompletedWork = /completed jobs|jobs completed|\u5b8c\u6210|\u5de5\u4f5c|\u4efd\u5de5\u4f5c/.test(lower) || /\u5b8c\u6210|\u5de5\u4f5c|\u4efd\u5de5\u4f5c/.test(raw);
    var hasGrabHistorySignal = /\u5386\u53f2|\u6bcf\u5929|\u6bcf\u5468|grabpay|\u5df2\u53d6\u6d88/.test(lower) || /\u5386\u53f2|\u6bcf\u5929|\u6bcf\u5468|\u5df2\u53d6\u6d88/.test(raw);
    if ((hasNetIncome && hasCompletedWork) || hasGrabHistorySignal || hasNetIncome || hasCompletedWork) return "grab-history-summary";
    if (/history|order history|\u8ba2\u5355\u5386\u53f2|completed jobs/.test(lower) || /\u8ba2\u5355\u5386\u53f2/.test(raw)) return "order-history";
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
