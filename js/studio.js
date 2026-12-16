// Toss Prototype Studio Orchestrator (Mode switcher, Time Machine, Live Loop, Demo Drawer)
import { apiFetch, flushOfflineQueue } from "./api.js";
import { onSyncBroadcast } from "./localBackend.js";
import { createMobileAppController } from "./app.js";
import { createGuestController } from "./guest.js";
import { createB2BController } from "./b2b.js";

const stageEl = document.getElementById("studio-stage");
const tmSelect = document.getElementById("tm-album-select");
const guestSelect = document.getElementById("guest-album-select");
const drawerEl = document.getElementById("studio-layout");
const logEl = document.getElementById("demo-log");
const modalBackdrop = document.getElementById("studio-modal-backdrop");
const modalTitle = document.getElementById("studio-modal-title");
const modalBody = document.getElementById("studio-modal-body");

let studioMode = "mobile"; // mobile | guest | side-by-side | b2b
let fomoVariant = localStorage.getItem("toss_fomo_variant") || "blurred";
let offlineMode = false;
let guestSlug = "neha-kabir-udaipur";
let appState = null;

let mobileCtrl = null;
let guestCtrl = null;
let b2bCtrl = null;

function logEvent(msg) {
  const ts = new Date().toLocaleTimeString([], { hour12: false });
  const div = document.createElement("div");
  div.textContent = `[${ts}] ${msg}`;
  logEl.prepend(div);
  while (logEl.children.length > 25) logEl.lastChild.remove();
}

function showModal(title, innerHtml) {
  modalTitle.textContent = title;
  modalBody.innerHTML = innerHtml;
  modalBackdrop.classList.remove("hidden");
}

document.getElementById("studio-modal-close").onclick = () => {
  modalBackdrop.classList.add("hidden");
};
modalBackdrop.onclick = (e) => {
  if (e.target === modalBackdrop) modalBackdrop.classList.add("hidden");
};

function buildStageLayout() {
  stageEl.innerHTML = "";
  mobileCtrl = null;
  guestCtrl = null;
  b2bCtrl = null;

  if (studioMode === "b2b") {
    const b2bHost = document.createElement("div");
    b2bHost.style.width = "100%";
    b2bHost.style.display = "flex";
    b2bHost.style.justifyContent = "center";
    stageEl.appendChild(b2bHost);

    b2bCtrl = createB2BController({
      container: b2bHost,
      getState: () => appState,
      onRefreshState: refreshState,
      onShowModal: showModal,
      onLog: logEvent,
    });
    b2bCtrl.render();
    return;
  }

  const grid = document.createElement("div");
  grid.className = "devices-stage";
  stageEl.appendChild(grid);

  if (studioMode === "mobile" || studioMode === "side-by-side") {
    const col = document.createElement("div");
    col.className = "device-column";
    col.innerHTML = `
      <div class="device-caption">
        <strong>Aarav · Native App</strong>
        <span class="device-pill">iOS / Android</span>
      </div>
      <div class="phone-frame" id="mobile-phone-frame">
        <div class="phone-statusbar phone-statusbar--night">
          <span>9:41</span>
          <span>5G · Toss</span>
        </div>
        <div class="phone-screen-host" id="mobile-screen-host"></div>
      </div>
    `;
    grid.appendChild(col);

    mobileCtrl = createMobileAppController({
      container: col.querySelector("#mobile-screen-host"),
      phoneFrame: col.querySelector("#mobile-phone-frame"),
      getState: () => appState,
      onRefreshState: refreshState,
      onOpenGuestSlug: (slug) => {
        guestSlug = slug;
        syncSelectors();
        setStudioMode("side-by-side");
      },
      onShowModal: showModal,
      onLog: logEvent,
      isOffline: () => offlineMode,
    });
  }

  if (studioMode === "side-by-side") {
    const conn = document.createElement("div");
    conn.className = "loop-connector";
    conn.innerHTML = `
      <div class="loop-connector__arrow">⇄</div>
      <div class="loop-connector__text">
        Live SQLite sync.<br>Upload on Safari, claim via deep link, or expire on host.
      </div>
    `;
    grid.appendChild(conn);
  }

  if (studioMode === "guest" || studioMode === "side-by-side") {
    const col = document.createElement("div");
    col.className = "device-column";
    col.innerHTML = `
      <div class="device-caption">
        <strong>Priya · Guest Web Fallback</strong>
        <span class="device-pill device-pill--day">Always Day</span>
        <a href="./guest.html?slug=${encodeURIComponent(guestSlug)}" target="_blank" style="font-size:11px;color:var(--ember);text-decoration:none;">Open standalone ↗</a>
      </div>
      <div class="phone-frame phone-frame--guest">
        <div class="phone-statusbar phone-statusbar--day">
          <span>9:41</span>
          <span>Safari</span>
        </div>
        <div class="phone-screen-host" id="guest-screen-host"></div>
      </div>
    `;
    grid.appendChild(col);

    guestCtrl = createGuestController({
      container: col.querySelector("#guest-screen-host"),
      getState: () => appState,
      onRefreshState: refreshState,
      getFomoVariant: () => fomoVariant,
      getSlug: () => guestSlug,
      onLog: logEvent,
      onClaimDeepLink: async (slug) => {
        const guestToken = appState?.guest_session?.token || "";
        const res = await apiFetch("/api/deeplink/claim", {
          method: "POST",
          body: JSON.stringify({ album_slug: slug, guest_token: guestToken }),
        });
        logEvent(`Deferred deep link claimed ${res.linked_count} web upload(s) into "${slug}"`);
        appState = res.state;
        if (studioMode === "guest") {
          setStudioMode("side-by-side");
        }
        mobileCtrl?.openAlbum(slug, { bypassMagicModal: true });
        renderActiveViews();
      },
    });
  }

  renderActiveViews();
}

