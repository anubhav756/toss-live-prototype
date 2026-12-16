// Phase 2 Preview — B2B Organiser Dashboard (Persona 3: Ziro Media Concerts · Sunburn Arena Mumbai)
import { apiFetch } from "./api.js";

export function createB2BController({ container, getState, onRefreshState, onShowModal, onLog }) {
  function render() {
    const state = getState();
    const b2b = state?.b2b || {};
    const s = b2b.settings || {
      event_name: "Sunburn Arena Mumbai",
      venue_name: "Jio World Garden, BKC Mumbai",
      radius_m: 500,
      watermark_text: "Sunburn Arena Mumbai · Toss",
      sponsored_cta: "Get early-bird tickets for our next gig",
      moderation_enabled: 1,
    };
    const queue = b2b.queue || [];
    const approvedCount = queue.filter((q) => q.decision === "approved").length;
    const pendingCount = queue.filter((q) => q.decision === "pending").length;

    container.innerHTML = `
      <div class="b2b-shell">
        <div class="b2b-banner">
          <div>
            <div class="b2b-banner__tag">Phase 2 Preview · B2B Organiser Portal</div>
            <div class="b2b-banner__title">${escapeHtml(s.event_name)}</div>
            <div class="b2b-banner__sub">${escapeHtml(s.venue_name)} · 1-Day Public Event · ${s.radius_m}m GPS Geofence Active</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="studio-btn" id="b2b-led-btn">Preview Stage LED QR</button>
            <button class="studio-btn studio-btn--ember" id="b2b-export-btn">Export Approved ZIP (5,240)</button>
          </div>
        </div>

        <div class="b2b-stats-row">
          <div class="b2b-stat-card">
            <div class="b2b-stat-label">Guest uploads</div>
            <div class="b2b-stat-val">5,240</div>
          </div>
          <div class="b2b-stat-card">
            <div class="b2b-stat-label">Active festival attendees</div>
            <div class="b2b-stat-val">1,840</div>
          </div>
          <div class="b2b-stat-card">
            <div class="b2b-stat-label">AI clean pass rate</div>
            <div class="b2b-stat-val" style="color:var(--pass);">98.4%</div>
          </div>
          <div class="b2b-stat-card">
            <div class="b2b-stat-label">Quarantine queue</div>
            <div class="b2b-stat-val" style="color:var(--ember);">${pendingCount} pending</div>
          </div>
        </div>

        <div class="b2b-grid-2">
          <div class="b2b-panel">
            <h3>AI Moderation Quarantine &amp; GPS Gate</h3>
            <p class="sub">Real-time filter catches out-of-radius uploads and duplicate black frames before public wall display. ${approvedCount} approved in sample.</p>
            <div>
              ${queue
                .map(
                  (item) => `
                  <div class="mod-item">
                    <img src="./seed_photos/${escapeHtml(item.seed_source)}" alt="Queue thumbnail" />
                    <div class="mod-item__info">
                      <div class="mod-item__handle">${escapeHtml(item.uploader_handle)} · ${item.captured_at}</div>
                      <div class="mod-item__meta">
                        ${item.distance_m <= s.radius_m ? `✓ ${item.distance_m}m inside venue` : `⚠ ${item.distance_m}m (outside ${s.radius_m}m)`}
                        · ${escapeHtml(item.ai_flag)} (${item.confidence}%)
                      </div>
                    </div>
                    <div class="mod-item__actions">
                      <button class="mod-btn approve ${item.decision === "approved" ? "active-approve" : ""}" data-mod-id="${item.id}" data-decision="approved">Approve</button>
                      <button class="mod-btn reject ${item.decision === "rejected" ? "active-reject" : ""}" data-mod-id="${item.id}" data-decision="rejected">Reject</button>
                    </div>
                  </div>
                `
                )
                .join("")}
            </div>
          </div>

          <div style="display:flex;flex-direction:column;gap:16px;">
            <div class="b2b-panel">
              <h3>${s.radius_m}m GPS Geofence · BKC Venue</h3>
              <p class="sub">Only guests inside the stadium boundary can post directly to the mainstage feed.</p>
              <div class="geofence-map">
                <svg viewBox="0 0 400 220" width="100%" height="100%" aria-label="Venue GPS geofence map">
                  <rect width="400" height="220" fill="#090C20"/>
                  <circle cx="200" cy="110" r="82" fill="rgba(34, 51, 130, 0.25)" stroke="#C4793A" stroke-width="1.5" stroke-dasharray="5 4"/>
                  <circle cx="200" cy="110" r="24" fill="rgba(196, 121, 58, 0.25)" stroke="#DAD1C8" stroke-width="1"/>
                  <text x="200" y="114" fill="#DAD1C8" font-size="10" font-weight="600" text-anchor="middle">MAINSTAGE</text>
                  <circle cx="175" cy="95" r="4" fill="#22C55E"/>
                  <circle cx="222" cy="132" r="4" fill="#22C55E"/>
                  <circle cx="236" cy="86" r="4" fill="#22C55E"/>
                  <circle cx="158" cy="136" r="4" fill="#22C55E"/>
                  <circle cx="342" cy="48" r="5" fill="#EF4444"/>
                  <text x="342" y="65" fill="#FCA5A5" font-size="9" text-anchor="middle">1.8km Blocked</text>
                  <text x="200" y="206" fill="#7885B5" font-size="10" text-anchor="middle">${s.radius_m}m Geofence Boundary · Lat 19.0658, Lng 72.8648</text>
                </svg>
              </div>
            </div>

            <div class="b2b-panel">
              <h3>Branded Watermark &amp; Ticket Funnel</h3>
              <p class="sub">Applied automatically on guest downloads and post-upload web screens.</p>
              <div class="b2b-field">
                <label>Geofence Radius (meters)</label>
                <input id="b2b-radius" type="number" min="100" max="5000" value="${s.radius_m}" />
              </div>
              <div class="b2b-field">
                <label>Custom Download Watermark</label>
                <input id="b2b-wm" type="text" value="${escapeHtml(s.watermark_text)}" />
              </div>
              <div class="b2b-field">
                <label>Sponsored Web CTA Banner</label>
                <input id="b2b-cta" type="text" value="${escapeHtml(s.sponsored_cta)}" />
              </div>
              <button class="studio-btn studio-btn--ember" id="b2b-save-btn" style="width:100%;">Save Organiser Settings</button>
            </div>
          </div>
        </div>
      </div>
    `;

    container.querySelectorAll("[data-mod-id]").forEach((btn) => {
      btn.onclick = async () => {
        const id = btn.getAttribute("data-mod-id");
        const decision = btn.getAttribute("data-decision");
        await apiFetch("/api/b2b/moderate", {
          method: "POST",
          body: JSON.stringify({ id, decision }),
        });
        onLog?.(`B2B item ${id} marked ${decision}`);
        await onRefreshState();
      };
    });

    const saveBtn = container.querySelector("#b2b-save-btn");
    if (saveBtn) {
      saveBtn.onclick = async () => {
        await apiFetch("/api/b2b/settings", {
          method: "POST",
          body: JSON.stringify({
            radius_m: Number(container.querySelector("#b2b-radius").value || 500),
            watermark_text: container.querySelector("#b2b-wm").value,
            sponsored_cta: container.querySelector("#b2b-cta").value,
            moderation_enabled: true,
          }),
        });
        onLog?.("Updated B2B geofence & branding settings");
        await onRefreshState();
      };
    }

    const exportBtn = container.querySelector("#b2b-export-btn");
    if (exportBtn) {
      exportBtn.onclick = () => {
        onShowModal(
          "Bulk High-Res ZIP Ready",
          `
          <p style="font-size:13px;color:var(--twilight);line-height:1.6;margin-bottom:14px;">
            Compiled <strong>5,240</strong> approved full-resolution photos from <strong>${escapeHtml(s.event_name)}</strong> into structured creator folders.
          </p>
          <div style="background:var(--night-bg);border:1px solid var(--night-border);border-radius:10px;padding:12px;font-family:var(--font-mono);font-size:12px;line-height:1.8;margin-bottom:14px;">
            sunburn-mumbai-export.zip (18.4 GB)<br/>
            ├── mainstage-20h-22h/ (3,120 photos)<br/>
            ├── vip-pit-candids/ (1,480 photos)<br/>
            └── aftermovie-highlights/ (640 photos)
          </div>
          <div style="font-size:12px;color:var(--ember);">Watermark active: "${escapeHtml(s.watermark_text)}"</div>
        `
        );
      };
    }

    const ledBtn = container.querySelector("#b2b-led-btn");
    if (ledBtn) {
      ledBtn.onclick = () => {
        onShowModal(
          "Mainstage LED Screen Card",
          `
          <div style="background:var(--grad-royal);border-radius:14px;padding:20px;text-align:center;border:1px solid var(--night-border);">
            <div style="font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:var(--ember);margin-bottom:6px;">Scan from anywhere inside ${s.radius_m}m</div>
            <div style="font-family:var(--font-display);font-weight:900;font-size:24px;margin-bottom:8px;">${escapeHtml(s.event_name)}</div>
            <div style="font-size:12px;color:rgba(218,209,200,0.8);margin-bottom:12px;">Sponsored prompt: ${escapeHtml(s.sponsored_cta)}</div>
            <div style="font-family:var(--font-mono);font-size:12px;background:rgba(9,9,32,0.5);padding:6px 12px;border-radius:999px;display:inline-block;">toss.in/sunburn-mumbai</div>
          </div>
        `
        );
      };
    }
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
