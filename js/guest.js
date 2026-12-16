// Guest Web Fallback Controller (Day Mode Always — Priya's Journey + Open Grid Variant)
import { apiFetch, validateMagicBytes, readFileAsDataUrl, formatCountdown } from "./api.js";

export function createGuestController({
  container,
  getState,
  onRefreshState,
  onClaimDeepLink,
  getFomoVariant, // "blurred" | "open"
  getSlug,
  onLog,
}) {
  let uploading = false;
  let uploadProgress = { done: 0, total: 0 };
  let errorMsg = "";
  let selectedPhoto = null;
  let limitWarning = false;

  function render() {
    const state = getState();
    const slug = getSlug();
    const albums = state?.albums || [];
    const album = albums.find((a) => a.slug === slug);
    const guestSession = state?.guest_session || { upload_count: 0, limit: 10 };
    const originDisplay = `toss.in/${slug}`;

    if (!state) {
      container.innerHTML = `<div class="guest-shell"><div class="guest-body">Loading album...</div></div>`;
      return;
    }

    // Not found state
    if (!album) {
      container.innerHTML = `
        <div class="guest-shell">
          ${renderBanner()}
          ${renderUrlBar(originDisplay)}
          <div class="guest-scroll">
            <div class="guest-body" style="text-align:center; padding: 48px 22px;">
              <div style="font-family:var(--font-display);font-weight:900;font-size:24px;color:var(--deadly);margin-bottom:8px;">This album doesn't exist</div>
              <p class="guest-instruction">The link may be mistyped or the album was permanently purged after closing.</p>
              <button class="guest-cta guest-cta--ember" data-action="claim-app">Download Toss →</button>
            </div>
          </div>
        </div>
      `;
      bindEvents();
      return;
    }

    // Expired / Closed state (TC-04 / Edge case)
    if (album.status === "grace_period" || album.status === "purged" || album.seconds_remaining <= 0) {
      const closedDate = new Date(album.expires_at * 1000).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
      container.innerHTML = `
        <div class="guest-shell">
          ${renderBanner()}
          ${renderUrlBar(originDisplay)}
          <div class="guest-scroll">
            <div class="guest-hero">
              <div class="guest-event-tag">Closed album</div>
              <div class="guest-event-name">${escapeHtml(album.title)}</div>
              <div class="guest-event-sub">Closed on ${closedDate}</div>
            </div>
            <div class="guest-body" style="padding: 28px 18px; text-align:center;">
              <p class="guest-instruction" style="color:var(--day-text);font-size:14px;">
                This album closed on ${closedDate}. If you kept photos or uploaded from this browser, open Toss to check your vault.
              </p>
              <button class="guest-cta guest-cta--ember" data-action="claim-app">Download Toss to check your vault →</button>
              <div class="guest-no-account">Un-kept guest photos were permanently deleted at close.</div>
            </div>
          </div>
        </div>
      `;
      bindEvents();
      return;
    }

    // Private album state
    if (!album.open_access) {
      container.innerHTML = `
        <div class="guest-shell">
          ${renderBanner()}
          ${renderUrlBar(originDisplay)}
          <div class="guest-scroll">
            <div class="guest-hero">
              <div class="guest-event-tag">Private album</div>
              <div class="guest-event-name">${escapeHtml(album.title)}</div>
              <div class="guest-event-sub">Closes in ${formatCountdown(album.seconds_remaining)}</div>
            </div>
            <div class="guest-body" style="padding: 28px 18px; text-align:center;">
              <p class="guest-instruction" style="color:var(--day-text);font-size:14px;">
                This album is private. Download the Toss app to request access from the host.
              </p>
              <button class="guest-cta guest-cta--ember" data-action="claim-app">Download Toss to request access →</button>
            </div>
          </div>
        </div>
      `;
      bindEvents();
      return;
    }

    const uploadedCount = album.photos.filter((p) => p.guest_token && p.guest_token === guestSession.token).length;
    const totalCount = album.teaser_total_count || album.photos.length;
    const fomoMode = getFomoVariant();
    const countdownText =
      album.seconds_remaining >= 86400
        ? `closes in ${Math.ceil(album.seconds_remaining / 86400)} days`
        : `closes in ${formatCountdown(album.seconds_remaining)}`;

    const mosaicPhotos = album.photos.length
      ? Array.from({ length: 9 }, (_, i) => album.photos[i % album.photos.length])
      : [];

    container.innerHTML = `
      <div class="guest-shell">
        ${renderBanner()}
        ${renderUrlBar(originDisplay)}
        <div class="guest-scroll">
          <div class="guest-hero">
            <div class="orb" style="width:110px;height:110px;background:var(--ember);top:-45px;right:-20px;opacity:0.18;"></div>
            <div class="orb" style="width:70px;height:70px;background:var(--royal);bottom:-28px;left:12px;opacity:0.12;"></div>
            <div class="guest-event-tag">${escapeHtml(album.subtitle || "Shared Event")}</div>
            <div class="guest-event-name">${escapeHtml(album.title)}</div>
            <div class="guest-event-sub">Share your candids · ${countdownText}</div>
          </div>

          <div class="guest-body">
            <div class="guest-instruction">
              Select photos from your camera roll to share with ${album.member_count || 12} guests already inside.
            </div>

            <div class="guest-upload-zone">
              <div style="font-size:22px;margin-bottom:6px;">📷</div>
              <div class="guest-upload-title">
                ${uploading ? `Uploading ${uploadProgress.done} of ${uploadProgress.total}...` : "Select photos to share"}
              </div>
              <div class="guest-upload-sub">
                Full resolution · ${uploadedCount} of 10 free web uploads used
              </div>
              <input id="guest-file-input" type="file" accept="image/*" multiple style="display:none;" />
            </div>

            <button class="guest-cta" data-action="pick-files" ${uploading ? "disabled" : ""}>
              Choose photos from device →
            </button>
            <button class="guest-cta guest-cta--ember" data-action="simulate-upload" ${uploading ? "disabled" : ""}>
              Simulate Priya uploading 5 wedding candids →
            </button>
            <div class="guest-no-account">No account needed · stays private to this event</div>

            ${errorMsg ? `<div class="error-msg" style="text-align:center;margin-bottom:10px;">${escapeHtml(errorMsg)}</div>` : ""}

            ${
              limitWarning || uploadedCount >= 10
                ? `<div class="guest-nudge-card" style="border-color:var(--ember);background:#FFF7ED;">
                    <div style="font-size:13px;font-weight:600;color:var(--deadly);margin-bottom:4px;">10-photo web limit reached</div>
                    <div style="font-size:12px;color:var(--day-muted);margin-bottom:10px;">Upload more with the Toss app — free to download.</div>
                    <button class="guest-cta guest-cta--ember" data-action="claim-app">Download Toss →</button>
                   </div>`
                : ""
            }

            ${
              fomoMode === "blurred"
                ? renderBlurredFomoWall({ uploadedCount, totalCount, mosaicPhotos, album })
                : renderOpenGridVariant({ uploadedCount, totalCount, album })
            }
          </div>
        </div>

        ${selectedPhoto ? renderPhotoModal(selectedPhoto) : ""}
      </div>
    `;

    bindEvents();
  }

  function renderBanner() {
    return `
      <div class="guest-persist-banner">
        <div class="guest-persist-banner__text">Get the full experience · Download Toss</div>
        <button class="guest-persist-banner__btn" data-action="claim-app">Claim Photos →</button>
      </div>
    `;
  }

  function renderUrlBar(urlText) {
    return `
      <div class="guest-urlbar">
        <div class="guest-favicon">T</div>
        <div class="guest-url">${escapeHtml(urlText)}</div>
      </div>
    `;
  }

  function renderBlurredFomoWall({ uploadedCount, totalCount, mosaicPhotos, album }) {
    const headline =
      uploadedCount > 0
        ? `${totalCount}+ photos from ${album.title}. You've shared ${uploadedCount}.`
        : `${totalCount}+ photos waiting inside ${album.title}`;
    const bait =
      uploadedCount > 0
        ? `Other guests shared 12 photos that match your upload sequence. Claim your personal vault before the timer runs out.`
        : `Upload your candids or open the app to see full-res photos from other guests and keep your favorites.`;

    return `
      <div class="fomo-wall-card">
        <div class="fomo-mosaic">
          ${mosaicPhotos.map((p) => `<img src="${p.url}" alt="Blurred guest preview" />`).join("")}
        </div>
        <div class="fomo-overlay">
          <div class="fomo-pill">${uploadedCount > 0 ? "Upload complete · Value reveal" : "Live event mosaic"}</div>
          <div class="fomo-headline">${escapeHtml(headline)}</div>
          <div class="fomo-sub">${escapeHtml(bait)}</div>
          <button class="guest-cta guest-cta--ember" style="margin-bottom:0;" data-action="claim-app">
            Claim My Photos &amp; Unlock Full Album →
          </button>
        </div>
      </div>
    `;
  }

  function renderOpenGridVariant({ uploadedCount, totalCount, album }) {
    return `
      <div style="margin-top:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <span style="font-size:12px;font-weight:600;color:var(--deadly);">Live album grid (${album.photos.length})</span>
          <span style="font-size:11px;color:var(--day-muted);">Tap a photo</span>
        </div>
        <div class="guest-open-grid">
          ${album.photos
            .map(
              (p) => `
              <div class="guest-open-cell" data-photo-id="${p.id}">
                <img src="${p.url}" alt="${escapeHtml(p.filename)}" />
                ${p.guest_token ? `<span class="yours-tag">yours</span>` : ""}
              </div>`
            )
            .join("")}
        </div>
        ${
          uploadedCount > 0
            ? `<div class="guest-nudge-card">
                <div style="font-size:13px;font-weight:600;color:var(--deadly);margin-bottom:4px;">Nice. Your ${uploadedCount} photos uploaded cleanly.</div>
                <div style="font-size:12px;color:var(--day-muted);margin-bottom:10px;">${totalCount} photos in ${escapeHtml(album.title)}. Get the app to keep what you like.</div>
                <button class="guest-cta guest-cta--ember" style="margin-bottom:0;" data-action="claim-app">Download Toss →</button>
              </div>`
            : ""
        }
      </div>
    `;
  }

  function renderPhotoModal(photo) {
    return `
      <div class="guest-photo-modal">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <span style="font-size:12px;color:var(--twilight);">by ${escapeHtml(photo.uploader_name)}</span>
          <button style="font-size:13px;color:var(--tan);padding:4px 10px;border:1px solid var(--night-border);border-radius:8px;" data-action="close-modal">Close</button>
        </div>
        <img src="${photo.url}" alt="Preview" />
        <div class="greyed-actions">
          <button class="greyed-btn" data-action="greyed-prompt" data-verb="keep">
            <div class="greyed-circle">♥</div>
            <span>Keep</span>
          </button>
          <button class="greyed-btn" data-action="greyed-prompt" data-verb="share">
            <div class="greyed-circle">↑</div>
            <span>Share</span>
          </button>
          <button class="greyed-btn" data-action="greyed-prompt" data-verb="save">
            <div class="greyed-circle">↓</div>
            <span>Save</span>
          </button>
        </div>
        <div id="greyed-msg" style="text-align:center;font-size:12px;color:var(--ember);min-height:18px;"></div>
      </div>
    `;
  }

  function bindEvents() {
    const fileInput = container.querySelector("#guest-file-input");
    if (fileInput) {
      fileInput.onchange = async (e) => {
        const files = Array.from(e.target.files || []);
        if (!files.length) return;
        await handleRealFiles(files);
      };
    }

    container.querySelectorAll("[data-action]").forEach((btn) => {
      btn.onclick = async () => {
        const act = btn.getAttribute("data-action");
        if (act === "pick-files") {
          fileInput?.click();
        } else if (act === "simulate-upload") {
          await handleSimulateUpload();
        } else if (act === "claim-app") {
          await onClaimDeepLink(getSlug());
        } else if (act === "close-modal") {
          selectedPhoto = null;
          render();
        } else if (act === "greyed-prompt") {
          const verb = btn.getAttribute("data-verb") || "keep";
          const msgEl = container.querySelector("#greyed-msg");
          if (msgEl) msgEl.textContent = `Download the Toss app to ${verb} photos.`;
        }
      };
    });

    container.querySelectorAll(".guest-open-cell").forEach((cell) => {
      cell.onclick = () => {
        const pid = cell.getAttribute("data-photo-id");
        const album = (getState()?.albums || []).find((a) => a.slug === getSlug());
        selectedPhoto = album?.photos.find((p) => p.id === pid) || null;
        render();
      };
    });
  }

  async function handleRealFiles(files) {
    errorMsg = "";
    limitWarning = false;
    uploading = true;
    uploadProgress = { done: 0, total: files.length };
    render();

    const slug = getSlug();
    const guestToken = getState()?.guest_session?.token || "";
    for (const file of files) {
      const valid = await validateMagicBytes(file);
      if (!valid) {
        errorMsg = "That file type isn't supported — photos only.";
        onLog?.(`Magic-byte check rejected ${file.name}`);
        continue;
      }
      try {
        const dataUrl = await readFileAsDataUrl(file);
        await apiFetch(`/api/albums/${encodeURIComponent(slug)}/photos`, {
          method: "POST",
          body: JSON.stringify({
            filename: file.name,
            data_url: dataUrl,
            source: "web",
            uploader_name: "Priya (Guest)",
            guest_token: guestToken,
          }),
        });
        uploadProgress.done++;
        render();
      } catch (err) {
        if (err.data?.limit_reached === "web_10") {
          limitWarning = true;
        } else {
          errorMsg = err.message;
        }
        break;
      }
    }

    uploading = false;
    await onRefreshState();
  }

  async function handleSimulateUpload() {
    errorMsg = "";
    limitWarning = false;
    uploading = true;
    uploadProgress = { done: 2, total: 5 };
    render();

    const slug = getSlug();
    const guestToken = getState()?.guest_session?.token || "";
    try {
      const res = await apiFetch(`/api/albums/${encodeURIComponent(slug)}/photos/simulate-guest`, {
        method: "POST",
        body: JSON.stringify({ count: 5, guest_token: guestToken }),
      });
      onLog?.(`Priya uploaded ${res.added.length} photos via Safari (${res.total_guest_uploads}/10 used)`);
    } catch (err) {
      if (err.data?.limit_reached === "web_10") {
        limitWarning = true;
        onLog?.("Web 10-photo gate triggered: prompting Toss app download");
      } else {
        errorMsg = err.message;
      }
    }
    uploading = false;
    await onRefreshState();
  }

  return { render };
}

function escapeHtml(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
