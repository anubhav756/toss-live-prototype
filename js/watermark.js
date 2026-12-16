// Client-side export & watermark utilities
// - Download to phone: clean full-res image with NO watermark (Step 6.1)
// - Share: HTML5 Canvas composited JPEG with "shared on toss" footer strip (Step 6.2)

export function downloadCleanPhoto(url, filename = "toss-photo.jpg") {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export async function renderWatermarkedDataUrl(imageUrl, labelText = "shared on toss") {
  const img = new Image();
  img.crossOrigin = "anonymous";
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = reject;
    img.src = imageUrl;
  });

  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth || 1080;
  canvas.height = img.naturalHeight || 1350;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  // Footer strip: ~6% height, semi-transparent dark navy, bottom-right Outfit 500 label
  const stripH = Math.max(36, Math.round(canvas.height * 0.06));
  ctx.fillStyle = "rgba(14, 18, 48, 0.72)";
  ctx.fillRect(0, canvas.height - stripH, canvas.width, stripH);

  const fontSize = Math.max(14, Math.round(stripH * 0.44));
  ctx.font = `500 ${fontSize}px Outfit, system-ui, sans-serif`;
  ctx.fillStyle = "#FAF8F4";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText(labelText, canvas.width - Math.round(stripH * 0.5), canvas.height - stripH / 2);

  return canvas.toDataURL("image/jpeg", 0.92);
}

export async function renderInviteCardPng(album, qrSvgMarkup, shortUrl) {
  const canvas = document.createElement("canvas");
  canvas.width = 900;
  canvas.height = 1200;
  const ctx = canvas.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, 900, 1200);
  grad.addColorStop(0, "#111144");
  grad.addColorStop(1, "#223382");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 900, 1200);

  // Ember accent orb
  const orb = ctx.createRadialGradient(740, 160, 20, 740, 160, 260);
  orb.addColorStop(0, "rgba(196, 121, 58, 0.35)");
  orb.addColorStop(1, "rgba(196, 121, 58, 0)");
  ctx.fillStyle = orb;
  ctx.fillRect(0, 0, 900, 1200);

  ctx.fillStyle = "#C4793A";
  ctx.font = "600 22px Outfit, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("TOSS · SHARED ALBUM", 450, 110);

  ctx.fillStyle = "#DAD1C8";
  ctx.font = "900 58px Fraunces, Georgia, serif";
  ctx.fillText(album.title.slice(0, 26), 450, 200);

  ctx.fillStyle = "rgba(218, 209, 200, 0.72)";
  ctx.font = "500 26px Outfit, sans-serif";
  ctx.fillText(`Open for ${album.duration_days} days · scan to upload`, 450, 255);

  // White QR container
  ctx.fillStyle = "#FFFFFF";
  ctx.beginPath();
  ctx.roundRect(225, 330, 450, 450, 32);
  ctx.fill();

  // Render SVG QR into Image
  const svgBlob = new Blob([qrSvgMarkup], { type: "image/svg+xml;charset=utf-8" });
  const svgUrl = URL.createObjectURL(svgBlob);
  const qrImg = new Image();
  await new Promise((resolve) => {
    qrImg.onload = resolve;
    qrImg.src = svgUrl;
  });
  ctx.drawImage(qrImg, 255, 360, 390, 390);
  URL.revokeObjectURL(svgUrl);

  ctx.fillStyle = "#DAD1C8";
  ctx.font = "500 24px monospace";
  ctx.fillText(shortUrl, 450, 870);

  ctx.fillStyle = "rgba(218, 209, 200, 0.55)";
  ctx.font = "400 22px Outfit, sans-serif";
  ctx.fillText("Capture everything. Keep what matters. Toss the rest.", 450, 1080);

  return canvas.toDataURL("image/png");
}
