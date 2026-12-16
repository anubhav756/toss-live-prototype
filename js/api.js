// Toss API Client (backed by IndexedDB + BroadcastChannel) + Offline Queue + Magic-Byte Validator
import { handleLocalApi } from "./localBackend.js";

const OFFLINE_QUEUE_KEY = "toss_offline_upload_queue_v1";

export async function apiFetch(path, options = {}) {
  return handleLocalApi(path, options);
}

export function validateMagicBytes(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const arr = new Uint8Array(reader.result || []);
      if (arr.length < 12) {
        resolve(false);
        return;
      }
      const isJpeg = arr[0] === 0xff && arr[1] === 0xd8 && arr[2] === 0xff;
      const isPng = arr[0] === 0x89 && arr[1] === 0x50 && arr[2] === 0x4e && arr[3] === 0x47;
      const isGif = arr[0] === 0x47 && arr[1] === 0x49 && arr[2] === 0x46 && arr[3] === 0x38;
      const isWebp =
        arr[0] === 0x52 &&
        arr[1] === 0x49 &&
        arr[2] === 0x46 &&
        arr[3] === 0x46 &&
        arr[8] === 0x57 &&
        arr[9] === 0x45 &&
        arr[10] === 0x42 &&
        arr[11] === 0x50;
      resolve(isJpeg || isPng || isGif || isWebp);
    };
    reader.onerror = () => resolve(false);
    reader.readAsArrayBuffer(file.slice(0, 16));
  });
}

export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

export function getOfflineQueue() {
  try {
    return JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || "[]");
  } catch {
    return [];
  }
}

export function enqueueOfflineUpload(item) {
  const q = getOfflineQueue();
  q.push({ ...item, queued_at: Date.now() });
  localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(q));
  return q.length;
}

export async function flushOfflineQueue() {
  const q = getOfflineQueue();
  if (!q.length) return { flushed: 0, remaining: 0 };
  const remaining = [];
  let flushed = 0;
  for (const item of q) {
    try {
      await apiFetch(`/api/albums/${encodeURIComponent(item.album_slug)}/photos`, {
        method: "POST",
        body: JSON.stringify(item.payload),
      });
      flushed++;
    } catch (err) {
      if (err.status !== 410 && err.status !== 400) {
        remaining.push(item);
      }
    }
  }
  localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(remaining));
  return { flushed, remaining: remaining.length };
}

export function formatCountdown(seconds, mode = "card") {
  const s = Math.max(0, Math.floor(seconds));
  if (s === 0) return "Closed";
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n) => String(n).padStart(2, "0");

  if (mode === "parts") {
    return {
      hrs: pad(Math.floor(s / 3600)),
      min: pad(m),
      sec: pad(sec),
    };
  }
  if (s >= 86400) {
    return `${d}d ${h}h left`;
  }
  if (s >= 3600) {
    return `${pad(h)}:${pad(m)}:${pad(sec)}`;
  }
  return `${pad(m)}:${pad(sec)}`;
}
