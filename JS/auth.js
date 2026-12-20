// ============================================================
// Hevy Ranks - auth.js
// OAuth2 (authorization code + PKCE) e lettura dati da Hevy
// ============================================================

const IS_LOCAL = ["localhost", "127.0.0.1"].includes(window.location.hostname);

const HEVY_OAUTH = {
  clientId: "fd4dd5af983d95600128f81b2c43d00e",
  // Deve essere IDENTICO a quello registrato sul portale Hevy e nella lista del Worker
  redirectUri: IS_LOCAL
    ? `${window.location.origin}/index.html`
    : "https://birato00.github.io/HevyProject/",
  authorizeUrl: "https://hevy.com/oauth/authorize",
  tokenProxyUrl: "https://hevy-ranks-auth.samuele-samuele08.workers.dev",
  apiBase: "https://api.hevyapp.com/v1",
  scopes: ["read-workout", "read-profile"]
};

const STORAGE_KEYS = {
  state: "hevy_oauth_state",       // localStorage: serve anche se il redirect apre un'altra scheda
  verifier: "hevy_pkce_verifier",  // localStorage: cancellato subito dopo l'uso
  startedAt: "hevy_oauth_ts",      // localStorage: per far scadere il login in sospeso
  token: "hevy_access_token"       // sessionStorage: sparisce alla chiusura della scheda
};

const PENDING_LOGIN_TTL_MS = 10 * 60 * 1000; // 10 minuti

// ---------- Utilita' PKCE ----------

// Alfabeto da 64 caratteri: 256 e' divisibile per 64, quindi nessun bias
function randomString(length = 64) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => chars[b % chars.length]).join("");
}

async function sha256Base64Url(plain) {
  const data = new TextEncoder().encode(plain);
  const digest = await crypto.subtle.digest("SHA-256", data);
  const bytes = new Uint8Array(digest);
  let bin = "";
  bytes.forEach(b => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// ---------- Browser integrati (WhatsApp, Instagram, ecc.) ----------

// Rilevamento "best effort": non tutte le webview si identificano
function isInAppBrowser() {
  return /FBAN|FBAV|Instagram|WhatsApp|Line\/|Snapchat|; wv\)/i.test(navigator.userAgent);
}

// ---------- Login ----------

async function startHevyLogin() {
  const state = randomString(32);
  const verifier = randomString(64);
  const challenge = await sha256Base64Url(verifier);

  try {
    localStorage.setItem(STORAGE_KEYS.state, state);
    localStorage.setItem(STORAGE_KEYS.verifier, verifier);
    localStorage.setItem(STORAGE_KEYS.startedAt, String(Date.now()));
  } catch {
    throw new Error(
      "Your browser is blocking storage. Turn off private mode or open this page in Safari or Chrome."
    );
  }

  const params = new URLSearchParams({
    response_type: "code",
    client_id: HEVY_OAUTH.clientId,
    redirect_uri: HEVY_OAUTH.redirectUri,
    scope: HEVY_OAUTH.scopes.join(" "),
    state,
    code_challenge: challenge,
    code_challenge_method: "S256"
  });

  window.location.href = `${HEVY_OAUTH.authorizeUrl}?${params.toString()}`;
}

function getOAuthCallbackParams() {
  const url = new URL(window.location.href);
  return {
    code: url.searchParams.get("code"),
    state: url.searchParams.get("state"),
    error: url.searchParams.get("error")
  };
}

// Legge e cancella il login in sospeso (un solo uso)
function consumePendingLogin() {
  let pending = { state: null, verifier: null, startedAt: 0 };
  try {
    pending = {
      state: localStorage.getItem(STORAGE_KEYS.state),
      verifier: localStorage.getItem(STORAGE_KEYS.verifier),
      startedAt: Number(localStorage.getItem(STORAGE_KEYS.startedAt)) || 0
    };
    localStorage.removeItem(STORAGE_KEYS.state);
    localStorage.removeItem(STORAGE_KEYS.verifier);
    localStorage.removeItem(STORAGE_KEYS.startedAt);
  } catch { /* storage non disponibile: il controllo sotto fallira' */ }
  return pending;
}

// Cancella i dati di un login abbandonato (mai completato) dopo la scadenza
function clearStalePendingLogin() {
  try {
    const startedAt = Number(localStorage.getItem(STORAGE_KEYS.startedAt)) || 0;
    if (startedAt && Date.now() - startedAt > PENDING_LOGIN_TTL_MS) {
      localStorage.removeItem(STORAGE_KEYS.state);
      localStorage.removeItem(STORAGE_KEYS.verifier);
      localStorage.removeItem(STORAGE_KEYS.startedAt);
    }
  } catch { /* storage non disponibile */ }
}

// Da chiamare all'avvio della pagina.
// - Se non stiamo tornando da Hevy: restituisce null.
// - Se il login riesce: restituisce l'access token.
// - Se qualcosa non va: lancia un Error con un messaggio mostrabile all'utente.
async function completeLoginIfReturning() {
  const { code, state, error } = getOAuthCallbackParams();
  if (!code && !error) {
    clearStalePendingLogin();
    return null;
  }

  const pending = consumePendingLogin();

  // Toglie ?code=...&state=... dall'indirizzo in ogni caso
  window.history.replaceState({}, "", window.location.pathname);

  if (error) {
    throw new Error("Hevy sign-in was cancelled or failed.");
  }

  const fresh = Date.now() - pending.startedAt < PENDING_LOGIN_TTL_MS;
  if (!code || !pending.state || !pending.verifier || !fresh || state !== pending.state) {
    throw new Error(
      "Sign-in couldn't be verified. Please try again, and open this page in Safari or Chrome " +
      "if you came from another app."
    );
  }

  return exchangeCodeForToken(code, pending.verifier);
}

async function exchangeCodeForToken(code, verifier) {
  let res;
  try {
    res = await fetch(HEVY_OAUTH.tokenProxyUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code,
        code_verifier: verifier,
        redirect_uri: HEVY_OAUTH.redirectUri
      })
    });
  } catch {
    throw new Error("Couldn't reach the sign-in service. Check your connection and try again.");
  }

  let data = null;
  try { data = await res.json(); } catch { /* risposta non JSON */ }

  if (!res.ok || !data || !data.access_token) {
    throw new Error("Couldn't complete sign-in. Please try again.");
  }

  sessionStorage.setItem(STORAGE_KEYS.token, data.access_token);
  return data.access_token;
}

