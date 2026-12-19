const HEVY_OAUTH = {
  clientId: "fd4dd5af983d95600128f81b2c43d00e",
  redirectUri: `${window.location.origin}${window.location.pathname}`,
  authorizeUrl: "https://hevy.com/oauth/authorize",
  tokenUrl: "https://hevy.com/api/token",
  tokenProxyUrl: "https://hevy-ranks-auth.samuele-samuele08.workers.dev",
  scopes: ["read-workout", "read-profile"]
};

function randomString(length = 64) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";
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

async function startHevyLogin() {
  const state = randomString(32);
  const verifier = randomString(64);
  const challenge = await sha256Base64Url(verifier);

  sessionStorage.setItem("hevy_oauth_state", state);
  sessionStorage.setItem("hevy_pkce_verifier", verifier);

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

async function exchangeCodeForToken(code) {
  const verifier = sessionStorage.getItem("hevy_pkce_verifier");

  const res = await fetch(HEVY_OAUTH.tokenProxyUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      code,
      code_verifier: verifier,
      redirect_uri: HEVY_OAUTH.redirectUri
    })
  });

  const data = await res.json();
  console.log("Token response:", res.status, data);

  if (res.ok && data.access_token) {
    sessionStorage.setItem("hevy_access_token", data.access_token);
    fetchHevyData(data.access_token);
  }
  return data;
}

function getWeekStartKey(dateStr) {
  const d = new Date(dateStr);
  // Inizio settimana = lunedì (in UTC per evitare sfasamenti di fuso orario)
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
  );

  // Parte dalla settimana corrente (o da quella scorsa se non ti sei ancora allenato questa settimana)
  const now = new Date();
  let cursor = new Date(getWeekStartKey(now.toISOString()) + "T00:00:00Z");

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

async function fetchHevyData(accessToken) {
  const headers = { "Authorization": `Bearer ${accessToken}` };

  // 1. Profilo utente
  const userRes = await fetch("https://api.hevyapp.com/v1/user/info", { headers });
  const userJson = await userRes.json();
  const user = userJson.data || userJson;
  console.log("User info:", user);

  // 2. Tutte le pagine di allenamenti
  let allWorkouts = [];
  let page = 1;
  let pageCount = 1;

  do {
    const res = await fetch(`https://api.hevyapp.com/v1/workouts?page=${page}&pageSize=10`, { headers });
    const json = await res.json();
    pageCount = json.page_count || 1;
    allWorkouts = allWorkouts.concat(json.workouts || []);
    page++;
  } while (page <= pageCount);

  const streak = calculateWeeklyStreak(allWorkouts);
  console.log(`Workouts totali: ${allWorkouts.length} | Streak: ${streak} settimane`);

  if (typeof window.onHevyDataLoaded === "function") {
    window.onHevyDataLoaded({ user, workouts: allWorkouts, streak });
  }
}