const assert = require("assert");

const imageProcessing = require("../js/image-processing.js");

assert.strictEqual(
  imageProcessing.validateImageFile({ type: "image/gif", size: 1024 }).valid,
  false,
  "invalid image type rejected"
);

assert.strictEqual(
  imageProcessing.validateImageFile({ type: "image/png", size: imageProcessing.MAX_BYTES + 1 }).valid,
  false,
  "oversized image rejected"
);

assert.strictEqual(
  imageProcessing.validateImageFile({ type: "image/webp", size: imageProcessing.MAX_BYTES }).valid,
  true,
  "WEBP image accepted"
);

console.log("image-processing.test.js passed");
