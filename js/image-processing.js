(function (root) {
  "use strict";

  var MAX_BYTES = 10 * 1024 * 1024;
  var MAX_DIMENSION = 1600;
  var ALLOWED_TYPES = {
    "image/jpeg": true,
    "image/jpg": true,
    "image/png": true,
    "image/webp": true
  };

  function validateImageFile(file) {
    if (!file) return { valid: false, error: "Please select an image file." };
    if (!ALLOWED_TYPES[String(file.type || "").toLowerCase()]) {
      return { valid: false, error: "Unsupported image type. Use JPG, JPEG, PNG, or WEBP." };
    }
    if (Number(file.size || 0) > MAX_BYTES) {
      return { valid: false, error: "Image is too large. Choose a file under 10 MB." };
    }
    return { valid: true };
  }

  function fileToDataUrl(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error("Could not read the selected image.")); };
      reader.onload = function () { resolve(reader.result); };
      reader.readAsDataURL(file);
    });
  }

  function loadImage(dataUrl) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error("Could not decode the selected image.")); };
      img.src = dataUrl;
    });
  }

  function loadDrawable(file, dataUrl) {
    if (root.createImageBitmap) {
      return root.createImageBitmap(file, { imageOrientation: "from-image" }).catch(function () {
        return loadImage(dataUrl);
      });
    }
    return loadImage(dataUrl);
  }

  function canvasToBlob(canvas, type, quality) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (blob) resolve(blob);
        else reject(new Error("Could not process the selected image."));
      }, type || "image/jpeg", quality || 0.82);
    });
  }

  function drawResized(img) {
    var scale = Math.min(1, MAX_DIMENSION / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
    var width = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
    var height = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
    var canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    var ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, width, height);
    return canvas;
  }

  function improveForOcr(canvas) {
    var ctx = canvas.getContext("2d", { willReadFrequently: true });
    var image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    var data = image.data;
    for (var i = 0; i < data.length; i += 4) {
      var gray = Math.round(data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114);
      var contrasted = Math.max(0, Math.min(255, (gray - 128) * 1.35 + 128));
      data[i] = contrasted;
      data[i + 1] = contrasted;
      data[i + 2] = contrasted;
    }
    ctx.putImageData(image, 0, 0);
    return canvas;
  }

  function cropLikelyContent(canvas) {
    var ctx = canvas.getContext("2d", { willReadFrequently: true });
    var image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    var data = image.data;
    var minX = canvas.width;
    var minY = canvas.height;
    var maxX = 0;
    var maxY = 0;
    for (var y = 0; y < canvas.height; y += 4) {
      for (var x = 0; x < canvas.width; x += 4) {
        var i = (y * canvas.width + x) * 4;
        var avg = (data[i] + data[i + 1] + data[i + 2]) / 3;
        if (avg < 248) {
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x);
          maxY = Math.max(maxY, y);
        }
      }
    }
    if (maxX <= minX || maxY <= minY) return canvas;
    var pad = 16;
    minX = Math.max(0, minX - pad);
    minY = Math.max(0, minY - pad);
    maxX = Math.min(canvas.width, maxX + pad);
    maxY = Math.min(canvas.height, maxY + pad);
    if ((maxX - minX) < canvas.width * 0.55 || (maxY - minY) < canvas.height * 0.55) return canvas;
    var cropped = document.createElement("canvas");
    cropped.width = maxX - minX;
    cropped.height = maxY - minY;
    cropped.getContext("2d").drawImage(canvas, minX, minY, cropped.width, cropped.height, 0, 0, cropped.width, cropped.height);
    return cropped;
  }

  function hashBlob(blob) {
    if (!root.crypto || !root.crypto.subtle) {
      return Promise.resolve("size-" + blob.size + "-type-" + blob.type);
    }
    return blob.arrayBuffer().then(function (buffer) {
      return root.crypto.subtle.digest("SHA-256", buffer);
    }).then(function (digest) {
      return Array.prototype.map.call(new Uint8Array(digest), function (byte) {
        return byte.toString(16).padStart(2, "0");
      }).join("");
    });
  }

  function preprocessImage(file) {
    var check = validateImageFile(file);
    if (!check.valid) return Promise.reject(new Error(check.error));
    return fileToDataUrl(file).then(function (originalDataUrl) {
      return loadDrawable(file, originalDataUrl).then(function (img) {
        var originalCanvas = drawResized(img);
        var processedCanvas = improveForOcr(cropLikelyContent(drawResized(img)));
        return Promise.all([
          canvasToBlob(originalCanvas, "image/jpeg", 0.78),
          canvasToBlob(processedCanvas, "image/jpeg", 0.88)
        ]).then(function (blobs) {
          return hashBlob(blobs[0]).then(function (hash) {
            return {
              originalDataUrl: originalDataUrl,
              processedDataUrl: processedCanvas.toDataURL("image/jpeg", 0.9),
              originalBlob: blobs[0],
              processedBlob: blobs[1],
              imageHash: hash,
              warnings: []
            };
          });
        });
      });
    });
  }

  function compressImage(file) {
    return preprocessImage(file).then(function (result) { return result.originalBlob; });
  }

  var api = {
    MAX_BYTES: MAX_BYTES,
    MAX_DIMENSION: MAX_DIMENSION,
    validateImageFile: validateImageFile,
    preprocessImage: preprocessImage,
    compressImage: compressImage,
    cropLikelyContent: cropLikelyContent,
    hashBlob: hashBlob
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DITImageProcessing = api;
})(typeof window !== "undefined" ? window : globalThis);
