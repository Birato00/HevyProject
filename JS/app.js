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

  function updateUI(weeks) {
    const info = getRankInfo(weeks);
    const { current, next, progress, weeksToNext } = info;

    // Aggiorna valore numerico dello slider
    demoWeeksVal.textContent = weeks;

    // Aggiorna testi principali
    rankTitle.textContent = `${current.name} Rank`;
    rankTitle.style.color = current.color;
    streakCount.textContent = weeks === 1
      ? "1 consecutive week"
      : `${weeks} consecutive weeks`;

    // Aggiorna immagini badge (solo se il percorso esiste)
    if (current.img) {
      rankImg.src = current.img;
      miniRankImg.src = current.img;
      rankImg.style.display = "inline-block";
      miniRankImg.style.display = "inline-block";
      // Effetto glow dinamico in base al colore del rank
      rankImg.style.filter = `drop-shadow(0 0 18px ${current.color}66)`;
    } else {
      // Se Unranked (0 settimane)
      rankImg.style.display = "none";
      miniRankImg.style.display = "none";
    }

    // Aggiorna etichette e barra di progresso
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
  }

  // Callback chiamata da auth.js quando profilo e workout reali sono pronti
  window.onHevyDataLoaded = ({ user, streak }) => {
    const nameEl = document.querySelector("h2, .username, #username");
    if (nameEl && user?.name) {
      // Mantiene il badge accanto al nome senza cancellare <img id="miniRankImg">
      nameEl.textContent = `${user.name} `;
      if (miniRankImg) {
        nameEl.appendChild(miniRankImg);
      }
    }

    // Nasconde la barra demo una volta connesso
    const demoSection = demoSlider.closest(".demo-controls, .preview-section") || demoSlider.parentElement;
    if (demoSection) {
      demoSection.style.display = "none";
    }

    updateUI(streak);
    connectBtn.textContent = "Connected";
    connectBtn.disabled = true;
  };

  // Evento quando muovi lo slider
  demoSlider.addEventListener("input", (e) => {
    const weeks = parseInt(e.target.value, 10);
    updateUI(weeks);
  });

  // Avvia il login OAuth verso Hevy
  connectBtn.addEventListener("click", () => {
    startHevyLogin();
  });

  // Controlla se l'utente è appena tornato dal redirect OAuth di Hevy
  const { code, state, error } = getOAuthCallbackParams();
  if (error) {
    console.error("OAuth error:", error);
  } else if (code) {
    const savedState = sessionStorage.getItem("hevy_oauth_state");
    if (state !== savedState) {
      console.error("Invalid OAuth state");
    } else {
      console.log("Authorization code received:", code);
      exchangeCodeForToken(code);
      // Pulisce l'URL togliendo ?code=...&state=...
      history.replaceState({}, "", window.location.pathname);
    }
  }

  // Inizializza la pagina con il valore iniziale dello slider (12)
  updateUI(parseInt(demoSlider.value, 10));
});