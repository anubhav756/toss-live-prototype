// Browser-only IndexedDB + BroadcastChannel backend for Toss Interactive Prototype
// Mirrors the full REST API surface locally with zero server or paid hosting needed.

const DB_NAME = "toss_prototype_v1";
const STORE_NAME = "kv";
const STATE_KEY = "state";
const GUEST_TOKEN_KEY = "toss_guest_token_v1";
const SYNC_CHANNEL_NAME = "toss_prototype_sync";

const syncChannel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(SYNC_CHANNEL_NAME) : null;

export const ADJECTIVES = [
  "solar", "cosmic", "vivid", "neon", "golden", "electric", "lucid",
  "swift", "bright", "calm", "bold", "sharp", "cool", "fresh",
  "glowing", "hazy", "indie", "jazzy", "kind", "lively", "mystic",
  "nifty", "open", "prime", "quiet", "rapid", "serene", "trendy",
  "urban", "vibrant", "wild", "zesty", "azure", "blaze", "cherry",
  "dapper", "epic", "funky", "groovy", "happy", "iconic", "joyful",
  "keen", "lunar", "mellow", "noble", "optic", "quirky", "radiant",
  "silky", "tidal", "ultra", "velvet", "witty", "youthful", "zeal",
  "amber", "brisk", "crisp", "dreamy", "elite",
];

export const NOUNS = [
  "toast", "spark", "drift", "flash", "grove", "haven", "isle",
  "jade", "kite", "lens", "moss", "nova", "opal", "pixel",
  "quest", "rift", "stone", "tide", "vibe", "wave", "bloom",
  "chord", "dusk", "echo", "frost", "glow", "haze", "ink",
  "jazz", "knack", "lace", "mint", "nest", "orbit", "peak",
  "quartz", "rain", "soul", "theme", "void", "wren", "yarn",
  "zen", "arc", "bay", "cave", "dune", "eve", "fan",
  "gem", "hub", "ion", "jet", "key", "loft", "muse",
  "node", "oak", "pin", "rune", "sky", "toss",
];

const TAKEN_USERNAMES = new Set(["aarav", "rahul_vibe_1024", "priya_lens_2048", "admin", "toss"]);

const SEED_SAMPLE_USERS = [
  "rahul_vibe_1024", "meera_glow_3312", "kabir_drift_9014",
  "rhea_spark_5518", "dev_nova_7721", "ananya_bloom_4420",
  "vikram_tide_6180", "simran_opal_2931", "tara_echo_8415",
];