function renderActiveViews() {
  mobileCtrl?.render();
  guestCtrl?.render();
  b2bCtrl?.render();
}

function syncSelectors() {
  const albums = appState?.albums || [];
  const prevTm = tmSelect.value || "goa-offsite-26";
  tmSelect.innerHTML = albums
    .map((a) => `<option value="${a.slug}">${a.title} (${a.status})</option>`)
    .join("");
  if (albums.some((a) => a.slug === prevTm)) tmSelect.value = prevTm;

  guestSelect.innerHTML = albums
    .map((a) => `<option value="${a.slug}">${a.title}</option>`)
    .join("");
  if (albums.some((a) => a.slug === guestSlug)) guestSelect.value = guestSlug;
  else if (albums[1]) guestSlug = albums[1].slug;
}

async function refreshState() {
  appState = await apiFetch("/api/state");
  syncSelectors();
  renderActiveViews();
}

function setStudioMode(mode) {
  studioMode = mode;
  document.querySelectorAll("[data-studio-mode]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-studio-mode") === mode);
  });
  buildStageLayout();
}

// Studio tab clicks
document.querySelectorAll("[data-studio-mode]").forEach((btn) => {
  btn.onclick = () => setStudioMode(btn.getAttribute("data-studio-mode"));
});

// Drawer toggle
document.getElementById("toggle-drawer-btn").onclick = () => {
  drawerEl.classList.toggle("drawer-hidden");
};

// Reset Demo
document.getElementById("reset-demo-btn").onclick = async () => {
  localStorage.removeItem("toss_offline_upload_queue_v1");
  offlineMode = false;
  document.getElementById("offline-switch").classList.remove("on");
  const res = await apiFetch("/api/reset", { method: "POST", body: "{}" });
  appState = res.state;
  syncSelectors();
  buildStageLayout();
  logEvent("Reset prototype database & sample photos");
};

// Time Machine buttons
document.querySelectorAll("[data-tm-stage]").forEach((btn) => {
  btn.onclick = async () => {
    const slug = tmSelect.value;
    const stage = btn.getAttribute("data-tm-stage");
    const res = await apiFetch(`/api/albums/${encodeURIComponent(slug)}/time-machine`, {
      method: "POST",
      body: JSON.stringify({ stage }),
    });
    appState = res.state;
    syncSelectors();
    renderActiveViews();
    if (stage === "magic_hour") {
      mobileCtrl?.openAlbum(slug);
    }
    logEvent(`Time Machine [${slug}] -> ${stage}`);
  };
});

// Guest album selector
guestSelect.onchange = () => {
  guestSlug = guestSelect.value;
  buildStageLayout();
};

// FOMO wall variant toggle
const fomoSwitch = document.getElementById("fomo-variant-switch");
const fomoLabel = document.getElementById("fomo-variant-label");
function syncFomoUi() {
  fomoSwitch.classList.toggle("on", fomoVariant === "blurred");
  fomoLabel.textContent = fomoVariant === "blurred" ? "Blurred FOMO Wall" : "Open Grid + Nudge";
}
syncFomoUi();
fomoSwitch.onclick = () => {
  fomoVariant = fomoVariant === "blurred" ? "open" : "blurred";
  localStorage.setItem("toss_fomo_variant", fomoVariant);
  syncFomoUi();
  guestCtrl?.render();
  logEvent(`Guest Web funnel set to: ${fomoVariant}`);
};

// Offline mode toggle
const offSwitch = document.getElementById("offline-switch");
offSwitch.onclick = async () => {
  offlineMode = !offlineMode;
  offSwitch.classList.toggle("on", offlineMode);
  if (!offlineMode) {
    const res = await flushOfflineQueue();
    if (res.flushed > 0) {
      logEvent(`Back online: auto-uploaded ${res.flushed} queued photo(s)`);
      await refreshState();
      return;
    }
  } else {
    logEvent("Airplane mode ON: native uploads will queue locally");
  }
  mobileCtrl?.render();
};

// Boot
(async () => {
  await refreshState();
  buildStageLayout();

  // Check if redirected from standalone /w/<slug> deferred deep link
  const params = new URLSearchParams(window.location.search);
  const claimedSlug = params.get("claimed");
  if (claimedSlug) {
    mobileCtrl?.openAlbum(claimedSlug, { bypassMagicModal: true });
    logEvent(`Opened claimed album "${claimedSlug}" from standalone guest deep link`);
    history.replaceState({}, "", window.location.pathname);
  }

  onSyncBroadcast(async () => {
    await refreshState();
  });

  // 1-second timer tick + 5-second live sync poll
  setInterval(() => {
    mobileCtrl?.tickTimers();
  }, 1000);
  setInterval(async () => {
    try {
      const fresh = await apiFetch("/api/state");
      appState = fresh;
      syncSelectors();
      // Only re-render guest / b2b passively so swipe gestures are never interrupted
      guestCtrl?.render();
      b2bCtrl?.render();
    } catch {}
  }, 5000);
})();
