(() => {
  "use strict";

  const $ = (selector) => document.querySelector(selector);
  const STORY_START_DELAY = 5000;
  const STORY_MUSIC_VOLUME = 0.18;
  const STORY_FADE_DURATION = 2200;
  const screens = {
    menu: $("#screen-menu"),
    rules: $("#screen-rules"),
    dice: $("#screen-dice"),
    story: $("#screen-story"),
    panic: $("#screen-panic"),
  };
  const rules = {
    dice: {
      name: "Julklappsleken",
      text: "Den klassiska julklappsleken med tärning!\n\nOmgång 1 – Samla paket\nLägg alla paket i en hög och turas om att slå tärningen.\nSlår du en etta eller sexa får du ta ett paket från högen.\nFortsätt tills alla paket är utdelade.\n\nOmgång 2 – Stjäla paket\nBestäm en tidsgräns och fortsätt slå tärningen.\nSlår du en etta eller sexa får du ta ett paket från någon annan.\nNär tiden är slut behåller alla de paket de har framför sig.\n\nSaknar du en tärning? Använd den digitala!",
    },
    story: {
      name: "Sagan",
      text: "En lugnare julklappslek där alla garanterat får ett paket!\n\nSe till att alla har varsitt paket innan berättelsen börjar.\n\nNär ni hör VÄNSTER skickar alla sitt paket ett steg åt vänster. När ni hör HÖGER skickar alla sitt paket ett steg åt höger.\n\nLyssna noga! Ibland kommer bytena snabbt efter varandra och berättelsen fortsätter utan att vänta på er.\n\nNär sagan är slut behåller alla paketet de har framför sig.",
    },
    panic: {
      name: "Paketpanik",
      text: "Telefonen är spelledare och stannar på samma plats. Skicka ett vardagsföremål som bomb mellan er och följ ljudinstruktionerna. Den som håller bomben när den exploderar åker ut; om ingen håller den åker den senaste innehavaren ut. De två sista spelarna möts i finalen.",
    },
  };
  const storyAudio = {
    music: $("#story-music"),
    narration: $("#story-narration"),
    mode: "idle",
    pausedFrom: null,
    delayRemaining: STORY_START_DELAY,
    delayStartedAt: 0,
    delayTimer: null,
    fadeFrame: null,
    runId: 0,
    playAttemptId: 0,
  };
  const state = {
    game: null,
    screen: "menu",
    soundEnabled: false,
    confirmCallback: null,
  };
  let panicGame = null;
  const diceGameFrame = $("#dice-game-frame");

  function announce(message) {
    $("#announcement").textContent = "";
    window.setTimeout(() => {
      $("#announcement").textContent = message;
    }, 20);
  }

  function renderRulesText(target, game) {
    const text = rules[game].text;
    if (game !== "story") {
      target.textContent = text;
      return;
    }
    target.replaceChildren();
    text.split(/(VÄNSTER|HÖGER)/g).forEach((part) => {
      if (part === "VÄNSTER" || part === "HÖGER") {
        const emphasis = document.createElement("strong");
        emphasis.textContent = part;
        target.appendChild(emphasis);
      } else {
        target.appendChild(document.createTextNode(part));
      }
    });
  }

  function clearStoryTimers() {
    if (storyAudio.delayTimer !== null) {
      window.clearTimeout(storyAudio.delayTimer);
      storyAudio.delayTimer = null;
    }
    if (storyAudio.fadeFrame !== null) {
      window.cancelAnimationFrame(storyAudio.fadeFrame);
      storyAudio.fadeFrame = null;
    }
  }

  function formatAudioTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
    const minutes = Math.floor(seconds / 60);
    const remainder = Math.floor(seconds % 60).toString().padStart(2, "0");
    return `${minutes}:${remainder}`;
  }

  function updateStoryProgress() {
    const duration = storyAudio.narration.duration;
    const currentTime = storyAudio.narration.currentTime || 0;
    const progress = $("#story-progress");
    if (Number.isFinite(duration) && duration > 0) {
      progress.max = duration;
      progress.value = Math.min(currentTime, duration);
      $("#story-progress-label").textContent = `${formatAudioTime(currentTime)} / ${formatAudioTime(duration)}`;
    } else {
      progress.max = 1;
      progress.value = 0;
      $("#story-progress-label").textContent = `${formatAudioTime(currentTime)} / 0:00`;
    }
  }

  function updateStoryPlayer() {
    const isActive = storyAudio.mode === "waiting" || storyAudio.mode === "playing";
    const statuses = {
      idle: state.soundEnabled ? "Redo att lyssna." : "Slå på ljudet för att börja.",
      waiting: storyAudio.delayTimer === null
        ? "Jazzmusiken startar. Berättelsen börjar om fem sekunder."
        : "Jazzmusiken spelar. Berättelsen börjar snart.",
      playing: "Sagan spelas.",
      paused: state.soundEnabled ? "Pausad. Tryck på Fortsätt när ni är redo." : "Ljudet är avstängt. Slå på det och tryck på Fortsätt.",
      finished: "Sagan är slut. Alla behåller paketet de har framför sig.",
      error: "Ljudet kunde inte spelas. Kontrollera ljudfilerna och försök igen.",
    };
    $("#story-audio-status").textContent = statuses[storyAudio.mode];
    $("#story-audio-visual").classList.toggle("is-active", isActive);
    $("#story-start").hidden = !["idle", "finished", "error"].includes(storyAudio.mode);
    $("#story-pause").hidden = !isActive;
    $("#story-resume").hidden = storyAudio.mode !== "paused";
    $("#story-restart").hidden = storyAudio.mode === "idle";
    updateStoryProgress();
  }

  function handleStoryAudioError(error) {
    if (storyAudio.mode === "error" || storyAudio.mode === "idle" || storyAudio.mode === "finished") return;
    clearStoryTimers();
    storyAudio.music.pause();
    storyAudio.narration.pause();
    storyAudio.mode = "error";
    storyAudio.pausedFrom = null;
    updateStoryPlayer();
    console.error("Sagan kunde inte spelas upp.", error);
    announce("Ljudet kunde inte spelas. Kontrollera ljudfilerna och försök igen.");
  }

  function handleStoryPlayError(error, runId) {
    if (runId !== storyAudio.runId) return;
    if (error && error.name === "AbortError" && ["paused", "idle"].includes(storyAudio.mode)) return;
    handleStoryAudioError(error);
  }

  function startStoryCountdown(delay, runId) {
    if (runId !== storyAudio.runId || storyAudio.mode !== "waiting") return;
    storyAudio.delayRemaining = delay;
    storyAudio.delayStartedAt = performance.now();
    storyAudio.delayTimer = window.setTimeout(() => {
      storyAudio.delayTimer = null;
      startNarration(runId);
    }, delay);
    updateStoryPlayer();
  }

  function playJazzThenSchedule(delay, runId) {
    const attemptId = ++storyAudio.playAttemptId;
    const schedule = () => {
      if (attemptId === storyAudio.playAttemptId) startStoryCountdown(delay, runId);
    };
    try {
      const playAttempt = storyAudio.music.play();
      if (playAttempt && typeof playAttempt.then === "function") {
        playAttempt.then(schedule).catch((error) => {
          if (attemptId === storyAudio.playAttemptId) handleStoryPlayError(error, runId);
        });
      } else {
        schedule();
      }
    } catch (error) {
      handleStoryPlayError(error, runId);
    }
  }

  function startNarration(runId) {
    if (runId !== storyAudio.runId || storyAudio.mode !== "waiting" || !state.soundEnabled) return;
    storyAudio.delayRemaining = 0;
    storyAudio.delayStartedAt = 0;
    storyAudio.mode = "playing";
    storyAudio.narration.currentTime = 0;
    updateStoryPlayer();
    try {
      const playAttempt = storyAudio.narration.play();
      if (playAttempt && typeof playAttempt.then === "function") {
        playAttempt.catch((error) => handleStoryPlayError(error, runId));
      }
    } catch (error) {
      handleStoryPlayError(error, runId);
    }
    announce("Nu börjar berättelsen.");
  }

  function startStory() {
    if (!state.soundEnabled) {
      updateStoryPlayer();
      announce("Slå på ljudet innan ni startar sagan.");
      return;
    }
    stopStoryPlayback();
    storyAudio.runId += 1;
    storyAudio.mode = "waiting";
    storyAudio.music.volume = STORY_MUSIC_VOLUME;
    storyAudio.music.loop = true;
    storyAudio.narration.volume = 1;
    storyAudio.delayRemaining = STORY_START_DELAY;
    updateStoryPlayer();
    playJazzThenSchedule(STORY_START_DELAY, storyAudio.runId);
    announce("Jazzmusiken startar. Berättelsen börjar om fem sekunder.");
  }

  function pauseStory() {
    if (!["waiting", "playing"].includes(storyAudio.mode)) return;
    storyAudio.pausedFrom = storyAudio.mode;
    storyAudio.playAttemptId += 1;
    if (storyAudio.mode === "waiting" && storyAudio.delayTimer !== null) {
      const elapsed = performance.now() - storyAudio.delayStartedAt;
      storyAudio.delayRemaining = Math.max(0, storyAudio.delayRemaining - elapsed);
      window.clearTimeout(storyAudio.delayTimer);
      storyAudio.delayTimer = null;
    }
    storyAudio.music.pause();
    storyAudio.narration.pause();
    storyAudio.mode = "paused";
    updateStoryPlayer();
    announce(state.soundEnabled ? "Sagan är pausad." : "Ljudet är avstängt och sagan pausad.");
  }

  function resumeStory() {
    if (storyAudio.mode !== "paused") return;
    if (!state.soundEnabled) {
      updateStoryPlayer();
      announce("Slå på ljudet för att fortsätta sagan.");
      return;
    }
    const resumeFrom = storyAudio.pausedFrom;
    storyAudio.pausedFrom = null;
    if (resumeFrom === "waiting") {
      storyAudio.mode = "waiting";
      playJazzThenSchedule(storyAudio.delayRemaining, storyAudio.runId);
      return;
    }
    storyAudio.mode = "playing";
    updateStoryPlayer();
    try {
      const attempts = [storyAudio.music.play(), storyAudio.narration.play()]
        .filter((attempt) => attempt && typeof attempt.then === "function");
      Promise.all(attempts).catch((error) => handleStoryPlayError(error, storyAudio.runId));
    } catch (error) {
      handleStoryPlayError(error, storyAudio.runId);
    }
    announce("Sagan fortsätter.");
  }

  function fadeJazzOut() {
    const startedAt = performance.now();
    const startingVolume = storyAudio.music.volume;
    function fade(now) {
      if (storyAudio.mode !== "finished") return;
      const progress = Math.min((now - startedAt) / STORY_FADE_DURATION, 1);
      storyAudio.music.volume = startingVolume * (1 - progress);
      if (progress < 1) {
        storyAudio.fadeFrame = window.requestAnimationFrame(fade);
        return;
      }
      storyAudio.fadeFrame = null;
      storyAudio.music.pause();
      storyAudio.music.currentTime = 0;
      storyAudio.music.volume = STORY_MUSIC_VOLUME;
    }
    storyAudio.fadeFrame = window.requestAnimationFrame(fade);
  }

  function finishStory() {
    if (storyAudio.mode !== "playing") return;
    storyAudio.mode = "finished";
    storyAudio.pausedFrom = null;
    updateStoryPlayer();
    fadeJazzOut();
    announce("Sagan är slut. Alla behåller paketet de har framför sig.");
  }

  function stopStoryPlayback() {
    storyAudio.runId += 1;
    storyAudio.playAttemptId += 1;
    clearStoryTimers();
    storyAudio.music.pause();
    storyAudio.narration.pause();
    storyAudio.music.currentTime = 0;
    storyAudio.narration.currentTime = 0;
    storyAudio.music.volume = STORY_MUSIC_VOLUME;
    storyAudio.music.loop = true;
    storyAudio.narration.volume = 1;
    storyAudio.mode = "idle";
    storyAudio.pausedFrom = null;
    storyAudio.delayRemaining = STORY_START_DELAY;
    storyAudio.delayStartedAt = 0;
    updateStoryPlayer();
  }

  function setStorySoundEnabled(enabled) {
    if (!enabled && ["waiting", "playing"].includes(storyAudio.mode)) {
      pauseStory();
      return;
    }
    if (!enabled && storyAudio.mode === "finished") {
      clearStoryTimers();
      storyAudio.music.pause();
      storyAudio.music.currentTime = 0;
      storyAudio.music.volume = STORY_MUSIC_VOLUME;
    }
    updateStoryPlayer();
  }

  function showScreen(name) {
    if (state.screen === "story" && name !== "story") stopStoryPlayback();
    const previousScreen = state.screen;
    Object.entries(screens).forEach(([key, screen]) => {
      screen.hidden = key !== name;
    });
    state.screen = name;
    if (previousScreen === "dice" || name === "dice") syncDiceGameFrame();
    const inGame = ["dice", "story", "panic"].includes(name);
    $("#menu-button").hidden = !inGame && name !== "rules";
    $("#rules-button").hidden = !["dice", "story"].includes(name);
    if (name === "dice") renderDiceShare();
    const scrollBehavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    window.scrollTo({ top: 0, behavior: scrollBehavior });
  }

  function setGame(game) {
    state.game = game;
    if (game === "panic") {
      panicGame.showSetup();
      showScreen("panic");
      announce("Paketpanik. Läs förberedelserna och välj sedan antal spelare.");
      return;
    }
    $("#rules-game-name").textContent = rules[game].name;
    renderRulesText($("#rules-text"), game);
    $("#story-audio-warning").hidden = true;
    $("#start-game").textContent = game === "story"
      ? "Starta sagan"
      : game === "dice" ? "Öppna tärningen" : "Börja leken";
    showScreen("rules");
    announce(`Regler för ${rules[game].name}.`);
  }

  function isLocalHostname(hostname) {
    const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (
      host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
      host === "::1" || host.startsWith("fc") || host.startsWith("fd") || /^fe[89ab]/.test(host)
    ) return true;
    const octets = host.split(".").map(Number);
    if (octets.length !== 4 || octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) {
      return false;
    }
    const [first, second] = octets;
    return first === 0 || first === 10 || first === 127 ||
      (first === 169 && second === 254) ||
      (first === 172 && second >= 16 && second <= 31) ||
      (first === 192 && second === 168) ||
      (first === 100 && second >= 64 && second <= 127);
  }

  function getShareableDiceUrl() {
    if (!["https:", "http:"].includes(window.location.protocol) || isLocalHostname(window.location.hostname)) {
      return null;
    }
    const shareUrl = new URL(window.location.href);
    shareUrl.searchParams.set("game", "dice");
    shareUrl.hash = "";
    return shareUrl.href;
  }

  function syncDiceGameFrame() {
    if (!diceGameFrame.contentWindow) return;
    const targetOrigin = window.location.origin === "null" ? "*" : window.location.origin;
    diceGameFrame.contentWindow.postMessage({
      type: "julklappslekar-dice-state",
      soundEnabled: state.soundEnabled,
      active: state.screen === "dice",
    }, targetOrigin);
  }

  function renderDiceShare() {
    const qrContainer = $("#dice-qr");
    const shareInput = $("#dice-share-url");
    const copyButton = $("#copy-dice-link");
    const shareUrl = getShareableDiceUrl();
    qrContainer.replaceChildren();
    if (!shareUrl) {
      qrContainer.hidden = true;
      shareInput.hidden = true;
      copyButton.disabled = true;
      $("#dice-share-message").textContent = "Öppna den publicerade webbsidan för att skapa en delbar QR-kod och länk.";
      return;
    }
    shareInput.value = shareUrl;
    shareInput.hidden = false;
    copyButton.disabled = false;
    try {
      const qrCode = window.qrcode(0, "M");
      qrCode.addData(shareUrl);
      qrCode.make();
      qrContainer.innerHTML = qrCode.createSvgTag(4, 4, "QR-kod till den digitala tärningen");
      const svg = qrContainer.querySelector("svg");
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", "QR-kod till den digitala tärningen");
      qrContainer.hidden = false;
      $("#dice-share-message").textContent = "Skanna koden eller kopiera länken för att öppna tärningen direkt.";
    } catch (error) {
      qrContainer.hidden = true;
      $("#dice-share-message").textContent = "QR-koden kunde inte skapas. Du kan fortfarande kopiera länken.";
      console.error("QR-koden för tärningen kunde inte skapas.", error);
    }
  }

  function startGame() {
    if (!state.game) return;
    if (state.game === "story" && !state.soundEnabled) {
      $("#story-audio-warning").textContent = "Slå på ljudet med knappen högst upp innan ni startar sagan.";
      $("#story-audio-warning").hidden = false;
      announce("Slå på ljudet innan ni startar sagan.");
      return;
    }
    showScreen(state.game);
    if (state.game === "story") {
      startStory();
      return;
    }
    if (state.game === "dice") {
      announce("Julklappsleken börjar.");
      return;
    }
    announce(`${rules[state.game].name} börjar.`);
  }

  function setSoundEnabled(enabled) {
    state.soundEnabled = enabled;
    syncDiceGameFrame();
    $("#sound-toggle").setAttribute("aria-pressed", String(enabled));
    $("#sound-toggle").setAttribute("aria-label", enabled ? "Stäng av ljud" : "Slå på ljud");
    $("#sound-label").textContent = enabled ? "Ljud på" : "Ljud av";
    if (enabled) $("#story-audio-warning").hidden = true;
    setStorySoundEnabled(enabled);
    if (panicGame) panicGame.setMasterSoundEnabled(enabled);
  }

  function toggleSound() {
    const enabled = !state.soundEnabled;
    setSoundEnabled(enabled);
    announce(enabled ? "Ljudet är på." : "Ljudet är avstängt.");
  }

  function askConfirm(title, message, callback) {
    $("#confirm-title").textContent = title;
    $("#confirm-message").textContent = message;
    state.confirmCallback = callback;
    $("#confirm-dialog").showModal();
  }

  function leaveGame() {
    if (panicGame.isActive()) {
      askConfirm(
        "Avbryta Paketpanik?",
        "Spelet avslutas om du lämnar. Vill du avbryta Paketpanik?",
        () => {
          panicGame.stopRun();
          state.game = null;
          showScreen("menu");
          announce("Tillbaka till spelmenyn.");
        },
      );
      return;
    }
    state.game = null;
    showScreen("menu");
    announce("Tillbaka till spelmenyn.");
  }

  function openRulesDialog() {
    if (!state.game) return;
    $("#rules-dialog-title").textContent = `Regler: ${rules[state.game].name}`;
    renderRulesText($("#rules-dialog-text"), state.game);
    $("#rules-dialog").showModal();
  }

  document.querySelectorAll("[data-game]").forEach((button) => {
    button.addEventListener("click", () => setGame(button.dataset.game));
  });
  $(".brand").addEventListener("click", (event) => {
    event.preventDefault();
    leaveGame();
  });
  $("#menu-button").addEventListener("click", leaveGame);
  $("#rules-back").addEventListener("click", () => showScreen("menu"));
  $("#start-game").addEventListener("click", startGame);
  diceGameFrame.addEventListener("load", syncDiceGameFrame);
  $("#copy-dice-link").addEventListener("click", async () => {
    const shareUrl = getShareableDiceUrl();
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      $("#dice-share-message").textContent = "Länken kopierades.";
      announce("Länken till tärningen kopierades.");
    } catch (error) {
      $("#dice-share-url").focus();
      $("#dice-share-url").select();
      $("#dice-share-message").textContent = "Kopieringen misslyckades. Länken är markerad så att du kan kopiera den manuellt.";
      console.error("Länken till tärningen kunde inte kopieras.", error);
    }
  });
  $("#story-start").addEventListener("click", startStory);
  $("#story-pause").addEventListener("click", pauseStory);
  $("#story-resume").addEventListener("click", resumeStory);
  $("#story-restart").addEventListener("click", startStory);
  $("#story-menu").addEventListener("click", leaveGame);
  storyAudio.narration.addEventListener("timeupdate", updateStoryProgress);
  storyAudio.narration.addEventListener("loadedmetadata", updateStoryProgress);
  storyAudio.narration.addEventListener("ended", finishStory);
  storyAudio.music.addEventListener("error", (event) => {
    if (storyAudio.mode !== "idle") handleStoryAudioError(event.currentTarget.error || event);
  });
  storyAudio.narration.addEventListener("error", (event) => {
    if (storyAudio.mode !== "idle") handleStoryAudioError(event.currentTarget.error || event);
  });
  $("#rules-button").addEventListener("click", openRulesDialog);
  $("#close-rules-dialog").addEventListener("click", () => $("#rules-dialog").close());
  panicGame = new window.PaketPanikController($("#screen-panic"), {
    onExit: leaveGame,
    getMasterSoundEnabled: () => state.soundEnabled,
  });
  $("#sound-toggle").addEventListener("click", toggleSound);

  $("#confirm-dialog").addEventListener("close", () => {
    if ($("#confirm-dialog").returnValue === "confirm" && state.confirmCallback) {
      const callback = state.confirmCallback;
      state.confirmCallback = null;
      callback();
    } else {
      state.confirmCallback = null;
    }
  });

  if (new URLSearchParams(window.location.search).get("game") === "dice") {
    state.game = "dice";
    showScreen("dice");
    announce("Julklappsleken öppnades direkt.");
  } else {
    showScreen("menu");
  }
})();
