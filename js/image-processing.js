(function (root) {
  "use strict";

  var MAX_BYTES = 10 * 1024 * 1024;
  var MAX_DIMENSION = 2500;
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
    var sourceWidth = img.naturalWidth || img.width;
    var sourceHeight = img.naturalHeight || img.height;
    var largest = Math.max(sourceWidth, sourceHeight);
    var scale = largest > MAX_DIMENSION ? MAX_DIMENSION / largest : 1;
    if (largest < 1200) scale = Math.min(2, 1200 / largest);
    var width = Math.max(1, Math.round(sourceWidth * scale));
    var height = Math.max(1, Math.round(sourceHeight * scale));
    var canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    var ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, width, height);
    return canvas;
  }

  function cloneCanvas(canvas) {
    var next = document.createElement("canvas");
    next.width = canvas.width;
    next.height = canvas.height;
    next.getContext("2d").drawImage(canvas, 0, 0);
    return next;
  }

  function improveForOcr(canvas) {
    var ctx = canvas.getContext("2d", { willReadFrequently: true });
    var image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    var data = image.data;
    for (var i = 0; i < data.length; i += 4) {
      var gray = Math.round(data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114);
      var contrasted = Math.max(0, Math.min(255, (gray - 128) * 1.55 + 128));
      data[i] = contrasted;
      data[i + 1] = contrasted;
      data[i + 2] = contrasted;
    }
    ctx.putImageData(image, 0, 0);
    return canvas;
  }

  function grayscale(canvas) {
    var ctx = canvas.getContext("2d", { willReadFrequently: true });
    var image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    var data = image.data;
    for (var i = 0; i < data.length; i += 4) {
      var gray = Math.round(data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114);
      data[i] = gray;
      data[i + 1] = gray;
      data[i + 2] = gray;
    }
    ctx.putImageData(image, 0, 0);
    return canvas;
  }

  function sharpen(canvas) {
    var ctx = canvas.getContext("2d", { willReadFrequently: true });
    var src = ctx.getImageData(0, 0, canvas.width, canvas.height);
    var out = ctx.createImageData(src.width, src.height);
    var weights = [0, -1, 0, -1, 5, -1, 0, -1, 0];
    for (var y = 1; y < src.height - 1; y += 1) {
      for (var x = 1; x < src.width - 1; x += 1) {
        var r = 0;
        var g = 0;
        var b = 0;
        for (var ky = -1; ky <= 1; ky += 1) {
          for (var kx = -1; kx <= 1; kx += 1) {
            var srcIndex = ((y + ky) * src.width + (x + kx)) * 4;
            var weight = weights[(ky + 1) * 3 + (kx + 1)];
            r += src.data[srcIndex] * weight;
            g += src.data[srcIndex + 1] * weight;
            b += src.data[srcIndex + 2] * weight;
          }
        }
        var outIndex = (y * src.width + x) * 4;
        out.data[outIndex] = Math.max(0, Math.min(255, r));
        out.data[outIndex + 1] = Math.max(0, Math.min(255, g));
        out.data[outIndex + 2] = Math.max(0, Math.min(255, b));
        out.data[outIndex + 3] = 255;
      }
    }
    ctx.putImageData(out, 0, 0);
    return canvas;
  }

  function upscaleCanvas(canvas, scale) {
    var next = document.createElement("canvas");
    next.width = Math.round(canvas.width * scale);
    next.height = Math.round(canvas.height * scale);
    var ctx = next.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(canvas, 0, 0, next.width, next.height);
    return next;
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
        var grayscaleCanvas = grayscale(cloneCanvas(originalCanvas));
        var contrastCanvas = improveForOcr(cloneCanvas(originalCanvas));
        var processedCanvas = sharpen(cloneCanvas(contrastCanvas));
        var upscaledCanvas = sharpen(improveForOcr(upscaleCanvas(cloneCanvas(originalCanvas), 2)));
        var headerCanvas = cropRegion(originalCanvas, 0, 0, 1, 0.25);
        var summaryCanvas = cropRegion(originalCanvas, 0, 0.15, 1, 0.3);
        var ordersCanvas = cropRegion(originalCanvas, 0, 0.35, 1, 0.65);
        var dateStripCanvas = cropRegion(originalCanvas, 0.02, 0.08, 0.96, 0.17);
        var incomeCanvas = cropRegion(originalCanvas, 0.04, 0.16, 0.92, 0.18);
        var completedCanvas = cropRegion(originalCanvas, 0.04, 0.29, 0.92, 0.16);
        var headerProcessed = sharpen(improveForOcr(cloneCanvas(headerCanvas)));
        var summaryProcessed = sharpen(improveForOcr(cloneCanvas(summaryCanvas)));
        var ordersProcessed = sharpen(improveForOcr(cloneCanvas(ordersCanvas)));
        var dateStripProcessed = sharpen(improveForOcr(cloneCanvas(dateStripCanvas)));
        var incomeProcessed = sharpen(improveForOcr(cloneCanvas(incomeCanvas)));
        var completedProcessed = sharpen(improveForOcr(cloneCanvas(completedCanvas)));
        return Promise.all([
          canvasToBlob(originalCanvas, "image/jpeg", 0.92),
          canvasToBlob(processedCanvas, "image/png", 1),
          canvasToBlob(headerProcessed, "image/png", 1),
          canvasToBlob(summaryProcessed, "image/png", 1),
          canvasToBlob(ordersProcessed, "image/png", 1),
          canvasToBlob(dateStripProcessed, "image/png", 1),
          canvasToBlob(incomeProcessed, "image/png", 1),
          canvasToBlob(completedProcessed, "image/png", 1)
        ]).then(function (blobs) {
          return hashBlob(blobs[0]).then(function (hash) {
            return {
              originalDataUrl: originalDataUrl,
              width: originalCanvas.width,
              height: originalCanvas.height,
              processedDataUrl: processedCanvas.toDataURL("image/png"),
              regionDataUrls: [headerProcessed.toDataURL("image/png"), summaryProcessed.toDataURL("image/png"), ordersProcessed.toDataURL("image/png")],
              ocrSources: [
                { name: "original-colour", dataUrl: originalCanvas.toDataURL("image/png"), psm: ["3"] },
                { name: "grayscale", dataUrl: grayscaleCanvas.toDataURL("image/png"), psm: ["3"] },
                { name: "high-contrast", dataUrl: contrastCanvas.toDataURL("image/png"), psm: ["3", "6"] },
                { name: "upscaled-text", dataUrl: upscaledCanvas.toDataURL("image/png"), psm: ["6", "11"] },
                { name: "full", dataUrl: processedCanvas.toDataURL("image/png"), psm: ["3"] },
                { name: "header-date", dataUrl: headerProcessed.toDataURL("image/png"), psm: ["6", "11"] },
                { name: "daily-summary", dataUrl: summaryProcessed.toDataURL("image/png"), psm: ["6", "11"] },
                { name: "selected-date-strip", dataUrl: dateStripProcessed.toDataURL("image/png"), psm: ["6", "11"] },
                { name: "income-rectangle", dataUrl: incomeProcessed.toDataURL("image/png"), psm: ["6", "11"] },
                { name: "completed-jobs-rectangle", dataUrl: completedProcessed.toDataURL("image/png"), psm: ["6", "11"] },
                { name: "orders-list", dataUrl: ordersProcessed.toDataURL("image/png"), psm: ["11", "6"] }
              ],
              originalBlob: blobs[0],
              processedBlob: blobs[1],
              regionBlobs: [blobs[2], blobs[3], blobs[4], blobs[5], blobs[6], blobs[7]],
              imageHash: hash,
              warnings: []
            };
          });
        });
      });
    });
  }

  function cropRegion(canvas, xRatio, yRatio, widthRatio, heightRatio) {
    var x = Math.round(canvas.width * xRatio);
    var y = Math.round(canvas.height * yRatio);
    var width = Math.max(1, Math.round(canvas.width * widthRatio));
    var height = Math.max(1, Math.round(canvas.height * heightRatio));
    var cropped = document.createElement("canvas");
    cropped.width = Math.min(width, canvas.width - x);
    cropped.height = Math.min(height, canvas.height - y);
    cropped.getContext("2d").drawImage(canvas, x, y, cropped.width, cropped.height, 0, 0, cropped.width, cropped.height);
    return cropped;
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
    cropRegion: cropRegion,
    cloneCanvas: cloneCanvas,
    grayscale: grayscale,
    upscaleCanvas: upscaleCanvas,
    sharpen: sharpen,
    hashBlob: hashBlob
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DITImageProcessing = api;
})(typeof window !== "undefined" ? window : globalThis);
