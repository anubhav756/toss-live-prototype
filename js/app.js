// Toss Mobile App SPA Controller
import {
  apiFetch,
  validateMagicBytes,
  readFileAsDataUrl,
  getOfflineQueue,
  enqueueOfflineUpload,
  flushOfflineQueue,
  formatCountdown,
} from "./api.js";
import { renderQrSvg } from "./qr.js";
import { downloadCleanPhoto, renderWatermarkedDataUrl, renderInviteCardPng } from "./watermark.js";

export function createMobileAppController({
  container,
  phoneFrame,
  getState,
  onRefreshState,
  onOpenGuestSlug,
  onShowModal,
  onLog,
  isOffline,
}) {
  // Navigation state
  let screen = "home"; // splash | auth_phone | auth_otp | auth_username | home | create | invite | album | swipe | keep | review | magic_hour
  let bottomTab = "home"; // home | vault | discover | profile
  let activeSlug = "goa-offsite-26";
  let albumFilter = "all"; // all | keeps | mine
  let swipeIndex = 0;
  let swipeActionMode = false;
  let endBounceCount = 0;
  let showPlusOne = false;
  let endBounceMsg = "";
  let themeMode = localStorage.getItem("toss_theme_mode") || "night"; // night | day | auto
  let activePush = null; // { id, album_slug, title, body }
  let seenNotifIds = new Set();
  let reviewDeselected = new Set();
  let exportProgress = null; // { done, total }

  // Auth / onboarding transient state
  let authPhone = "9820012345";
  let authError = "";
  let otpAttempts = 0;
  let suggestedUsername = "solar_tide_4821";
  let displayNameInput = "Aarav";

  // Create album transient state
  let createTitle = "";
  let createDays = 3;
  let createOpenAccess = true;
  let createAllowUpload = true;
  let createAllowDownload = true;
  let createAdvancedOpen = false;
  let inviteQuery = "";
  let inviteResults = [];
  let invitedChips = [];
  let createShake = false;

  function applyThemeClass() {
    let effective = themeMode;
    if (themeMode === "auto") {
      const hr = new Date().getHours();
      effective = hr >= 6 && hr < 18 ? "day" : "night";
    }
    phoneFrame.classList.toggle("theme-day", effective === "day");
    const sb = phoneFrame.querySelector(".phone-statusbar");
    if (sb) {
      sb.classList.toggle("phone-statusbar--day", effective === "day");
      sb.classList.toggle("phone-statusbar--night", effective !== "day");
    }
  }

  function getAlbum(slug = activeSlug) {
    return (getState()?.albums || []).find((a) => a.slug === slug) || null;
  }

  function pushNotificationToast(notif) {
    if (!notif || seenNotifIds.has(notif.id)) return;
    seenNotifIds.add(notif.id);
    activePush = notif;
    render();
    setTimeout(() => {
      if (activePush?.id === notif.id) {
        activePush = null;
        render();
      }
    }, 6500);
  }

  function openAlbum(slug, { bypassMagicModal = false } = {}) {
    activeSlug = slug;
    albumFilter = "all";
    const alb = getAlbum(slug);
    if (alb && alb.status === "magic_hour" && !bypassMagicModal) {
      screen = "magic_hour";
    } else {
      screen = "album";
    }
    render();
  }

  function startOnboarding() {
    authError = "";
    otpAttempts = 0;
    screen = "splash";
    render();
  }

  function render() {
    applyThemeClass();
    const state = getState();
    if (!state) {
      container.innerHTML = `<div class="app-viewport"><div style="padding:24px;color:var(--text-muted);">Loading Toss...</div></div>`;
      return;
    }

    // Check for latest unread notification from backend
    const latestNotif = (state.notifications || [])[0];
    if (latestNotif && !seenNotifIds.has(latestNotif.id) && screen !== "splash") {
      // Mark initial seed notif as seen silently on first boot; pop toast on new Time Machine alerts
      if (latestNotif.id === "notif_init_1" && seenNotifIds.size === 0) {
        seenNotifIds.add(latestNotif.id);
      } else if (latestNotif.id !== "notif_init_1") {
        seenNotifIds.add(latestNotif.id);
        activePush = latestNotif;
      }
    }

    let html = `<div class="app-viewport">`;
    if (activePush) {
      html += `
        <div class="push-banner" id="push-toast">
          <div class="push-banner__icon">T</div>
          <div class="push-banner__body">
            <div class="push-banner__title">${escapeHtml(activePush.title)} · Toss</div>
            <div class="push-banner__text">${escapeHtml(activePush.body)}</div>
          </div>
          <button class="push-banner__close" id="push-close" aria-label="Dismiss notification">✕</button>
        </div>
      `;
    }

    if (screen === "splash") html += renderSplash();
    else if (screen === "auth_phone") html += renderAuthPhone();
    else if (screen === "auth_otp") html += renderAuthOtp();
    else if (screen === "auth_username") html += renderAuthUsername(state);
    else if (screen === "create") html += renderCreateAlbum();
    else if (screen === "invite") html += renderInviteCard(state);
    else if (screen === "album") html += renderAlbumGrid(state);
    else if (screen === "swipe") html += renderCardSwipe();
    else if (screen === "keep") html += renderKeepGrid();
    else if (screen === "review") html += renderKeepReview();
    else if (screen === "magic_hour") html += renderMagicHour();
    else html += renderMainTabs(state);

    html += `</div>`;
    container.innerHTML = html;
    bindEvents();
  }

  function renderSplash() {
    return `
      <div class="splash-screen">
        <div class="orb" style="width:220px;height:220px;background:#C4793A;top:-60px;right:-60px;opacity:0.22;"></div>
        <div class="orb" style="width:160px;height:160px;background:#223382;bottom:-40px;left:-40px;opacity:0.55;"></div>
        <div class="splash-wordmark">Toss</div>
        <div class="splash-tagline">Capture everything.<br>Keep what matters.<br>Toss the rest.</div>
        <div style="margin-top:42px;width:100%;position:relative;z-index:1;">
          <button class="primary-cta" id="splash-start">Get started →</button>
          <button style="margin-top:12px;font-size:12px;color:rgba(218,209,200,0.65);" id="splash-skip">Skip to home</button>
        </div>
      </div>
    `;
  }

  function renderAuthPhone() {
    return `
      <div class="auth-screen">
        <div>
          <button class="back-btn" id="auth-back-splash" style="margin-bottom:18px;">← Back</button>
          <div class="auth-title">Your number stays private</div>
          <div class="auth-sub">Used only to sign you in. Other members only see your generated handle, never your phone number.</div>
          <div class="phone-input-wrap">
            <span class="phone-prefix">+91</span>
            <input class="phone-input" id="auth-phone-input" type="tel" maxlength="10" value="${escapeHtml(authPhone)}" placeholder="9820012345" />
          </div>
          ${authError ? `<div class="error-msg">${escapeHtml(authError)}</div>` : ""}
        </div>
        <div>
          <button class="primary-cta" id="send-otp-btn">Send OTP →</button>
        </div>
      </div>
    `;
  }

  function renderAuthOtp() {
    return `
      <div class="auth-screen">
        <div>
          <button class="back-btn" id="auth-back-phone" style="margin-bottom:18px;">← Change number</button>
          <div class="auth-title">Enter 6-digit code</div>
          <div class="auth-sub">Sent to +91 ${escapeHtml(authPhone)}.</div>
          <input class="form-input" id="otp-single-input" type="text" maxlength="6" placeholder="123456" value="123456" style="font-family:var(--font-mono);font-size:24px;letter-spacing:0.35em;text-align:center;" />
          <div class="demo-hint">Demo OTP: <strong>123456</strong> (try a wrong code to test attempt counter)</div>
          ${authError ? `<div class="error-msg">${escapeHtml(authError)}</div>` : ""}
        </div>
        <div>
          <button class="primary-cta" id="verify-otp-btn">Verify →</button>
        </div>
      </div>
    `;
  }

  function renderAuthUsername(state) {
    return `
      <div class="auth-screen">
        <div>
          <div class="auth-title">Pick your handle</div>
          <div class="auth-sub">This is how friends see you on Toss albums.</div>
          <div style="margin-bottom:12px;">
            <label style="font-size:11px;color:var(--text-muted);display:block;margin-bottom:6px;">First name</label>
            <input class="form-input" id="auth-dname-input" value="${escapeHtml(displayNameInput)}" maxlength="24" />
          </div>
          <div>
            <label style="font-size:11px;color:var(--text-muted);display:block;margin-bottom:6px;">Username</label>
            <div style="display:flex;gap:8px;">
              <input class="form-input" id="auth-uname-input" value="${escapeHtml(suggestedUsername)}" style="font-family:var(--font-mono);font-size:13px;" />
              <button class="secondary-cta" id="shuffle-uname-btn" style="width:auto;padding:0 14px;">Shuffle</button>
            </div>
          </div>
          <div class="demo-hint">Try <strong>rahul_vibe_1024</strong> to test duplicate-handle validation.</div>
          ${authError ? `<div class="error-msg">${escapeHtml(authError)}</div>` : ""}
        </div>
        <div>
          <button class="primary-cta" id="save-username-btn">Enter Toss →</button>
        </div>
      </div>
    `;
  }

  function renderMainTabs(state) {
    let body = "";
    if (bottomTab === "home") body = renderHomeTab(state);
    else if (bottomTab === "vault") body = renderVaultTab(state);
    else if (bottomTab === "discover") body = renderDiscoverTab();
    else body = renderProfileTab(state);

    return `
      <div class="app-scroll">${body}</div>
      ${
        bottomTab === "home"
          ? `<div class="fab-bar"><button class="home-fab" id="open-create-btn">+ New album</button></div>`
          : ""
      }
      <nav class="bottom-nav" aria-label="Primary navigation">
        <button class="nav-item ${bottomTab === "home" ? "active" : ""}" data-tab="home">
          <div class="nav-bar-dot"></div>
          <span class="nav-label">Home</span>
        </button>
        <button class="nav-item ${bottomTab === "vault" ? "active" : ""}" data-tab="vault">
          <div class="nav-bar-dot"></div>
          <span class="nav-label">For Keeps</span>
        </button>
        <button class="nav-item ${bottomTab === "discover" ? "active" : ""}" data-tab="discover">
          <div class="nav-bar-dot"></div>
          <span class="nav-label">Discover</span>
        </button>
        <button class="nav-item ${bottomTab === "profile" ? "active" : ""}" data-tab="profile">
          <div class="nav-bar-dot"></div>
          <span class="nav-label">Profile</span>
        </button>
      </nav>
    `;
  }

  function renderHomeTab(state) {
    const user = state.user;
    const albums = state.albums || [];
    const active = albums.filter((a) => a.status === "active" || a.status === "magic_hour");
    const closed = albums.filter((a) => a.status === "grace_period" || a.status === "purged");
    const offlineQ = getOfflineQueue();
    const initial = (user.display_name || user.username || "?")[0].toUpperCase();

    return `
      <div class="home-header">
        <div>
          <div class="home-greeting">Good evening, ${escapeHtml(user.display_name)}</div>
          <div class="home-title">Your albums</div>
        </div>
        <div class="home-header-right">
          <button class="theme-chip" id="cycle-theme-btn" title="Toggle Night / Day mode">
            ${themeMode === "day" ? "☀ Day" : themeMode === "auto" ? "◐ Auto" : "☾ Night"}
          </button>
          <button class="home-avatar" data-tab="profile" aria-label="Profile">${escapeHtml(initial)}</button>
        </div>
      </div>

      ${
        isOffline() || offlineQ.length > 0
          ? `<div class="offline-banner">
              <span>${
                isOffline()
                  ? `Offline mode · ${offlineQ.length} photo(s) queued for auto-resume`
                  : `${offlineQ.length} queued photo(s) ready to sync`
              }</span>
              ${!isOffline() && offlineQ.length ? `<button id="flush-queue-btn" style="font-weight:700;text-decoration:underline;">Sync</button>` : ""}
             </div>`
          : ""
      }

      <div class="section-micro">Active · ${active.length} albums</div>
      ${
        active.length === 0
          ? `<div style="margin:16px;padding:24px;border-radius:16px;background:var(--card);border:1px solid var(--border);text-align:center;">
              <div style="font-family:var(--font-display);font-weight:900;font-size:18px;margin-bottom:6px;">No active albums</div>
              <div style="font-size:12px;color:var(--text-muted);margin-bottom:14px;">Start a shared album in under 30 seconds.</div>
              <button class="primary-cta" id="empty-create-btn">Create your first album →</button>
             </div>`
          : active.map((a) => renderAlbumCard(a)).join("")
      }

      ${
        closed.length
          ? `<div class="section-micro" style="margin-top:16px;">Closed · ${closed.length}</div>
             ${closed.map((a) => renderAlbumCard(a)).join("")}`
          : ""
      }
    `;
  }

  function renderAlbumCard(a) {
    const isMagic = a.status === "magic_hour";
    const isClosed = a.status === "grace_period" || a.status === "purged";
    const isUrgent = !isClosed && a.seconds_remaining <= 6 * 3600;
    const thumbs = a.photos.slice(0, 4);
    const timerStr = isClosed
      ? a.status === "purged"
        ? "Purged"
        : "Grace period"
      : formatCountdown(a.seconds_remaining);

    return `
      <div class="album-card ${isMagic ? "album-card--magic" : isUrgent ? "album-card--urgent" : ""} ${isClosed ? "album-card--closed" : ""}" data-open-album="${a.slug}">
        <div class="album-card__hero">
          <div class="orb" style="width:90px;height:90px;background:var(--royal);top:-35px;right:-15px;opacity:0.45;"></div>
          <div class="orb" style="width:55px;height:55px;background:var(--ember);bottom:-22px;left:18px;opacity:0.22;"></div>
          ${thumbs.map((p) => `<img class="album-card__thumb" src="${p.url}" alt="" />`).join("")}
          ${isMagic ? `<div class="album-card__badge">Magic Hour</div>` : ""}
          ${isClosed ? `<div class="album-card__badge">${a.status === "purged" ? "Purged" : "Closed"}</div>` : ""}
        </div>
        <div class="album-card__body">
          <div class="album-card__title">${escapeHtml(a.title)}</div>
          <div class="album-card__meta">
            ${a.teaser_total_count} photos · ${isClosed ? escapeHtml(a.social_signal) : escapeHtml(a.social_signal || `${a.member_count} members`)}
          </div>
          <div class="album-card__row">
            <span class="album-card__cta">${isClosed ? "View kept →" : isUrgent ? "Pick yours →" : "View album →"}</span>
            <span class="album-card__timer ${!isUrgent && !isMagic ? "album-card__timer--safe" : ""}" data-countdown-slug="${a.slug}">
              ${timerStr}
            </span>
          </div>
        </div>
      </div>
    `;
  }

  function renderCreateAlbum() {
    return `
      <div class="app-scroll">
        <div class="modal-header">
          <button class="back-btn" id="create-cancel">← Cancel</button>
          <span style="font-size:12px;font-weight:600;color:var(--text-muted);">Under 30 seconds</span>
          <span style="width:48px;"></span>
        </div>

        <div style="padding:4px 18px 16px;">
          <div class="home-title">New album</div>
          <div style="font-size:12px;color:var(--text-muted);margin-top:4px;">Photos disappear when the timer hits zero unless kept.</div>
        </div>

        <div class="form-group">
          <div class="form-label">
            <span>Album name</span>
            <span>${createTitle.length}/40</span>
          </div>
          <input class="form-input ${createShake ? "shake" : ""}" id="create-title-input" maxlength="40" placeholder="Goa Trip · May 2026" value="${escapeHtml(createTitle)}" />
          <div class="suggestion-row">
            <button class="suggest-chip" data-suggest="CGC Parivartan 2026">CGC Parivartan 2026</button>
            <button class="suggest-chip" data-suggest="Pondicherry Weekend">Pondicherry Weekend</button>
            <button class="suggest-chip" data-suggest="Meera's 25th">Meera's 25th</button>
          </div>
        </div>

        <div class="form-group">
          <div class="form-label"><span>Duration</span><span>Auto-purges at 0</span></div>
          <div class="duration-pills">
            ${[1, 3, 7, 10]
              .map(
                (d) => `<button class="pill-btn ${createDays === d ? "active" : ""}" data-days="${d}">${d} ${d === 1 ? "Day" : "Days"}</button>`
              )
              .join("")}
          </div>
        </div>

        <div class="form-group">
          <div class="form-label"><span>Invite by Toss handle</span><span>${invitedChips.length}/11</span></div>
          <input class="form-input" id="invite-search-input" placeholder="Type handle (e.g. rahul, meera)..." value="${escapeHtml(inviteQuery)}" />
          ${
            inviteResults.length
              ? `<div style="background:var(--card);border:1px solid var(--border);border-radius:10px;margin-top:6px;overflow:hidden;">
                  ${inviteResults
                    .map(
                      (u) => `<button style="display:block;width:100%;text-align:left;padding:9px 12px;font-size:12px;border-bottom:1px solid var(--border);" data-add-chip="${u}">+ @${u}</button>`
                    )
                    .join("")}
                 </div>`
              : ""
          }
          ${
            invitedChips.length
              ? `<div class="chip-list">
                  ${invitedChips
                    .map(
                      (u) => `<span class="member-chip">@${u} <button data-remove-chip="${u}" aria-label="Remove ${u}">×</button></span>`
                    )
                    .join("")}
                 </div>`
              : ""
          }
        </div>

        <div class="form-group">
          <button style="font-size:12px;font-weight:600;color:var(--ember);margin-bottom:8px;" id="toggle-adv-btn">
            ${createAdvancedOpen ? "▾ Hide access & permissions" : "▸ Access & permissions (optional)"}
          </button>
          ${
            createAdvancedOpen
              ? `<div>
                  <div class="toggle-card">
                    <span>Guest web upload (QR / link)</span>
                    <button class="switch-pill ${createOpenAccess ? "on" : ""}" id="toggle-open-access" aria-label="Toggle guest web access"></button>
                  </div>
                  <div class="toggle-card">
                    <span>Allow members to upload</span>
                    <button class="switch-pill ${createAllowUpload ? "on" : ""}" id="toggle-allow-upload" aria-label="Toggle upload permission"></button>
                  </div>
                  <div class="toggle-card">
                    <span>Allow members to download</span>
                    <button class="switch-pill ${createAllowDownload ? "on" : ""}" id="toggle-allow-download" aria-label="Toggle download permission"></button>
                  </div>
                 </div>`
              : ""
          }
        </div>
      </div>

      <div class="sticky-footer">
        <button class="primary-cta" id="submit-create-btn">Create album →</button>
      </div>
    `;
  }

  function renderInviteCard(state) {
    const alb = getAlbum(activeSlug);
    if (!alb) {
      screen = "home";
      return renderMainTabs(state);
    }
    const liveGuestUrl = `${state.public_origin}/guest.html?slug=${encodeURIComponent(alb.slug)}`;
    const shortDisplay = `toss.in/${alb.slug}`;
    const qrSvg = renderQrSvg(liveGuestUrl);

    return `
      <div class="app-scroll">
        <div class="modal-header">
          <button class="back-btn" id="invite-done-btn">Done</button>
          <span style="font-size:12px;color:var(--text-muted);">Invite card</span>
          <span style="width:36px;"></span>
        </div>

        <div class="invite-card-box">
          <div class="orb" style="width:140px;height:140px;background:#C4793A;top:-50px;right:-40px;opacity:0.25;"></div>
          <div style="font-size:10px;letter-spacing:0.14em;text-transform:uppercase;color:var(--ember);font-weight:700;">Shared album · ${alb.duration_days} days</div>
          <div style="font-family:var(--font-display);font-weight:900;font-size:24px;margin-top:6px;line-height:1.1;">${escapeHtml(alb.title)}</div>
          <div style="font-size:12px;color:rgba(218,209,200,0.72);margin-top:4px;">Scan with camera · no app needed to upload</div>

          <div class="invite-qr-wrap">${qrSvg}</div>

          <div class="invite-slug">${escapeHtml(shortDisplay)}</div>
        </div>

        <div style="padding:0 18px;display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;">
          <button class="primary-cta" id="share-wa-btn" style="padding:12px;font-size:13px;">Share Link</button>
          <button class="secondary-cta" id="save-card-btn">Save Card PNG</button>
        </div>

        <div style="padding:0 18px;">
          <button class="secondary-cta" id="open-in-guest-btn" style="margin-bottom:8px;">Test in Guest Web Fallback →</button>
          <button class="secondary-cta" id="open-new-album-btn">Open Album View →</button>
        </div>
      </div>
    `;
  }

  function renderAlbumGrid(state) {
    const alb = getAlbum();
    if (!alb) {
      screen = "home";
      return renderMainTabs(state);
    }
    const isClosed = alb.status === "grace_period" || alb.status === "purged";
    const isMagic = alb.status === "magic_hour";

    let filtered = alb.photos;
    if (albumFilter === "keeps") filtered = alb.photos.filter((p) => p.is_kept);
    else if (albumFilter === "mine") filtered = alb.photos.filter((p) => p.is_mine);

    return `
      <div class="album-topbar">
        <button class="back-btn" id="album-back-home">← Albums</button>
        <div style="display:flex;align-items:center;gap:8px;">
          <button class="filter-pill" id="album-qr-btn">QR</button>
          <div class="view-toggle">
            <button class="active" title="Grid view">⊞</button>
            <button id="switch-to-card-btn" title="Card swipe view">▭</button>
          </div>
        </div>
      </div>

      <div class="app-scroll">
        <div class="album-hero ${isMagic ? "album-hero--magic" : ""}">
          <div class="orb" style="width:110px;height:110px;background:var(--royal);top:-40px;right:-20px;opacity:0.45;"></div>
          <div class="orb" style="width:65px;height:65px;background:var(--ember);bottom:-25px;left:24px;opacity:0.25;"></div>
          <div>
            <div class="album-hero__title">${escapeHtml(alb.title)}</div>
            <div class="album-hero__meta">${alb.photos.length} live · ${alb.member_count} contributors</div>
          </div>
          <div class="album-hero__timer" data-countdown-slug="${alb.slug}">
            ${isClosed ? "Closed" : formatCountdown(alb.seconds_remaining)}
          </div>
        </div>

        <div class="album-social-bar">
          <div>
            <div style="font-size:12px;font-weight:600;color:var(--text);">${escapeHtml(alb.social_signal)}</div>
            <div style="font-size:11px;color:var(--text-muted);">${escapeHtml(alb.recent_activity)}</div>
          </div>
          ${
            !isClosed
              ? `<button class="album-card__cta" id="open-keep-mode-btn">Keep →</button>`
              : `<button class="album-card__cta" id="open-review-from-album">Export →</button>`
          }
        </div>

        <div class="album-filter-row">
          <div class="filter-pills">
            <button class="filter-pill ${albumFilter === "all" ? "active" : ""}" data-filter="all">All (${alb.photos.length})</button>
            <button class="filter-pill ${albumFilter === "keeps" ? "active" : ""}" data-filter="keeps">For Keeps (${alb.kept_count})</button>
            <button class="filter-pill ${albumFilter === "mine" ? "active" : ""}" data-filter="mine">Yours</button>
          </div>
          ${
            !isClosed
              ? `<label class="filter-pill" style="background:var(--ember);border-color:var(--ember);color:#FAF8F4;cursor:pointer;">
                  + Upload
                  <input id="native-upload-input" type="file" accept="image/*" multiple style="display:none;" />
                 </label>`
              : ""
          }
        </div>

        ${
          filtered.length === 0
            ? `<div style="margin:24px 16px;padding:24px;text-align:center;border-radius:14px;background:var(--card);border:1px solid var(--border);font-size:13px;color:var(--text-muted);">
                ${
                  alb.status === "purged"
                    ? "This album has been purged and its encryption key destroyed."
                    : albumFilter === "keeps"
                    ? "No photos kept yet. Tap ♥ or swipe left in Card view."
                    : "Nothing here yet. Be the first to add a moment."
                }
               </div>`
            : `<div class="photo-grid-3">
                ${filtered
                  .map(
                    (p) => `
                  <div class="grid-cell ${p.is_kept ? "grid-cell--kept" : ""}" data-photo-id="${p.id}">
                    <img src="${p.url}" alt="${escapeHtml(p.filename)}" />
                    <button class="grid-heart ${p.is_kept ? "kept" : ""}" data-toggle-keep="${p.id}" aria-label="Keep photo">${p.is_kept ? "♥" : "♡"}</button>
                    ${p.is_mine ? `<span class="yours-tag">yours</span>` : ""}
                  </div>`
                  )
                  .join("")}
               </div>`
        }
      </div>
    `;
  }

  function renderCardSwipe() {
    const alb = getAlbum();
    if (!alb || !alb.photos.length) {
      screen = "album";
      return renderAlbumGrid(getState());
    }
    if (swipeIndex >= alb.photos.length) swipeIndex = alb.photos.length - 1;
    if (swipeIndex < 0) swipeIndex = 0;
    const p = alb.photos[swipeIndex];
    const dots = alb.photos.slice(0, 8);

    return `
      <div class="swipe-screen">
        <div class="swipe-topbar">
          <button id="swipe-back-btn" style="color:var(--twilight);">← Grid</button>
          <span style="color:var(--tan);font-weight:600;">${swipeIndex + 1} <span style="color:var(--twilight);">/ ${alb.photos.length}</span></span>
          <button id="swipe-done-review" style="color:var(--ember);font-weight:600;">Picks (${alb.kept_count})</button>
        </div>

        <div class="swipe-hints">
          <span style="color:${swipeActionMode ? "rgba(196,121,58,0.25)" : "rgba(196,121,58,0.8)"};">← Keep</span>
          <span style="color:${swipeActionMode ? "rgba(120,133,181,0.25)" : "rgba(120,133,181,0.75)"};">Leave →</span>
        </div>

        <div class="swipe-card-stage">
          <div class="swipe-card" id="active-swipe-card">
            <img src="${p.url}" alt="${escapeHtml(p.filename)}" draggable="false" />
            <div class="swipe-badge-overlay keep" id="badge-keep">KEEP ♥</div>
            <div class="swipe-badge-overlay leave" id="badge-leave">LEAVE →</div>
            <div class="swipe-card__grad"></div>
            ${
              swipeActionMode
                ? ""
                : `<div class="swipe-card__meta">
                    <span>by ${escapeHtml(p.uploader_name)} ${p.is_mine ? "· yours" : ""}</span>
                    <span style="color:${p.is_kept ? "var(--ember)" : "var(--twilight)"};font-weight:600;">${p.is_kept ? "♥ Kept" : "Tap for actions"}</span>
                   </div>`
            }

            ${
              swipeActionMode
                ? `<div class="swipe-actions-overlay" id="swipe-overlay-bg">
                    <div class="swipe-action-buttons">
                      <button class="action-circle-btn" id="card-act-keep">
                        <div class="action-circle ${p.is_kept ? "ember" : ""}">♥</div>
                        <span style="font-size:10px;font-weight:600;letter-spacing:0.08em;color:var(--ember);">KEEP</span>
                      </button>
                      <button class="action-circle-btn" id="card-act-share">
                        <div class="action-circle">↑</div>
                        <span style="font-size:10px;font-weight:600;letter-spacing:0.08em;color:var(--tan);">SHARE</span>
                      </button>
                      <button class="action-circle-btn" id="card-act-save">
                        <div class="action-circle">↓</div>
                        <span style="font-size:10px;font-weight:600;letter-spacing:0.08em;color:var(--tan);">SAVE</span>
                      </button>
                    </div>
                   </div>`
                : ""
            }
          </div>
          ${showPlusOne ? `<div class="plus-one-day">+1d</div>` : ""}
          ${
            endBounceMsg
              ? `<div style="position:absolute;bottom:24px;left:50%;transform:translateX(-50%);background:rgba(14,18,48,0.92);border:1px solid var(--ember);padding:7px 14px;border-radius:999px;font-size:12px;color:var(--tan);z-index:30;">${escapeHtml(endBounceMsg)}</div>`
              : ""
          }
        </div>

        <div class="swipe-controls-bar">
          <button class="swipe-ctrl-btn" id="btn-swipe-keep">← Keep</button>
          <div class="swipe-dots">
            ${dots.map((_, idx) => `<div class="swipe-dot ${idx === swipeIndex % 8 ? "active" : ""}"></div>`).join("")}
          </div>
          <div style="display:flex;gap:4px;">
            <button class="swipe-ctrl-btn" id="btn-swipe-prev" title="Previous">↓</button>
            <button class="swipe-ctrl-btn" id="btn-swipe-next" title="Next">↑</button>
            <button class="swipe-ctrl-btn" id="btn-swipe-leave">Leave →</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderKeepGrid() {
    const alb = getAlbum();
    if (!alb) {
      screen = "home";
      return renderMainTabs(getState());
    }
    const pct = alb.photos.length ? Math.round((alb.kept_count / alb.photos.length) * 100) : 0;

    return `
      <div class="modal-header">
        <button class="back-btn" id="keep-back-album">← ${escapeHtml(alb.title)}</button>
        <span style="font-size:11px;color:var(--ember);font-weight:600;" data-countdown-slug="${alb.slug}">${formatCountdown(alb.seconds_remaining)}</span>
      </div>
      <div style="padding:0 18px 10px;">
        <div class="home-title" style="font-size:22px;">Pick yours</div>
        <div style="font-size:12px;color:var(--text-muted);margin-top:2px;">Tap photos to keep them before the album closes</div>
      </div>
      <div class="keep-progress-wrap">
        <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-muted);">
          <span><strong style="color:var(--text);">${alb.kept_count}</strong> kept</span>
          <span>${alb.photos.length} total</span>
        </div>
        <div class="keep-progress-track"><div class="keep-progress-fill" style="width:${pct}%;"></div></div>
      </div>

      <div class="app-scroll">
        <div class="keep-grid-2">
          ${alb.photos
            .map(
              (p) => `
            <div class="keep-cell ${p.is_kept ? "kept" : ""}" data-keep-cell="${p.id}">
              <img src="${p.url}" alt="${escapeHtml(p.filename)}" />
              <div class="keep-check">${p.is_kept ? "✓" : ""}</div>
            </div>`
            )
            .join("")}
        </div>
      </div>

      <div class="sticky-footer" style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
        <div>
          <div style="font-size:13px;font-weight:600;">${alb.kept_count} photos kept</div>
          <div style="font-size:11px;color:var(--text-muted);">saved to For Keeps</div>
        </div>
        <button class="primary-cta" id="keep-done-btn" style="width:auto;padding:10px 20px;">Done →</button>
      </div>
    `;
  }

  function renderKeepReview() {
    const alb = getAlbum();
    if (!alb) {
      screen = "home";
      return renderMainTabs(getState());
    }
    const kept = alb.photos.filter((p) => p.is_kept);
    const selected = kept.filter((p) => !reviewDeselected.has(p.id));
    const allSelected = selected.length === kept.length && kept.length > 0;

    return `
      <div class="modal-header">
        <button class="back-btn" id="review-back-album">← Back to album</button>
      </div>
      <div style="padding:0 18px 10px;">
        <div class="home-title" style="font-size:22px;">Your picks</div>
        <div style="font-size:12px;color:var(--text-muted);margin-top:2px;">${kept.length} kept · tap any photo to deselect before saving</div>
      </div>

      <div class="album-social-bar">
        <span style="font-size:12px;font-weight:600;">${selected.length} of ${kept.length} selected</span>
        <button id="review-toggle-all" style="font-size:12px;font-weight:600;color:var(--ember);">${allSelected ? "Deselect all" : "Select all"}</button>
      </div>

      <div class="app-scroll">
        ${
          kept.length === 0
            ? `<div style="padding:28px 18px;text-align:center;color:var(--text-muted);font-size:13px;">No kept photos in this album yet.</div>`
            : `<div class="photo-grid-3">
                ${kept
                  .map((p) => {
                    const isSel = !reviewDeselected.has(p.id);
                    return `
                      <div class="grid-cell ${isSel ? "grid-cell--kept" : ""}" style="${isSel ? "" : "opacity:0.42;"}" data-review-toggle="${p.id}">
                        <img src="${p.url}" alt="${escapeHtml(p.filename)}" />
                        <div class="grid-heart ${isSel ? "kept" : ""}">${isSel ? "✓" : ""}</div>
                      </div>
                    `;
                  })
                  .join("")}
               </div>`
        }
      </div>

      <div class="sticky-footer">
        ${
          exportProgress
            ? `<div style="font-size:12px;color:var(--ember);margin-bottom:8px;font-weight:600;">Saving ${exportProgress.done} of ${exportProgress.total} to device...</div>`
            : `<div style="font-size:10px;color:var(--text-muted);text-align:center;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:8px;">Save ${selected.length} selected photos</div>`
        }
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <button class="primary-cta" id="export-phone-btn" ${selected.length === 0 ? "disabled" : ""} style="padding:11px;font-size:13px;">↓ Save to phone</button>
          <button class="secondary-cta" id="export-drive-btn">Google Drive</button>
        </div>
      </div>
    `;
  }

  function renderMagicHour() {
    const alb = getAlbum();
    if (!alb) {
      screen = "home";
      return renderMainTabs(getState());
    }
    if (alb.status === "grace_period" || alb.status === "purged") {
      screen = "album";
      return renderAlbumGrid(getState());
    }
    const parts = formatCountdown(alb.seconds_remaining, "parts");
    const willDelete = Math.max(0, alb.teaser_total_count - alb.kept_count);

    return `
      <div class="magic-screen">
        <div class="magic-hero">
          <div class="orb" style="width:140px;height:140px;background:#C4793A;top:-50px;right:-30px;opacity:0.35;"></div>
          <button class="back-btn" id="magic-back-home" style="color:rgba(218,209,200,0.8);margin-bottom:10px;position:relative;z-index:1;">← Albums</button>
          <div style="font-size:10px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:rgba(218,209,200,0.75);position:relative;z-index:1;">Closing soon</div>
          <div style="font-family:var(--font-display);font-weight:900;font-size:24px;color:var(--tan);margin-top:4px;position:relative;z-index:1;">${escapeHtml(alb.title)}</div>

          <div class="magic-countdown-grid" data-magic-slug="${alb.slug}">
            <div class="magic-block"><div class="magic-num" data-magic-hrs>${parts.hrs}</div><div class="magic-unit">hrs</div></div>
            <div class="magic-block"><div class="magic-num" data-magic-min>${parts.min}</div><div class="magic-unit">min</div></div>
            <div class="magic-block"><div class="magic-num" data-magic-sec>${parts.sec}</div><div class="magic-unit">sec</div></div>
          </div>
        </div>

        <div class="magic-body">
          <div style="background:var(--night-card);border:1px solid rgba(196,121,58,0.35);border-radius:14px;padding:14px;">
            <div style="font-size:14px;font-weight:600;color:var(--tan);">${alb.teaser_total_count} photos · 14 people picking now</div>
            <div style="font-size:12px;color:var(--twilight);margin-top:4px;">You've kept ${alb.kept_count} · ${willDelete} will be deleted</div>
          </div>

          <div class="avatar-stack">
            <div class="avatar-dot" style="background:#223382;">A</div>
            <div class="avatar-dot" style="background:#2A4830;">R</div>
            <div class="avatar-dot" style="background:#5A3820;">M</div>
            <div class="avatar-dot" style="background:#382848;">K</div>
            <span style="font-size:12px;color:var(--twilight);margin-left:10px;">+10 active now</span>
          </div>

          <div style="margin-top:auto;">
            <button class="primary-cta" id="magic-pick-btn">Pick yours →</button>
            <button class="secondary-cta" id="magic-grid-btn" style="margin-top:8px;">Open photo grid</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderVaultTab(state) {
    const albums = (state.albums || []).filter((a) => a.kept_count > 0 || a.status === "grace_period");
    const closedPromptAlbum = (state.albums || []).find(
      (a) => a.status === "grace_period" && !a.referral_shown
    );

    return `
      <div class="home-header">
        <div>
          <div class="home-greeting">Across your albums</div>
          <div class="home-title">For Keeps</div>
        </div>
      </div>

      ${
        closedPromptAlbum
          ? `<div class="referral-card">
              <div style="font-size:10px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:var(--ember);margin-bottom:4px;">Post-expiry afterglow</div>
              <div style="font-size:14px;font-weight:600;margin-bottom:4px;">Know someone who'd love Toss?</div>
              <div style="font-size:12px;color:rgba(218,209,200,0.8);margin-bottom:10px;">Share the app after ${escapeHtml(closedPromptAlbum.title)} — your next event album is free.</div>
              <div style="display:flex;gap:8px;">
                <button class="album-card__cta" data-ref-share="${closedPromptAlbum.slug}">Share Toss →</button>
                <button style="font-size:11px;color:var(--twilight);" data-ref-dismiss="${closedPromptAlbum.slug}">Dismiss</button>
              </div>
             </div>`
          : ""
      }

      ${
        albums.length === 0
          ? `<div style="margin:18px;padding:24px;border-radius:16px;background:var(--card);border:1px solid var(--border);text-align:center;font-size:13px;color:var(--text-muted);">
              Nothing kept yet. Swipe left on photos to shortlist them.
             </div>`
          : albums
              .map((a) => {
                const kept = a.photos.filter((p) => p.is_kept);
                const isGrace = a.status === "grace_period";
                return `
                  <div class="vault-group ${isGrace ? "vault-group--grace" : ""}">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                      <div>
                        <div style="font-size:15px;font-weight:600;color:var(--text);">${escapeHtml(a.title)}</div>
                        <div style="font-size:11px;color:${isGrace ? "var(--ember)" : "var(--text-muted)"};font-weight:${isGrace ? "600" : "400"};">
                          ${isGrace ? "Deletes tonight at midnight" : `Closes in ${formatCountdown(a.seconds_remaining)}`}
                        </div>
                      </div>
                      <span style="font-size:11px;color:var(--text-muted);">${kept.length} kept</span>
                    </div>

                    ${
                      kept.length
                        ? `<div class="vault-thumbs">
                            ${kept
                              .slice(0, 4)
                              .map(
                                (p) => `
                              <div class="vault-thumb">
                                <img src="${p.url}" alt="" />
                              </div>`
                              )
                              .join("")}
                           </div>
                           <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                            <button class="secondary-cta" style="padding:8px;font-size:12px;" data-vault-download="${a.slug}">↓ Download all</button>
                            <button class="secondary-cta" style="padding:8px;font-size:12px;" data-vault-share="${a.slug}">↑ Share all</button>
                           </div>`
                        : `<div style="margin-top:8px;font-size:12px;color:var(--text-muted);">Closed · Nothing saved from this album.</div>`
                    }
                  </div>
                `;
              })
              .join("")
      }
    `;
  }

  function renderDiscoverTab() {
    return `
      <div class="home-header">
        <div>
          <div class="home-greeting">Phase 2 Preview · Happening nearby</div>
          <div class="home-title">Discover</div>
        </div>
      </div>

      <div style="margin:0 16px 12px;padding:14px;border-radius:14px;background:var(--grad-royal);color:var(--tan);">
        <div style="font-size:10px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:var(--ember);">0.4 km away · GPS Verified</div>
        <div style="font-family:var(--font-display);font-weight:900;font-size:18px;margin-top:4px;">Sunburn Arena Mumbai</div>
        <div style="font-size:12px;color:rgba(218,209,200,0.75);margin:4px 0 10px;">5,240 photos · 1,840 attendees inside 500m radius</div>
        <button class="album-card__cta" id="discover-open-b2b">Preview B2B Organiser View →</button>
      </div>

      <div style="margin:0 16px;padding:14px;border-radius:14px;background:var(--card);border:1px solid var(--border);">
        <div style="font-size:10px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:var(--text-muted);">Campus Pilot · Fall 2026</div>
        <div style="font-size:15px;font-weight:600;margin-top:4px;">CGC Parivartan</div>
        <div style="font-size:12px;color:var(--text-muted);margin:4px 0 10px;">~800 students · 3-day festival album</div>
        <button class="secondary-cta" style="padding:8px;font-size:12px;" data-open-album="cgc-parivartan-warmup">Open Warmup Album</button>
      </div>
    `;
  }

  function renderProfileTab(state) {
    const user = state.user;
    return `
      <div class="home-header">
        <div>
          <div class="home-greeting">Privacy-first account</div>
          <div class="home-title">${escapeHtml(user.display_name)}</div>
        </div>
      </div>

      <div style="margin:0 16px 14px;padding:14px;border-radius:14px;background:var(--card);border:1px solid var(--border);">
        <div style="font-size:11px;color:var(--text-muted);">Public handle (phone number is never shared)</div>
        <div style="font-family:var(--font-mono);font-size:15px;font-weight:600;color:var(--ember);margin-top:4px;">@${escapeHtml(user.username)}</div>
      </div>

      <div style="margin:0 16px 14px;padding:14px;border-radius:14px;background:var(--card);border:1px solid var(--border);">
        <div style="font-size:12px;font-weight:600;margin-bottom:10px;">Appearance</div>
        <div class="duration-pills" style="grid-template-columns:repeat(3,1fr);">
          ${["night", "day", "auto"]
            .map(
              (m) => `<button class="pill-btn ${themeMode === m ? "active" : ""}" data-set-theme="${m}">${m[0].toUpperCase() + m.slice(1)}</button>`
            )
            .join("")}
        </div>
      </div>

      <div style="margin:0 16px;">
        <button class="secondary-cta" id="replay-onboarding-btn">Replay OTP &amp; Handle Onboarding</button>
      </div>
    `;
  }

  function bindEvents() {
    // Push toast click
    const pushToast = container.querySelector("#push-toast");
    if (pushToast) {
      pushToast.onclick = (e) => {
        if (e.target.id === "push-close") {
          activePush = null;
          render();
          return;
        }
        const targetSlug = activePush.album_slug;
        activePush = null;
        openAlbum(targetSlug, { bypassMagicModal: true });
      };
    }

    // Bottom tabs
    container.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.onclick = () => {
        bottomTab = btn.getAttribute("data-tab");
        screen = "home";
        render();
      };
    });

    // Theme toggles
    const cycleBtn = container.querySelector("#cycle-theme-btn");
    if (cycleBtn) {
      cycleBtn.onclick = () => {
        themeMode = themeMode === "night" ? "day" : themeMode === "day" ? "auto" : "night";
        localStorage.setItem("toss_theme_mode", themeMode);
        render();
      };
    }
    container.querySelectorAll("[data-set-theme]").forEach((btn) => {
      btn.onclick = () => {
        themeMode = btn.getAttribute("data-set-theme");
        localStorage.setItem("toss_theme_mode", themeMode);
        render();
      };
    });

    // Splash & Auth
    const splashStart = container.querySelector("#splash-start");
    if (splashStart) splashStart.onclick = () => { screen = "auth_phone"; render(); };
    const splashSkip = container.querySelector("#splash-skip");
    if (splashSkip) splashSkip.onclick = () => { screen = "home"; render(); };
    const backSplash = container.querySelector("#auth-back-splash");
    if (backSplash) backSplash.onclick = () => { screen = "splash"; render(); };
    const backPhone = container.querySelector("#auth-back-phone");
    if (backPhone) backPhone.onclick = () => { screen = "auth_phone"; render(); };

    const sendOtp = container.querySelector("#send-otp-btn");
    if (sendOtp) {
      sendOtp.onclick = async () => {
        authPhone = container.querySelector("#auth-phone-input").value.trim();
        authError = "";
        try {
          await apiFetch("/api/auth/request-otp", {
            method: "POST",
            body: JSON.stringify({ phone: authPhone }),
          });
          otpAttempts = 0;
          screen = "auth_otp";
          render();
        } catch (err) {
          authError = err.message;
          render();
        }
      };
    }

    const verifyOtp = container.querySelector("#verify-otp-btn");
    if (verifyOtp) {
      verifyOtp.onclick = async () => {
        const otp = container.querySelector("#otp-single-input").value.trim();
        authError = "";
        try {
          const res = await apiFetch("/api/auth/verify-otp", {
            method: "POST",
            body: JSON.stringify({ otp, attempts: otpAttempts }),
          });
          suggestedUsername = res.suggested_username;
          screen = "auth_username";
          render();
        } catch (err) {
          otpAttempts++;
          authError = err.message;
          render();
        }
      };
    }

    const shuffleUname = container.querySelector("#shuffle-uname-btn");
    if (shuffleUname) {
      shuffleUname.onclick = async () => {
        const res = await apiFetch("/api/auth/shuffle-username", { method: "POST", body: "{}" });
        suggestedUsername = res.username;
        render();
      };
    }

    const saveUname = container.querySelector("#save-username-btn");
    if (saveUname) {
      saveUname.onclick = async () => {
        displayNameInput = container.querySelector("#auth-dname-input").value.trim() || "Aarav";
        suggestedUsername = container.querySelector("#auth-uname-input").value.trim();
        authError = "";
        try {
          await apiFetch("/api/auth/username", {
            method: "POST",
            body: JSON.stringify({ username: suggestedUsername, display_name: displayNameInput }),
          });
          await onRefreshState();
          screen = "home";
          bottomTab = "home";
          render();
        } catch (err) {
          authError = err.message;
          render();
        }
      };
    }

    const replayOnb = container.querySelector("#replay-onboarding-btn");
    if (replayOnb) replayOnb.onclick = () => startOnboarding();

    // Open album cards
    container.querySelectorAll("[data-open-album]").forEach((card) => {
      card.onclick = () => openAlbum(card.getAttribute("data-open-album"));
    });

    // Flush offline queue
    const flushBtn = container.querySelector("#flush-queue-btn");
    if (flushBtn) {
      flushBtn.onclick = async () => {
        const res = await flushOfflineQueue();
        onLog?.(`Synced ${res.flushed} offline queued photo(s)`);
        await onRefreshState();
      };
    }

    // Create Album
    const openCreate = container.querySelector("#open-create-btn") || container.querySelector("#empty-create-btn");
    if (openCreate) {
      openCreate.onclick = () => {
        createTitle = "";
        createDays = 3;
        invitedChips = [];
        inviteQuery = "";
        inviteResults = [];
        createShake = false;
        screen = "create";
        render();
      };
    }

    const createCancel = container.querySelector("#create-cancel");
    if (createCancel) createCancel.onclick = () => { screen = "home"; render(); };

    const createInput = container.querySelector("#create-title-input");
    if (createInput) {
      createInput.oninput = (e) => {
        createTitle = e.target.value;
      };
    }

    container.querySelectorAll("[data-suggest]").forEach((btn) => {
      btn.onclick = () => {
        createTitle = btn.getAttribute("data-suggest");
        render();
      };
    });

    container.querySelectorAll("[data-days]").forEach((btn) => {
      btn.onclick = () => {
        createDays = Number(btn.getAttribute("data-days"));
        render();
      };
    });

    const invSearch = container.querySelector("#invite-search-input");
    if (invSearch) {
      invSearch.oninput = async (e) => {
        inviteQuery = e.target.value;
        if (inviteQuery.trim().length >= 2) {
          const res = await apiFetch(`/api/users/search?q=${encodeURIComponent(inviteQuery.trim())}`);
          inviteResults = (res.users || []).filter((u) => !invitedChips.includes(u));
        } else {
          inviteResults = [];
        }
        render();
        const refocused = container.querySelector("#invite-search-input");
        if (refocused) {
          refocused.focus();
          refocused.setSelectionRange(inviteQuery.length, inviteQuery.length);
        }
      };
    }

    container.querySelectorAll("[data-add-chip]").forEach((btn) => {
      btn.onclick = () => {
        const u = btn.getAttribute("data-add-chip");
        if (invitedChips.length < 11 && !invitedChips.includes(u)) invitedChips.push(u);
        inviteQuery = "";
        inviteResults = [];
        render();
      };
    });

    container.querySelectorAll("[data-remove-chip]").forEach((btn) => {
      btn.onclick = () => {
        const u = btn.getAttribute("data-remove-chip");
        invitedChips = invitedChips.filter((x) => x !== u);
        render();
      };
    });

    const advBtn = container.querySelector("#toggle-adv-btn");
    if (advBtn) advBtn.onclick = () => { createAdvancedOpen = !createAdvancedOpen; render(); };
    const tOpen = container.querySelector("#toggle-open-access");
    if (tOpen) tOpen.onclick = () => { createOpenAccess = !createOpenAccess; render(); };
    const tUp = container.querySelector("#toggle-allow-upload");
    if (tUp) tUp.onclick = () => { createAllowUpload = !createAllowUpload; render(); };
    const tDown = container.querySelector("#toggle-allow-download");
    if (tDown) tDown.onclick = () => { createAllowDownload = !createAllowDownload; render(); };

    const submitCreate = container.querySelector("#submit-create-btn");
    if (submitCreate) {
      submitCreate.onclick = async () => {
        if (!createTitle.trim()) {
          createShake = true;
          render();
          setTimeout(() => { createShake = false; }, 400);
          return;
        }
        const res = await apiFetch("/api/albums", {
          method: "POST",
          body: JSON.stringify({
            title: createTitle.trim(),
            duration_days: createDays,
            open_access: createOpenAccess,
            allow_upload: createAllowUpload,
            allow_download: createAllowDownload,
            invited_usernames: invitedChips,
          }),
        });
        activeSlug = res.slug;
        onLog?.(`Created album "${createTitle.trim()}" (${createDays}d) -> ${res.slug}`);
        await onRefreshState();
        screen = "invite";
        render();
      };
    }

    // Invite card actions
    const invDone = container.querySelector("#invite-done-btn");
    if (invDone) invDone.onclick = () => { screen = "home"; render(); };
    const openNewAlb = container.querySelector("#open-new-album-btn");
    if (openNewAlb) openNewAlb.onclick = () => { screen = "album"; render(); };
    const openInGuest = container.querySelector("#open-in-guest-btn");
    if (openInGuest) openInGuest.onclick = () => onOpenGuestSlug?.(activeSlug);

    const shareWa = container.querySelector("#share-wa-btn");
    if (shareWa) {
      shareWa.onclick = async () => {
        const alb = getAlbum();
        const state = getState();
        const url = `${state.public_origin}/guest.html?slug=${encodeURIComponent(alb.slug)}`;
        try { await navigator.clipboard?.writeText(url); } catch {}
        const previewImg = alb.photos[0]?.url || "./seed_photos/goa_sunset.jpg";
        onShowModal(
          "WhatsApp Link Preview",
          `
          <div style="background:#0B141A;border-radius:14px;padding:12px;border:1px solid #202C33;margin-bottom:14px;">
            <div style="background:#1F2C34;border-radius:10px;overflow:hidden;border-left:3px solid #25D366;">
              <img src="${previewImg}" alt="OG preview" style="width:100%;height:140px;object-fit:cover;display:block;" />
              <div style="padding:10px 12px;">
                <div style="font-size:13px;font-weight:600;color:#E9EDEF;">${escapeHtml(alb.title)} — Toss</div>
                <div style="font-size:11px;color:#8696A0;margin-top:2px;">${alb.teaser_total_count} photos · closes in ${alb.duration_days} days · scan or tap to add yours</div>
                <div style="font-size:11px;color:#53BDEB;margin-top:4px;font-family:var(--font-mono);">${escapeHtml(url)}</div>
              </div>
            </div>
          </div>
          <div style="font-size:12px;color:var(--twilight);">Live Guest Web URL copied: <code style="color:var(--ember);">${escapeHtml(url)}</code></div>
        `
        );
      };
    }

    const saveCard = container.querySelector("#save-card-btn");
    if (saveCard) {
      saveCard.onclick = async () => {
        const alb = getAlbum();
        const state = getState();
        const url = `${state.public_origin}/guest.html?slug=${encodeURIComponent(alb.slug)}`;
        const qrSvg = renderQrSvg(url);
        const pngUrl = await renderInviteCardPng(alb, qrSvg, `toss.in/${alb.slug}`);
        downloadCleanPhoto(pngUrl, `${alb.slug}-invite.png`);
        onLog?.(`Exported invite card PNG for ${alb.slug}`);
      };
    }

    // Album view actions
    const albBack = container.querySelector("#album-back-home");
    if (albBack) albBack.onclick = () => { screen = "home"; render(); };
    const albQr = container.querySelector("#album-qr-btn");
    if (albQr) albQr.onclick = () => { screen = "invite"; render(); };
    const toCard = container.querySelector("#switch-to-card-btn");
    if (toCard) toCard.onclick = () => { swipeIndex = 0; swipeActionMode = false; screen = "swipe"; render(); };
    const toKeep = container.querySelector("#open-keep-mode-btn");
    if (toKeep) toKeep.onclick = () => { screen = "keep"; render(); };
    const toRevFromAlb = container.querySelector("#open-review-from-album");
    if (toRevFromAlb) toRevFromAlb.onclick = () => { reviewDeselected.clear(); screen = "review"; render(); };

    container.querySelectorAll("[data-filter]").forEach((btn) => {
      btn.onclick = () => {
        albumFilter = btn.getAttribute("data-filter");
        render();
      };
    });

    container.querySelectorAll("[data-toggle-keep]").forEach((btn) => {
      btn.onclick = async (e) => {
        e.stopPropagation();
        await toggleKeep(btn.getAttribute("data-toggle-keep"));
      };
    });

    container.querySelectorAll(".grid-cell").forEach((cell) => {
      cell.onclick = () => {
        const pid = cell.getAttribute("data-photo-id");
        const alb = getAlbum();
        const idx = alb?.photos.findIndex((p) => p.id === pid) ?? 0;
        swipeIndex = Math.max(0, idx);
        swipeActionMode = false;
        screen = "swipe";
        render();
      };
    });

    const nativeUp = container.querySelector("#native-upload-input");
    if (nativeUp) {
      nativeUp.onchange = async (e) => {
        const files = Array.from(e.target.files || []);
        for (const file of files) {
          const valid = await validateMagicBytes(file);
          if (!valid) {
            onShowModal("Unsupported File", `<p style="font-size:13px;color:var(--twilight);">That file type isn't supported — photos only. (${escapeHtml(file.name)})</p>`);
            continue;
          }
          const dataUrl = await readFileAsDataUrl(file);
          const payload = {
            filename: file.name,
            data_url: dataUrl,
            source: "native",
            uploader_name: getState()?.user?.display_name || "Aarav",
          };
          if (isOffline()) {
            const count = enqueueOfflineUpload({ album_slug: activeSlug, payload });
            onLog?.(`Offline mode ON: queued ${file.name} (${count} in queue)`);
          } else {
            await apiFetch(`/api/albums/${encodeURIComponent(activeSlug)}/photos`, {
              method: "POST",
              body: JSON.stringify(payload),
            });
          }
        }
        await onRefreshState();
      };
    }

    // Card Swipe bindings
    if (screen === "swipe") bindSwipeEvents();

    // Keep grid bindings
    const keepBack = container.querySelector("#keep-back-album");
    if (keepBack) keepBack.onclick = () => { screen = "album"; render(); };
    const keepDone = container.querySelector("#keep-done-btn");
    if (keepDone) keepDone.onclick = () => { reviewDeselected.clear(); screen = "review"; render(); };
    container.querySelectorAll("[data-keep-cell]").forEach((cell) => {
      cell.onclick = async () => {
        await toggleKeep(cell.getAttribute("data-keep-cell"));
      };
    });

    // Review bindings
    const revBack = container.querySelector("#review-back-album");
    if (revBack) revBack.onclick = () => { screen = "album"; render(); };
    container.querySelectorAll("[data-review-toggle]").forEach((cell) => {
      cell.onclick = () => {
        const pid = cell.getAttribute("data-review-toggle");
        if (reviewDeselected.has(pid)) reviewDeselected.delete(pid);
        else reviewDeselected.add(pid);
        render();
      };
    });
    const revToggleAll = container.querySelector("#review-toggle-all");
    if (revToggleAll) {
      revToggleAll.onclick = () => {
        const alb = getAlbum();
        const kept = (alb?.photos || []).filter((p) => p.is_kept);
        if (reviewDeselected.size === 0) kept.forEach((p) => reviewDeselected.add(p.id));
        else reviewDeselected.clear();
        render();
      };
    }
    const expPhone = container.querySelector("#export-phone-btn");
    if (expPhone) {
      expPhone.onclick = async () => {
        const alb = getAlbum();
        const selected = (alb?.photos || []).filter((p) => p.is_kept && !reviewDeselected.has(p.id));
        if (!selected.length) return;
        exportProgress = { done: 0, total: selected.length };
        render();
        for (const p of selected) {
          exportProgress.done++;
          render();
          await new Promise((r) => setTimeout(r, 180));
        }
        downloadCleanPhoto(selected[0].url, `${alb.slug}-kept-1.jpg`);
        exportProgress = null;
        render();
        onLog?.(`Exported ${selected.length} clean full-res photo(s) (no watermark)`);
      };
    }
    const expDrive = container.querySelector("#export-drive-btn");
    if (expDrive) {
      expDrive.onclick = () => {
        onShowModal(
          "Google Drive Export",
          `<p style="font-size:13px;color:var(--twilight);line-height:1.6;">Google Drive folder export is planned for Toss v1.1 (per <code>CHANGELOG.md</code>). Use <strong>Save to phone</strong> for clean full-resolution downloads today.</p>`
        );
      };
    }

    // Magic hour screen
    const magBack = container.querySelector("#magic-back-home");
    if (magBack) magBack.onclick = () => { screen = "home"; render(); };
    const magPick = container.querySelector("#magic-pick-btn");
    if (magPick) magPick.onclick = () => { swipeIndex = 0; swipeActionMode = false; screen = "swipe"; render(); };
    const magGrid = container.querySelector("#magic-grid-btn");
    if (magGrid) magGrid.onclick = () => { screen = "album"; render(); };

    // Vault & Discover
    container.querySelectorAll("[data-vault-download]").forEach((btn) => {
      btn.onclick = () => {
        const slug = btn.getAttribute("data-vault-download");
        const alb = getAlbum(slug);
        const kept = (alb?.photos || []).filter((p) => p.is_kept);
        if (kept[0]) downloadCleanPhoto(kept[0].url, `${slug}-kept.jpg`);
        onLog?.(`Downloaded ${kept.length} clean photo(s) from ${slug}`);
      };
    });
    container.querySelectorAll("[data-vault-share]").forEach((btn) => {
      btn.onclick = async () => {
        const slug = btn.getAttribute("data-vault-share");
        const alb = getAlbum(slug);
        const kept = (alb?.photos || []).filter((p) => p.is_kept);
        if (kept[0]) await openSharePreview(kept[0]);
      };
    });
    container.querySelectorAll("[data-ref-share]").forEach((btn) => {
      btn.onclick = async () => {
        const slug = btn.getAttribute("data-ref-share");
        await apiFetch(`/api/albums/${encodeURIComponent(slug)}/referral-ack`, { method: "POST", body: "{}" });
        onShowModal("Referral Ready", `<p style="font-size:13px;color:var(--twilight);">Share link copied: <code>toss.in/invite</code> — your next event album unlocks free.</p>`);
        await onRefreshState();
      };
    });
    container.querySelectorAll("[data-ref-dismiss]").forEach((btn) => {
      btn.onclick = async () => {
        const slug = btn.getAttribute("data-ref-dismiss");
        await apiFetch(`/api/albums/${encodeURIComponent(slug)}/referral-ack`, { method: "POST", body: "{}" });
        await onRefreshState();
      };
    });

    const discB2B = container.querySelector("#discover-open-b2b");
    if (discB2B) {
      discB2B.onclick = () => {
        document.querySelector('[data-studio-mode="b2b"]')?.click();
      };
    }
  }

  function bindSwipeEvents() {
    const alb = getAlbum();
    const p = alb?.photos?.[swipeIndex];
    if (!p) return;

    const back = container.querySelector("#swipe-back-btn");
    if (back) back.onclick = () => { screen = "album"; render(); };
    const doneRev = container.querySelector("#swipe-done-review");
    if (doneRev) doneRev.onclick = () => { reviewDeselected.clear(); screen = "review"; render(); };

    const doKeep = async () => {
      if (!p.is_kept) {
        await toggleKeep(p.id, true);
        showPlusOne = true;
        render();
        setTimeout(() => { showPlusOne = false; }, 750);
      }
      advancePhoto(1);
    };

    const doLeave = () => {
      advancePhoto(1);
    };

    const advancePhoto = (delta) => {
      const total = alb.photos.length;
      const next = swipeIndex + delta;
      if (next >= total) {
        endBounceCount++;
        if (endBounceCount === 1 || endBounceCount === 7) {
          endBounceMsg = "That's all for now";
          render();
          setTimeout(() => { endBounceMsg = ""; render(); }, 1800);
        }
        return;
      }
      if (next < 0) return;
      swipeIndex = next;
      swipeActionMode = false;
      render();
    };

    container.querySelector("#btn-swipe-keep")?.addEventListener("click", doKeep);
    container.querySelector("#btn-swipe-leave")?.addEventListener("click", doLeave);
    container.querySelector("#btn-swipe-next")?.addEventListener("click", () => advancePhoto(1));
    container.querySelector("#btn-swipe-prev")?.addEventListener("click", () => advancePhoto(-1));

    const overlay = container.querySelector("#swipe-overlay-bg");
    if (overlay) {
      overlay.onclick = (e) => {
        if (e.target === overlay) {
          swipeActionMode = false;
          render();
        }
      };
    }

    container.querySelector("#card-act-keep")?.addEventListener("click", async (e) => {
      e.stopPropagation();
      await toggleKeep(p.id);
    });
    container.querySelector("#card-act-save")?.addEventListener("click", (e) => {
      e.stopPropagation();
      downloadCleanPhoto(p.url, p.filename || "toss-photo.jpg");
      onLog?.(`Saved clean full-res photo ${p.filename}`);
    });
    container.querySelector("#card-act-share")?.addEventListener("click", async (e) => {
      e.stopPropagation();
      await openSharePreview(p);
    });

    // Pointer swipe / tap physics
    const card = container.querySelector("#active-swipe-card");
    if (card && !swipeActionMode) {
      let startX = 0;
      let startY = 0;
      let dx = 0;
      let dy = 0;
      let dragging = false;

      card.onpointerdown = (e) => {
        startX = e.clientX;
        startY = e.clientY;
        dx = 0;
        dy = 0;
        dragging = true;
        card.classList.add("dragging");
        card.setPointerCapture(e.pointerId);
      };

      card.onpointermove = (e) => {
        if (!dragging) return;
        dx = e.clientX - startX;
        dy = e.clientY - startY;
        const rot = dx * 0.04;
        card.style.transform = `translate(${dx}px, ${dy * 0.4}px) rotate(${rot}deg)`;
        const keepBadge = card.querySelector("#badge-keep");
        const leaveBadge = card.querySelector("#badge-leave");
        if (keepBadge) keepBadge.style.opacity = dx < -25 ? Math.min(1, Math.abs(dx) / 90) : 0;
        if (leaveBadge) leaveBadge.style.opacity = dx > 25 ? Math.min(1, dx / 90) : 0;
      };

      card.onpointerup = async () => {
        if (!dragging) return;
        dragging = false;
        card.classList.remove("dragging");
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) {
          swipeActionMode = true;
          render();
          return;
        }
        if (dx < -70) {
          await doKeep();
        } else if (dx > 70) {
          doLeave();
        } else if (dy < -60) {
          advancePhoto(1);
        } else if (dy > 60) {
          advancePhoto(-1);
        } else {
          card.style.transform = "";
          const kb = card.querySelector("#badge-keep");
          const lb = card.querySelector("#badge-leave");
          if (kb) kb.style.opacity = 0;
          if (lb) lb.style.opacity = 0;
        }
      };
    }
  }

  async function toggleKeep(photoId, forceKeep = null) {
    const alb = getAlbum();
    const photo = alb?.photos.find((x) => x.id === photoId);
    const shouldKeep = forceKeep !== null ? forceKeep : !photo?.is_kept;
    try {
      await apiFetch(`/api/photos/${encodeURIComponent(photoId)}/keep`, {
        method: shouldKeep ? "POST" : "DELETE",
        body: shouldKeep ? "{}" : undefined,
      });
      await onRefreshState();
    } catch (err) {
      onShowModal("Album Closed", `<p style="font-size:13px;color:var(--twilight);">${escapeHtml(err.message)}</p>`);
    }
  }

  async function openSharePreview(photo) {
    const dataUrl = await renderWatermarkedDataUrl(photo.url, "shared on toss");
    onShowModal(
      "Share with Toss Watermark",
      `
      <img src="${dataUrl}" alt="Watermarked share preview" style="width:100%;max-height:340px;object-fit:contain;border-radius:12px;margin-bottom:12px;background:#090920;" />
      <p style="font-size:12px;color:var(--twilight);margin-bottom:12px;">Client-side Canvas composite with the <code>shared on toss</code> footer strip. Saved phone downloads stay watermark-free.</p>
      <button class="primary-cta" id="dl-watermarked-btn" style="padding:11px;font-size:13px;">Download Watermarked Share Image</button>
    `
    );
    document.getElementById("dl-watermarked-btn")?.addEventListener("click", () => {
      downloadCleanPhoto(dataUrl, `toss-share-${photo.id}.jpg`);
    });
  }

  function tickTimers() {
    const state = getState();
    if (!state) return;
    const now = Date.now() / 1000;
    const drift = now - state.server_time;
    container.querySelectorAll("[data-countdown-slug]").forEach((el) => {
      const slug = el.getAttribute("data-countdown-slug");
      const alb = getAlbum(slug);
      if (!alb || alb.status === "grace_period" || alb.status === "purged") return;
      const rem = Math.max(0, Math.round(alb.seconds_remaining - drift));
      el.textContent = formatCountdown(rem);
    });
    const magicBox = container.querySelector("[data-magic-slug]");
    if (magicBox) {
      const alb = getAlbum(magicBox.getAttribute("data-magic-slug"));
      if (alb) {
        const rem = Math.max(0, Math.round(alb.seconds_remaining - drift));
        const parts = formatCountdown(rem, "parts");
        magicBox.querySelector("[data-magic-hrs]").textContent = parts.hrs;
        magicBox.querySelector("[data-magic-min]").textContent = parts.min;
        magicBox.querySelector("[data-magic-sec]").textContent = parts.sec;
      }
    }
  }

  return {
    render,
    tickTimers,
    openAlbum,
    startOnboarding,
    pushNotificationToast,
    setActiveSlug: (s) => { activeSlug = s; },
  };
}

function escapeHtml(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