function randomHex(len = 8) {
  const chars = "0123456789abcdef";
  let out = "";
  for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function randomUsername() {
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
  const digits = 1000 + Math.floor(Math.random() * 9000);
  return `${adj}_${noun}_${digits}`;
}

function slugify(title) {
  const clean = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const prefix = (clean.slice(0, 16) || "album").replace(/^-+|-+$/g, "");
  return `${prefix}-${randomHex(4)}`;
}

export function getGuestToken() {
  let tok = localStorage.getItem(GUEST_TOKEN_KEY) || "";
  if (!tok) {
    tok = `gs_${randomHex(12)}`;
    localStorage.setItem(GUEST_TOKEN_KEY, tok);
  }
  return tok;
}

export function resolvePublicOrigin() {
  try {
    return new URL(".", window.location.href).href.replace(/\/$/, "");
  } catch {
    return window.location.origin;
  }
}

export function onSyncBroadcast(cb) {
  if (!syncChannel) return () => {};
  const handler = () => cb();
  syncChannel.addEventListener("message", handler);
  return () => syncChannel.removeEventListener("message", handler);
}

function notifySync() {
  try {
    syncChannel?.postMessage({ type: "updated", ts: Date.now() });
  } catch {}
}

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).get(key);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(key, val) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const req = tx.objectStore(STORE_NAME).put(val, key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function createSeedState() {
  const now = Date.now() / 1000;
  const userId = "user_aarav";
  return {
    user: {
      id: userId,
      display_name: "Aarav",
      username: "solar_tide_4821",
    },
    albums: [
      {
        id: "alb_goa",
        slug: "goa-offsite-26",
        title: "Goa Offsite 2026",
        subtitle: "North Goa · 8 friends",
        duration_days: 3,
        created_at: now - 66 * 3600,
        expires_at: now + (5 * 3600 + 42 * 60 + 18),
        grace_period_ends_at: null,
        status: "active",
        open_access: true,
        allow_upload: true,
        allow_download: true,
        social_signal: "14 people picking theirs",
        recent_activity: "Rahul added 12 photos · 2h ago",
        teaser_total_count: 847,
        member_count: 8,
        member_cap: 12,
        is_pilot: false,
        invited_usernames: ["rahul_vibe_1024", "meera_glow_3312", "kabir_drift_9014", "rhea_spark_5518"],
        encryption_key_id: "kv_key_goa-offsite-26",
        referral_shown: false,
        creator_id: userId,
      },
      {
        id: "alb_udaipur",
        slug: "neha-kabir-udaipur",
        title: "Neha & Kabir · Udaipur",
        subtitle: "Wedding · Udaipur",
        duration_days: 7,
        created_at: now - 6 * 3600,
        expires_at: now + (6 * 86400 + 18 * 3600),
        grace_period_ends_at: null,
        status: "active",
        open_access: true,
        allow_upload: true,
        allow_download: true,
        social_signal: "280 guests inside",
        recent_activity: "Ananya added 18 photos · 1h ago",
        teaser_total_count: 456,
        member_count: 280,
        member_cap: 500,
        is_pilot: true,
        invited_usernames: ["ananya_bloom_4420", "vikram_tide_6180"],
        encryption_key_id: "kv_key_neha-kabir-udaipur",
        referral_shown: false,
        creator_id: userId,
      },
      {
        id: "alb_ziro",
        slug: "ziro-fest-26",
        title: "Ziro Fest Recap",
        subtitle: "Arunachal · Indie weekend",
        duration_days: 3,
        created_at: now - 20 * 3600,
        expires_at: now + (2 * 86400 + 4 * 3600),
        grace_period_ends_at: null,
        status: "active",
        open_access: true,
        allow_upload: true,
        allow_download: true,
        social_signal: "8 people uploaded",
        recent_activity: "Tara added 6 photos · 4h ago",
        teaser_total_count: 312,
        member_count: 8,
        member_cap: 12,
        is_pilot: false,
        invited_usernames: ["tara_echo_8415"],
        encryption_key_id: "kv_key_ziro-fest-26",
        referral_shown: false,
        creator_id: userId,
      },
      {
        id: "alb_parivartan",
        slug: "cgc-parivartan-warmup",
        title: "CGC Parivartan Warmup",
        subtitle: "Chandigarh · Campus fest",
        duration_days: 1,
        created_at: now - 30 * 3600,
        expires_at: now - 4 * 3600,
        grace_period_ends_at: now + 14 * 3600,
        status: "grace_period",
        open_access: true,
        allow_upload: true,
        allow_download: true,
        social_signal: "Closed · 2 saved",
        recent_activity: "Deletes tonight at midnight",
        teaser_total_count: 194,
        member_count: 12,
        member_cap: 500,
        is_pilot: true,
        invited_usernames: [],
        encryption_key_id: "kv_key_cgc-parivartan-warmup",
        referral_shown: false,
        creator_id: userId,
      },
    ],
    photos: [
      { id: "p_goa_1", album_id: "alb_goa", album_slug: "goa-offsite-26", filename: "goa_sunset.jpg", url: "./seed_photos/goa_sunset.jpg", seed_source: "./seed_photos/goa_sunset.jpg", uploader_name: "Rahul", guest_token: null, is_mine: false, status: "active", created_at: now - 7200 },
      { id: "p_goa_2", album_id: "alb_goa", album_slug: "goa-offsite-26", filename: "goa_dinner.jpg", url: "./seed_photos/goa_dinner.jpg", seed_source: "./seed_photos/goa_dinner.jpg", uploader_name: "Meera", guest_token: null, is_mine: false, status: "active", created_at: now - 10800 },
      { id: "p_goa_3", album_id: "alb_goa", album_slug: "goa-offsite-26", filename: "goa_scooters.jpg", url: "./seed_photos/goa_scooters.jpg", seed_source: "./seed_photos/goa_scooters.jpg", uploader_name: "Kabir", guest_token: null, is_mine: false, status: "active", created_at: now - 18000 },
      { id: "p_goa_4", album_id: "alb_goa", album_slug: "goa-offsite-26", filename: "goa_pool.jpg", url: "./seed_photos/goa_pool.jpg", seed_source: "./seed_photos/goa_pool.jpg", uploader_name: "Aarav", guest_token: null, is_mine: true, status: "active", created_at: now - 36000 },
      { id: "p_goa_5", album_id: "alb_goa", album_slug: "goa-offsite-26", filename: "goa_bonfire.jpg", url: "./seed_photos/goa_bonfire.jpg", seed_source: "./seed_photos/goa_bonfire.jpg", uploader_name: "Rhea", guest_token: null, is_mine: false, status: "active", created_at: now - 52000 },
      { id: "p_goa_6", album_id: "alb_goa", album_slug: "goa-offsite-26", filename: "goa_fort.jpg", url: "./seed_photos/goa_fort.jpg", seed_source: "./seed_photos/goa_fort.jpg", uploader_name: "Dev", guest_token: null, is_mine: false, status: "active", created_at: now - 72000 },

      { id: "p_ud_1", album_id: "alb_udaipur", album_slug: "neha-kabir-udaipur", filename: "udaipur_sangeet.jpg", url: "./seed_photos/udaipur_sangeet.jpg", seed_source: "./seed_photos/udaipur_sangeet.jpg", uploader_name: "Ananya", guest_token: null, is_mine: false, status: "active", created_at: now - 3600 },
      { id: "p_ud_2", album_id: "alb_udaipur", album_slug: "neha-kabir-udaipur", filename: "udaipur_mandap.jpg", url: "./seed_photos/udaipur_mandap.jpg", seed_source: "./seed_photos/udaipur_mandap.jpg", uploader_name: "Vikram", guest_token: null, is_mine: false, status: "active", created_at: now - 7400 },
      { id: "p_ud_3", album_id: "alb_udaipur", album_slug: "neha-kabir-udaipur", filename: "udaipur_baraat.jpg", url: "./seed_photos/udaipur_baraat.jpg", seed_source: "./seed_photos/udaipur_baraat.jpg", uploader_name: "Rohan", guest_token: null, is_mine: false, status: "active", created_at: now - 11200 },
      { id: "p_ud_4", album_id: "alb_udaipur", album_slug: "neha-kabir-udaipur", filename: "udaipur_toast.jpg", url: "./seed_photos/udaipur_toast.jpg", seed_source: "./seed_photos/udaipur_toast.jpg", uploader_name: "Simran", guest_token: null, is_mine: false, status: "active", created_at: now - 14800 },

      { id: "p_ziro_1", album_id: "alb_ziro", album_slug: "ziro-fest-26", filename: "ziro_stage.jpg", url: "./seed_photos/ziro_stage.jpg", seed_source: "./seed_photos/ziro_stage.jpg", uploader_name: "Tara", guest_token: null, is_mine: false, status: "active", created_at: now - 14400 },
      { id: "p_ziro_2", album_id: "alb_ziro", album_slug: "ziro-fest-26", filename: "sunburn_crowd.jpg", url: "./seed_photos/sunburn_crowd.jpg", seed_source: "./seed_photos/sunburn_crowd.jpg", uploader_name: "Arjun", guest_token: null, is_mine: false, status: "active", created_at: now - 21600 },

      { id: "p_par_1", album_id: "alb_parivartan", album_slug: "cgc-parivartan-warmup", filename: "ziro_stage.jpg", url: "./seed_photos/ziro_stage.jpg", seed_source: "./seed_photos/ziro_stage.jpg", uploader_name: "Aarav", guest_token: null, is_mine: true, status: "active", created_at: now - 86400 },
      { id: "p_par_2", album_id: "alb_parivartan", album_slug: "cgc-parivartan-warmup", filename: "goa_bonfire.jpg", url: "./seed_photos/goa_bonfire.jpg", seed_source: "./seed_photos/goa_bonfire.jpg", uploader_name: "Kabir", guest_token: null, is_mine: false, status: "active", created_at: now - 82000 },
    ],
    kept_photo_ids: ["p_goa_1", "p_goa_3", "p_par_1", "p_par_2"],
    notifications: [
      {
        id: "notif_init_1",
        album_slug: "goa-offsite-26",
        title: "Goa Offsite 2026",
        body: "Goa Offsite 2026 closes in 6 hours. 847 photos inside, 14 people already picking theirs.",
        kind: "t6h",
        created_at: now - 300,
        read: 0,
      },
    ],
    b2b: {
      settings: {
        id: "sunburn_mumbai",
        event_name: "Sunburn Arena Mumbai",
        venue_name: "Jio World Garden, BKC Mumbai",
        gps_lat: 19.0658,
        gps_lng: 72.8648,
        radius_m: 500,
        watermark_text: "Sunburn Arena Mumbai · Toss",
        sponsored_cta: "Get early-bird tickets for our next gig",
        sponsored_url: "https://bookmyshow.com/sunburn-arena-mumbai",
        moderation_enabled: 1,
      },
      queue: [
        { id: "b2b_1", uploader_handle: "@neon_pulse_4102", seed_source: "sunburn_crowd.jpg", distance_m: 120, ai_flag: "Clean · Inside venue", confidence: 99, decision: "approved", captured_at: "21:42" },
        { id: "b2b_2", uploader_handle: "@vivid_spark_8812", seed_source: "ziro_stage.jpg", distance_m: 240, ai_flag: "Clean · Mainstage angle", confidence: 97, decision: "pending", captured_at: "21:44" },
        { id: "b2b_3", uploader_handle: "@guest_web_91a4", seed_source: "goa_bonfire.jpg", distance_m: 1840, ai_flag: "Outside 500m GPS radius", confidence: 94, decision: "pending", captured_at: "21:45" },
        { id: "b2b_4", uploader_handle: "@guest_web_33c0", seed_source: "goa_dinner.jpg", distance_m: 95, ai_flag: "Possible duplicate frame", confidence: 78, decision: "pending", captured_at: "21:46" },
      ],
    },
  };
}

async function loadState() {
  let dbState = await idbGet(STATE_KEY);
  if (!dbState || !Array.isArray(dbState.albums)) {
    dbState = createSeedState();
    await idbSet(STATE_KEY, dbState);
  }
  return dbState;
}

async function saveState(dbState) {
  await idbSet(STATE_KEY, dbState);
  notifySync();
}

function buildPublicState(dbState) {
  const now = Date.now() / 1000;
  const keptSet = new Set(dbState.kept_photo_ids || []);
  const guestToken = getGuestToken();

  const albums = dbState.albums.map((a) => {
    let status = a.status;
    const secs = Math.max(0, Math.round(a.expires_at - now));
    if (status === "active" && secs <= 3600 && secs > 0) status = "magic_hour";
    if ((status === "active" || status === "magic_hour") && a.expires_at <= now) status = "grace_period";
    const graceSecs = a.grace_period_ends_at ? Math.max(0, Math.round(a.grace_period_ends_at - now)) : 0;

    const albumPhotos = dbState.photos
      .filter((p) => p.album_id === a.id && p.status === "active")
      .sort((x, y) => y.created_at - x.created_at)
      .map((p) => ({
        ...p,
        is_kept: keptSet.has(p.id),
      }));

    const keptCount = albumPhotos.filter((p) => p.is_kept).length;

    return {
      ...a,
      status,
      seconds_remaining: secs,
      grace_seconds_remaining: graceSecs,
      teaser_total_count: Math.max(a.teaser_total_count || 0, albumPhotos.length),
      photo_count: albumPhotos.length,
      kept_count: keptCount,
      photos: albumPhotos,
    };
  });

  albums.sort((x, y) => {
    const xActive = x.status === "active" || x.status === "magic_hour" ? 0 : 1;
    const yActive = y.status === "active" || y.status === "magic_hour" ? 0 : 1;
    if (xActive !== yActive) return xActive - yActive;
    return x.expires_at - y.expires_at;
  });

  const guestUploadCount = dbState.photos.filter(
    (p) => p.guest_token === guestToken && p.status === "active"
  ).length;

  return {
    user: dbState.user,
    albums,
    notifications: (dbState.notifications || []).slice(0, 10),
    b2b: dbState.b2b,
    guest_session: {
      token: guestToken,
      upload_count: guestUploadCount,
      limit: 10,
    },
    server_time: now,
    public_origin: resolvePublicOrigin(),
  };
}

function makeError(status, message, data = {}) {
  const err = new Error(message);
  err.status = status;
  err.data = { error: message, ...data };
  return err;
}

function detectBase64ImageMagic(dataUrl) {
  const b64 = dataUrl.includes(",") ? dataUrl.split(",", 2)[1] : dataUrl;
  let bin;
  try {
    bin = atob(b64.slice(0, 32));
  } catch {
    return false;
  }
  if (bin.length < 12) return false;
  const b = (i) => bin.charCodeAt(i);
  const isJpeg = b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff;
  const isPng = b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47;
  const isGif = bin.startsWith("GIF87a") || bin.startsWith("GIF89a");
  const isWebp = bin.startsWith("RIFF") && bin.slice(8, 12) === "WEBP";
  return isJpeg || isPng || isGif || isWebp;
}

export async function handleLocalApi(rawPath, options = {}) {
  const method = (options.method || "GET").toUpperCase();
  const parsed = new URL(rawPath, "https://local.toss");
  const path = parsed.pathname;
  const body = options.body ? (typeof options.body === "string" ? JSON.parse(options.body) : options.body) : {};

  if (method === "GET" && path === "/api/state") {
    const dbState = await loadState();
    return buildPublicState(dbState);
  }

  if (method === "GET" && path === "/api/users/search") {
    const q = (parsed.searchParams.get("q") || "").trim().toLowerCase();
    if (q.length < 2) return { users: [] };
    return { users: SEED_SAMPLE_USERS.filter((u) => u.toLowerCase().includes(q)).slice(0, 8) };
  }

  if (method === "POST" && path === "/api/reset") {
    const fresh = createSeedState();
    await saveState(fresh);
    const newTok = `gs_${randomHex(12)}`;
    localStorage.setItem(GUEST_TOKEN_KEY, newTok);
    return { ok: true, state: buildPublicState(fresh) };
  }

  if (method === "POST" && path === "/api/auth/request-otp") {
    const phone = String(body.phone || "").replace(/\D/g, "");
    if (phone.length !== 10) throw makeError(400, "Enter a valid 10-digit Indian mobile number.");
    return { ok: true, expires_in: 300, demo_otp: "123456" };
  }

  if (method === "POST" && path === "/api/auth/verify-otp") {
    const otp = String(body.otp || "").trim();
    const attempts = Number(body.attempts || 0);
    if (otp !== "123456") {
      const rem = Math.max(0, 2 - attempts);
      throw makeError(400, `Incorrect code. ${rem} attempts remaining.`, { attempts_remaining: rem });
    }
    return { ok: true, suggested_username: randomUsername() };
  }

  if (method === "POST" && path === "/api/auth/shuffle-username") {
    return { username: randomUsername() };
  }

  if (method === "POST" && path === "/api/auth/username") {
    const uname = String(body.username || "").trim().toLowerCase();
    const dname = String(body.display_name || "").trim() || "Aarav";
    if (!/^[a-z0-9_]{3,28}$/.test(uname)) {
      throw makeError(400, "Username must be 3-28 lowercase letters, numbers, or underscores.");
    }
    if (TAKEN_USERNAMES.has(uname)) {
      throw makeError(409, "Username taken — try another.");
    }
    const dbState = await loadState();
    dbState.user.username = uname;
    dbState.user.display_name = dname;
    await saveState(dbState);
    return { ok: true, username: uname, display_name: dname };
  }

  if (method === "POST" && path === "/api/albums") {
    const title = String(body.title || "").trim();
    if (!title || title.length > 40) throw makeError(400, "Album name is required (max 40 characters).");
    const days = [1, 3, 7, 10].includes(Number(body.duration_days)) ? Number(body.duration_days) : 3;
    const invited = Array.isArray(body.invited_usernames) ? body.invited_usernames.slice(0, 11) : [];
    const slug = slugify(title);
    const albId = `alb_${randomHex(8)}`;
    const now = Date.now() / 1000;
    const dbState = await loadState();
    dbState.albums.push({
      id: albId,
      slug,
      title,
      subtitle: `${days}-day shared album`,
      duration_days: days,
      created_at: now,
      expires_at: now + days * 86400,
      grace_period_ends_at: null,
      status: "active",
      open_access: body.open_access !== false,
      allow_upload: body.allow_upload !== false,
      allow_download: body.allow_download !== false,
      social_signal: "Just opened · waiting for first photos",
      recent_activity: "Created just now",
      teaser_total_count: 0,
      member_count: 1 + invited.length,
      member_cap: 12,
      is_pilot: false,
      invited_usernames: invited,
      encryption_key_id: `kv_key_${slug}`,
      referral_shown: false,
      creator_id: dbState.user.id,
    });
    await saveState(dbState);
    return { ok: true, slug, album_id: albId, state: buildPublicState(dbState) };
  }

  const mUpload = path.match(/^\/api\/albums\/([^/]+)\/photos$/);
  if (method === "POST" && mUpload) {
    const slug = decodeURIComponent(mUpload[1]);
    const source = String(body.source || "native");
    const guestToken = String(body.guest_token || getGuestToken());
    const filename = String(body.filename || "photo.jpg");
    const dataUrl = String(body.data_url || "");
    const uploaderName = String(body.uploader_name || "").trim() || (source === "web" ? "Priya (Guest)" : "Aarav");

    if (!detectBase64ImageMagic(dataUrl)) {
      throw makeError(400, "That file type isn't supported — photos only.");
    }

    const dbState = await loadState();
    const alb = dbState.albums.find((a) => a.slug === slug);
    if (!alb) throw makeError(404, "Album not found.");
    const now = Date.now() / 1000;
    if (alb.status === "grace_period" || alb.status === "purged" || alb.expires_at <= now) {
      throw makeError(410, "This album has closed.");
    }

    if (source === "web") {
      const cnt = dbState.photos.filter(
        (p) => p.album_slug === slug && p.guest_token === guestToken && p.status === "active"
      ).length;
      if (cnt >= 10) {
        throw makeError(403, "Upload more with the Toss app — free to download.", { limit_reached: "web_10" });
      }
    }

    const pid = `p_${randomHex(8)}`;
    dbState.photos.push({
      id: pid,
      album_id: alb.id,
      album_slug: slug,
      filename,
      url: dataUrl,
      seed_source: "",
      uploader_name: uploaderName,
      guest_token: source === "web" ? guestToken : null,
      is_mine: source !== "web",
      status: "active",
      created_at: now,
    });
    alb.teaser_total_count = (alb.teaser_total_count || 0) + 1;
    alb.recent_activity = `${uploaderName} added a photo · just now`;
    await saveState(dbState);
    return { ok: true, photo_id: pid, url: dataUrl, guest_token: guestToken };
  }

  const mSim = path.match(/^\/api\/albums\/([^/]+)\/photos\/simulate-guest$/);
  if (method === "POST" && mSim) {
    const slug = decodeURIComponent(mSim[1]);
    const guestToken = String(body.guest_token || getGuestToken());
    const countReq = Math.min(10, Math.max(1, Number(body.count || 5)));
    const candidates = [
      "./seed_photos/udaipur_candid1.jpg",
      "./seed_photos/udaipur_candid2.jpg",
      "./seed_photos/udaipur_sangeet.jpg",
      "./seed_photos/udaipur_baraat.jpg",
      "./seed_photos/udaipur_toast.jpg",
    ];
    const dbState = await loadState();
    const alb = dbState.albums.find((a) => a.slug === slug);
    if (!alb) throw makeError(404, "Album not found.");
    const now = Date.now() / 1000;
    if (alb.status === "grace_period" || alb.status === "purged" || alb.expires_at <= now) {
      throw makeError(410, "This album has closed.");
    }
    const existing = dbState.photos.filter(
      (p) => p.album_slug === slug && p.guest_token === guestToken && p.status === "active"
    ).length;
    if (existing >= 10) {
      throw makeError(403, "Upload more with the Toss app — free to download.", { limit_reached: "web_10" });
    }
    const allowed = Math.min(countReq, 10 - existing);
    const added = [];
    for (let idx = 0; idx < allowed; idx++) {
      const seedUrl = candidates[(existing + idx) % candidates.length];
      const fname = seedUrl.split("/").pop();
      const pid = `p_g_${randomHex(7)}`;
      dbState.photos.push({
        id: pid,
        album_id: alb.id,
        album_slug: slug,
        filename: fname,
        url: seedUrl,
        seed_source: seedUrl,
        uploader_name: "Priya (Guest)",
        guest_token: guestToken,
        is_mine: false,
        status: "active",
        created_at: now + idx * 0.01,
      });
      added.push({ id: pid, url: seedUrl });
    }
    alb.teaser_total_count = (alb.teaser_total_count || 0) + added.length;
    alb.recent_activity = `A guest shared ${added.length} photos · just now`;
    await saveState(dbState);
    return { ok: true, added, guest_token: guestToken, total_guest_uploads: existing + added.length };
  }

  const mKeep = path.match(/^\/api\/photos\/([^/]+)\/keep$/);
  if (mKeep) {
    const pid = decodeURIComponent(mKeep[1]);
    const dbState = await loadState();
    if (method === "POST") {
      const photo = dbState.photos.find((p) => p.id === pid && p.status === "active");
      if (!photo) throw makeError(404, "Photo not found.");
      const alb = dbState.albums.find((a) => a.id === photo.album_id);
      const now = Date.now() / 1000;
      if (!alb || alb.status === "grace_period" || alb.status === "purged" || alb.expires_at <= now) {
        throw makeError(410, "Album has closed — keeping is locked.");
      }
      if (!dbState.kept_photo_ids.includes(pid)) {
        dbState.kept_photo_ids.push(pid);
        await saveState(dbState);
      }
      return { ok: true, kept: true };
    }
    if (method === "DELETE") {
      dbState.kept_photo_ids = dbState.kept_photo_ids.filter((id) => id !== pid);
      await saveState(dbState);
      return { ok: true, kept: false };
    }
  }

  const mTm = path.match(/^\/api\/albums\/([^/]+)\/time-machine$/);
  if (method === "POST" && mTm) {
    const slug = decodeURIComponent(mTm[1]);
    const stage = String(body.stage || "normal");
    const now = Date.now() / 1000;
    const dbState = await loadState();
    const alb = dbState.albums.find((a) => a.slug === slug);
    if (!alb) throw makeError(404, "Album not found.");

    if (["normal", "24h", "6h", "magic_hour"].includes(stage)) {
      dbState.photos.forEach((p) => {
        if (p.album_id === alb.id && p.status === "deleted" && p.seed_source) {
          p.status = "active";
          p.url = p.seed_source;
        }
      });
      if (stage === "normal") {
        alb.expires_at = now + (2 * 86400 + 4 * 3600);
        alb.status = "active";
      } else if (stage === "24h") {
        alb.expires_at = now + (23 * 3600 + 58 * 60);
        alb.status = "active";
        dbState.notifications.unshift({
          id: `n_${randomHex(8)}`,
          album_slug: slug,
          title: alb.title,
          body: `${alb.title} closes tomorrow. ${alb.teaser_total_count} photos inside, 14 people already picking theirs.`,
          kind: "t24h",
          created_at: now,
          read: 0,
        });
      } else if (stage === "6h") {
        alb.expires_at = now + (5 * 3600 + 42 * 60 + 18);
        alb.status = "active";
        dbState.notifications.unshift({
          id: `n_${randomHex(8)}`,
          album_slug: slug,
          title: alb.title,
          body: `${alb.title} closes in 6 hours. 14 people already picking theirs.`,
          kind: "t6h",
          created_at: now,
          read: 0,
        });
      } else {
        alb.expires_at = now + (42 * 60 + 18);
        alb.status = "magic_hour";
        dbState.notifications.unshift({
          id: `n_${randomHex(8)}`,
          album_slug: slug,
          title: alb.title,
          body: `Last hour. ${alb.title} closes in 42 minutes.`,
          kind: "t1h",
          created_at: now,
          read: 0,
        });
      }
      alb.grace_period_ends_at = null;
      alb.encryption_key_id = `kv_key_${slug}`;
    } else if (stage === "expire_pass1") {
      const keptSet = new Set(dbState.kept_photo_ids || []);
      let keptCount = 0;
      dbState.photos.forEach((p) => {
        if (p.album_id === alb.id && p.status === "active") {
          if (keptSet.has(p.id)) keptCount++;
          else p.status = "deleted";
        }
      });
      alb.status = "grace_period";
      alb.expires_at = now - 10;
      alb.grace_period_ends_at = now + 14 * 3600;
      alb.social_signal = keptCount > 0 ? `Closed · ${keptCount} saved` : "Closed · Nothing saved";
      alb.recent_activity = "Deletes tonight at midnight";
      dbState.notifications.unshift({
        id: `n_${randomHex(8)}`,
        album_slug: slug,
        title: alb.title,
        body: keptCount > 0
          ? `${alb.title} has closed. Your ${keptCount} photos are saved in For Keeps.`
          : `${alb.title} has closed.`,
        kind: "closed",
        created_at: now,
        read: 0,
      });
    } else if (stage === "purge_pass2") {
      const removedIds = new Set();
      dbState.photos.forEach((p) => {
        if (p.album_id === alb.id && p.status === "active") {
          p.status = "deleted";
          removedIds.add(p.id);
        }
      });
      dbState.kept_photo_ids = (dbState.kept_photo_ids || []).filter((id) => !removedIds.has(id));
      alb.status = "purged";
      alb.expires_at = now - 86400;
      alb.grace_period_ends_at = now - 60;
      alb.encryption_key_id = null;
      alb.social_signal = "Purged · Encryption key shredded";
      alb.recent_activity = "All temporary files erased";
    }

    await saveState(dbState);
    return { ok: true, state: buildPublicState(dbState) };
  }

  if (method === "POST" && path === "/api/deeplink/claim") {
    const slug = String(body.album_slug || "neha-kabir-udaipur");
    const guestToken = String(body.guest_token || getGuestToken());
    const dbState = await loadState();
    let linked = 0;
    dbState.photos.forEach((p) => {
      if (p.album_slug === slug && p.guest_token === guestToken && p.status === "active") {
        p.is_mine = true;
        p.uploader_name = "You (via Web)";
        linked++;
      }
    });
    await saveState(dbState);
    return { ok: true, album_slug: slug, linked_count: linked, state: buildPublicState(dbState) };
  }

  const mRef = path.match(/^\/api\/albums\/([^/]+)\/referral-ack$/);
  if (method === "POST" && mRef) {
    const slug = decodeURIComponent(mRef[1]);
    const dbState = await loadState();
    const alb = dbState.albums.find((a) => a.slug === slug);
    if (alb) alb.referral_shown = true;
    await saveState(dbState);
    return { ok: true };
  }

  if (method === "POST" && path === "/api/b2b/moderate") {
    const id = String(body.id || "");
    const decision = String(body.decision || "approved");
    if (!["approved", "rejected", "pending"].includes(decision)) throw makeError(400, "Invalid decision");
    const dbState = await loadState();
    const item = dbState.b2b.queue.find((q) => q.id === id);
    if (item) item.decision = decision;
    await saveState(dbState);
    return { ok: true, state: buildPublicState(dbState) };
  }

  if (method === "POST" && path === "/api/b2b/settings") {
    const dbState = await loadState();
    dbState.b2b.settings.radius_m = Number(body.radius_m || 500);
    dbState.b2b.settings.watermark_text = String(body.watermark_text || "Sunburn Arena Mumbai · Toss").slice(0, 60);
    dbState.b2b.settings.sponsored_cta = String(body.sponsored_cta || "Get early-bird tickets for our next gig").slice(0, 80);
    dbState.b2b.settings.moderation_enabled = body.moderation_enabled ? 1 : 0;
    await saveState(dbState);
    return { ok: true, state: buildPublicState(dbState) };
  }

  throw makeError(404, `Unknown endpoint: ${path}`);
}