// ---------- Sessione ----------

function getStoredToken() {
  try { return sessionStorage.getItem(STORAGE_KEYS.token); } catch { return null; }
}

function logoutHevy() {
  try {
    sessionStorage.removeItem(STORAGE_KEYS.token);
    localStorage.removeItem(STORAGE_KEYS.state);
    localStorage.removeItem(STORAGE_KEYS.verifier);
    localStorage.removeItem(STORAGE_KEYS.startedAt);
  } catch { /* niente da fare */ }
}

// ---------- API Hevy ----------

async function apiGet(path, token) {
  let res;
  try {
    res = await fetch(`${HEVY_OAUTH.apiBase}${path}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
  } catch {
    throw new Error("Couldn't reach Hevy. Check your connection and try again.");
  }

  if (res.status === 401) {
    logoutHevy();
    throw new Error("Your Hevy session expired. Please connect again.");
  }
  if (!res.ok) {
    throw new Error(`Hevy returned an error (${res.status}). Please try again later.`);
  }
  return res.json();
}

// ---------- Calcolo streak ----------

// Restituisce la data (YYYY-MM-DD) del lunedi' della settimana, in UTC.
// Restituisce null se la data non e' valida.
function getWeekStartKey(dateStr) {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  const day = d.getUTCDay(); // 0 = dom, 1 = lun, ...
  const diff = (day === 0 ? -6 : 1) - day;
  d.setUTCDate(d.getUTCDate() + diff);
  d.setUTCHours(0, 0, 0, 0);
  return d.toISOString().slice(0, 10);
}

function calculateWeeklyStreak(workouts) {
  if (!workouts.length) return 0;

  const activeWeeks = new Set(
    workouts
      .map(w => w.start_time || w.created_at)
      .filter(Boolean)
      .map(getWeekStartKey)
      .filter(Boolean)
  );

  // Parte dalla settimana corrente (o da quella scorsa se questa settimana non ti sei ancora allenato)
  const cursor = new Date(getWeekStartKey(new Date().toISOString()) + "T00:00:00Z");

  if (!activeWeeks.has(cursor.toISOString().slice(0, 10))) {
    cursor.setUTCDate(cursor.getUTCDate() - 7);
    if (!activeWeeks.has(cursor.toISOString().slice(0, 10))) {
      return 0;
    }
  }

  let streak = 0;
  while (activeWeeks.has(cursor.toISOString().slice(0, 10))) {
    streak++;
    cursor.setUTCDate(cursor.getUTCDate() - 7);
  }
  return streak;
}

// ---------- Caricamento dati ----------

async function fetchHevyData(accessToken) {
  // 1. Profilo utente
  const userJson = await apiGet("/user/info", accessToken);
  const user = userJson.data || userJson;

  // 2. Tutte le pagine di allenamenti (servono solo le date)
  const startTimes = [];
  let page = 1;
  let pageCount = 1;

  do {
    const json = await apiGet(`/workouts?page=${page}&pageSize=10`, accessToken);
    pageCount = json.page_count || 1;
    (json.workouts || []).forEach(w => {
      startTimes.push({ start_time: w.start_time, created_at: w.created_at });
    });
    page++;
  } while (page <= pageCount);

  const streak = Math.max(0, calculateWeeklyStreak(startTimes));

  // Passa all'interfaccia solo il necessario: niente esercizi, serie o pesi
  if (typeof window.onHevyDataLoaded === "function") {
    window.onHevyDataLoaded({ user, streak, workoutCount: startTimes.length });
  }
}