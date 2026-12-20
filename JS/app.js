document.addEventListener("DOMContentLoaded", () => {
  const demoSlider = document.getElementById("demoWeeks");
  const demoWeeksVal = document.getElementById("demoWeeksVal");
  const rankImg = document.getElementById("rankImg");
  const miniRankImg = document.getElementById("miniRankImg");
  const rankTitle = document.getElementById("rankTitle");
  const streakCount = document.getElementById("streakCount");
  const currentLabel = document.getElementById("currentLabel");
  const nextLabel = document.getElementById("nextLabel");
  const rankProgressBar = document.getElementById("rankProgressBar");
  const connectBtn = document.getElementById("connectBtn");
  const errorBox = document.getElementById("errorBox");
  const demoSection = demoSlider.parentElement;
  const nameEl = document.getElementById("username") || document.querySelector("h2");

  // ---------- Messaggi all'utente ----------

  function showMessage(msg, type = "danger") {
    if (!errorBox) {
      console.error(msg);
      return;
    }
    errorBox.className = `alert alert-${type}`;
    errorBox.setAttribute("role", "alert");
    errorBox.textContent = msg;
  }

  function showError(msg) {
    showMessage(msg, "danger");
  }

  // ---------- Interfaccia ----------

  function hideDemo() {
    demoSection.style.display = "none";
  }

  function showDemo() {
    demoSection.style.display = "";
  }

  // Cambia il titolo mantenendo il badge piccolo accanto
  function setHeading(text) {
    if (!nameEl) return;
    nameEl.textContent = `${text} `;
    nameEl.appendChild(miniRankImg);
  }

  // Stato iniziale: nessun dato, nessun rank finto
  function showNeutralState() {
    setHeading("Your rank");
    rankImg.style.display = "none";
    miniRankImg.style.display = "none";
    rankTitle.textContent = "Not connected";
    rankTitle.style.color = "";
    streakCount.textContent = "Connect your Hevy account to see your weekly streak rank.";
    currentLabel.textContent = "";
    nextLabel.textContent = "";
    rankProgressBar.style.width = "0%";
    rankProgressBar.setAttribute("aria-valuenow", "0");
  }

  function updateUI(rawWeeks) {
    const weeks = Math.max(0, Math.floor(Number(rawWeeks) || 0));
    const { current, next, progress, weeksToNext } = getRankInfo(weeks);

    // Valore numerico dello slider
    demoWeeksVal.textContent = weeks;

    // Testi principali
    rankTitle.textContent = current.name === "Unranked" ? "Unranked" : `${current.name} Rank`;
    rankTitle.style.color = current.color;
    streakCount.textContent = weeks === 1
      ? "1 consecutive week"
      : `${weeks} consecutive weeks`;

    // Immagini badge
    if (current.img) {
      rankImg.src = current.img;
      miniRankImg.src = current.img;
      rankImg.style.display = "inline-block";
      miniRankImg.style.display = "inline-block";
      // Effetto glow dinamico in base al colore del rank
      rankImg.style.filter = `drop-shadow(0 0 18px ${current.color}66)`;
    } else {
      // Unranked (0 settimane)
      rankImg.style.display = "none";
      miniRankImg.style.display = "none";
    }

    // Etichette e barra di progresso
    currentLabel.textContent = current.name;

    if (next) {
      nextLabel.textContent = weeksToNext === 1
        ? `1 week to ${next.name}`
        : `${weeksToNext} weeks to ${next.name}`;
    } else {
      nextLabel.textContent = "Max rank reached!";
    }

    rankProgressBar.style.width = `${progress}%`;
    rankProgressBar.style.backgroundColor = current.color;
    rankProgressBar.setAttribute("aria-valuemin", "0");
    rankProgressBar.setAttribute("aria-valuemax", "100");
    rankProgressBar.setAttribute("aria-valuenow", String(progress));
  }

  function showLoadingState() {
    hideDemo();
    rankImg.style.display = "none";
    miniRankImg.style.display = "none";
    rankTitle.textContent = "Loading your rank…";
    rankTitle.style.color = "";
    streakCount.textContent = "";
    currentLabel.textContent = "";
    nextLabel.textContent = "";
    rankProgressBar.style.width = "0%";
    rankProgressBar.setAttribute("aria-valuenow", "0");
  }

  function setConnectedButton() {
    connectBtn.textContent = "Disconnect";
    connectBtn.dataset.mode = "disconnect";
    connectBtn.disabled = false;
  }

  // ---------- Callback chiamata da auth.js a dati pronti ----------

  window.onHevyDataLoaded = ({ user, streak }) => {
    if (user?.name) setHeading(user.name);

    hideDemo();
    updateUI(streak);
    setConnectedButton();
  };

  // ---------- Eventi ----------

  demoSlider.addEventListener("input", (e) => {
    setHeading("Rank preview (demo)");
    updateUI(parseInt(e.target.value, 10));
  });

  connectBtn.addEventListener("click", () => {
    if (connectBtn.dataset.mode === "disconnect") {
      logoutHevy();
      window.location.reload();
      return;
    }

    connectBtn.disabled = true;
    startHevyLogin().catch((err) => {
      showError(err.message);
      connectBtn.disabled = false;
    });
  });

  // ---------- Avvio ----------

  const returningFromHevy = /[?&](code|error)=/.test(window.location.search);
  const hasSession = Boolean(getStoredToken());

  if (returningFromHevy || hasSession) {
    // Niente demo mentre arrivano i dati veri
    showLoadingState();
  } else {
    showNeutralState();

    if (isInAppBrowser()) {
      showMessage("For the smoothest sign-in, open this page in Safari or Chrome.", "warning");
    }
  }

  (async () => {
    try {
      const token = (await completeLoginIfReturning()) || getStoredToken();
      if (token) {
        await fetchHevyData(token);
      }
    } catch (err) {
      showError(err.message);
      // Se il login o il caricamento falliscono, torna allo stato iniziale
      showDemo();
      showNeutralState();
    }
  })();
});