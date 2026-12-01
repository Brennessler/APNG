SNAKE.ChristmasFeatures = function () {
  const scoreElement = document.getElementById("snake-score");
  const bonusElement = document.getElementById("snake-double-points");
  const bonusCountdown = document.getElementById("snake-double-countdown");
  const stormElement = document.getElementById("snake-snowstorm");
  const feedback = document.getElementById("snake-feedback");
  const soundButton = document.getElementById("snake-sfx-toggle");
  const timers = new Map();
  let audioContext = null;
  let soundEnabled = false;
  feedback.addEventListener("animationend", hideFeedback);
  document.body.addEventListener("animationend", (event) => {
    if (event.animationName === "snake-gameover-flash") {
      document.body.classList.remove("snake-game-over");
    }
  });
  let board = null;
  let score = 0;
  let nextStormScore = 10;
  let doublePointsActive = false;
  let doublePointsEndsAt = 0;
  let doublePointsRemaining = 0;
  let gameActive = false;
  let isPaused = false;

  function playTone(frequency, duration, startAt, endFrequency) {
    if (!soundEnabled || !audioContext || audioContext.state !== "running") return;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = "triangle";
    oscillator.frequency.setValueAtTime(frequency, startAt);
    if (endFrequency) {
      oscillator.frequency.exponentialRampToValueAtTime(
        endFrequency,
        startAt + duration,
      );
    }
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(0.07, startAt + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.addEventListener("ended", () => {
      oscillator.disconnect();
      gain.disconnect();
    }, { once: true });
    oscillator.start(startAt);
    oscillator.stop(startAt + duration + 0.01);
  }

  function playSound(effect) {
    if (!soundEnabled || !audioContext || audioContext.state !== "running") return;
    const now = audioContext.currentTime;
    if (effect === "pickup") {
      playTone(680, 0.09, now);
      playTone(920, 0.11, now + 0.07);
    } else if (effect === "golden") {
      playTone(660, 0.11, now);
      playTone(880, 0.11, now + 0.1);
      playTone(1180, 0.2, now + 0.2);
    } else if (effect === "storm") {
      playTone(480, 0.38, now, 170);
    } else if (effect === "game-over") {
      playTone(420, 0.42, now, 105);
    }
  }

  function updateSoundButton() {
    soundButton.textContent = soundEnabled ? "SFX ON" : "SFX OFF";
    soundButton.setAttribute("aria-pressed", String(soundEnabled));
    soundButton.setAttribute(
      "aria-label",
      soundEnabled ? "Mute sound effects" : "Enable sound effects",
    );
  }

  function focusGame() {
    if (board) board.getBoardContainer().focus();
  }

  function armTimer(name, timer) {
    timer.deadline = Date.now() + timer.remaining;
    timer.timeout = window.setTimeout(() => {
      if (timers.get(name) !== timer) return;
      timers.delete(name);
      timer.callback();
    }, timer.remaining);
  }

  function scheduleTimer(name, delay, callback) {
    cancelTimer(name);
    const timer = { callback, remaining: delay, deadline: 0, timeout: null };
    timers.set(name, timer);
    if (!isPaused) armTimer(name, timer);
  }

  function cancelTimer(name) {
    const timer = timers.get(name);
    if (!timer) return;
    if (timer.timeout !== null) window.clearTimeout(timer.timeout);
    timers.delete(name);
  }

  function clearTimers() {
    for (const name of timers.keys()) {
      const timer = timers.get(name);
      if (timer.timeout !== null) window.clearTimeout(timer.timeout);
    }
    timers.clear();
  }

  function pauseTimers() {
    isPaused = true;
    for (const timer of timers.values()) {
      if (timer.timeout === null) continue;
      window.clearTimeout(timer.timeout);
      timer.timeout = null;
      timer.remaining = Math.max(0, timer.deadline - Date.now());
    }
    if (doublePointsActive) {
      doublePointsRemaining = Math.max(0, doublePointsEndsAt - Date.now());
    }
  }

  function resumeTimers() {
    isPaused = false;
    if (doublePointsActive) {
      doublePointsEndsAt = Date.now() + doublePointsRemaining;
    }
    for (const [name, timer] of timers) {
      if (timer.timeout === null) armTimer(name, timer);
    }
  }

  function updateScore() {
    scoreElement.textContent = `SCORE ${score}`;
  }

  function showFeedback(text, isGolden, position) {
    feedback.textContent = text;
    feedback.hidden = false;
    feedback.className = "snake-feedback";
    feedback.style.animation = "none";
    feedback.offsetWidth;
    feedback.className = isGolden
      ? "snake-feedback snake-feedback-golden"
      : "snake-feedback snake-feedback-normal";
    feedback.style.animation = "";

    const field = document.querySelector(".snake-playing-field");
    if (field && position) {
      const rect = field.getBoundingClientRect();
      const scale = rect.width / field.offsetWidth;
      feedback.style.left = `${rect.left + (position.col - 1) * 20 * scale}px`;
      feedback.style.top = `${rect.top + (position.row - 1) * 20 * scale}px`;
    } else {
      feedback.style.left = "50%";
      feedback.style.top = "52px";
    }

  }

  function hideFeedback() {
    feedback.hidden = true;
    feedback.className = "snake-feedback";
  }

  function updateDoublePoints() {
    if (!doublePointsActive) return;
    doublePointsRemaining = Math.max(0, doublePointsEndsAt - Date.now());
    if (doublePointsRemaining === 0) {
      doublePointsActive = false;
      bonusElement.hidden = true;
      document.body.classList.remove("snake-double-points");
      return;
    }

    bonusCountdown.textContent = String(Math.ceil(doublePointsRemaining / 1000));
    scheduleTimer(
      "double-countdown",
      Math.min(1000, doublePointsRemaining),
      updateDoublePoints,
    );
  }

  function activateDoublePoints(position) {
    doublePointsActive = true;
    doublePointsRemaining = 10000;
    doublePointsEndsAt = Date.now() + doublePointsRemaining;
    const field = document.querySelector(".snake-playing-field");
    document.body.classList.remove("snake-golden-flash");
    if (field) void field.offsetWidth;
    document.body.classList.add("snake-double-points", "snake-golden-flash");
    bonusElement.hidden = false;
    showFeedback("2X POINTS!", true, position);
    updateDoublePoints();
    scheduleTimer("golden-flash", 650, () => {
      document.body.classList.remove("snake-golden-flash");
    });
  }

  function startSnowstorm() {
    const field = document.querySelector(".snake-playing-field");
    document.body.classList.remove("snake-snowstorm");
    if (field) void field.offsetWidth;
    document.body.classList.add("snake-snowstorm");
    stormElement.hidden = false;
    playSound("storm");
    scheduleTimer("snowstorm", 5000, () => {
      document.body.classList.remove("snake-snowstorm");
      stormElement.hidden = true;
    });
  }

  function scheduleBonusSpawn() {
    if (!gameActive) return;
    const delay = 15000 + Math.random() * 10000;
    scheduleTimer("bonus-spawn", delay, () => {
      if (gameActive && board.spawnBonusFood()) {
        scheduleTimer("bonus-expiry", 7000, () => board.clearBonusFood());
      }
      scheduleBonusSpawn();
    });
  }

  function onFoodCollected(position) {
    const points = doublePointsActive ? 2 : 1;
    score += points;
    updateScore();
    showFeedback(`✦ +${points}`, false, position);
    playSound("pickup");

    while (score >= nextStormScore) {
      nextStormScore += 10;
      startSnowstorm();
    }
  }

  function onBonusCollected(position) {
    cancelTimer("bonus-expiry");
    playSound("golden");
    activateDoublePoints(position);
  }

  soundButton.addEventListener("click", async () => {
    if (soundEnabled) {
      soundEnabled = false;
      updateSoundButton();
      focusGame();
      return;
    }

    const AudioContextType = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextType) {
      soundButton.textContent = "SFX N/A";
      soundButton.setAttribute("aria-label", "Sound effects are unavailable");
      focusGame();
      return;
    }

    try {
      if (!audioContext) audioContext = new AudioContextType();
      await audioContext.resume();
      soundEnabled = true;
      updateSoundButton();
      focusGame();
    } catch (error) {
      console.warn("Snake sound effects could not be enabled.", error);
      soundEnabled = false;
      soundButton.textContent = "SFX N/A";
      soundButton.setAttribute("aria-label", "Sound effects are unavailable");
      focusGame();
    }
  });
  updateSoundButton();

  window.addEventListener("pagehide", () => {
    if (audioContext && audioContext.state !== "closed") {
      audioContext.close().catch((error) => {
        console.warn("Snake audio context could not be closed.", error);
      });
    }
  }, { once: true });

  function reset() {
    clearTimers();
    gameActive = false;
    isPaused = false;
    score = 0;
    nextStormScore = 10;
    doublePointsActive = false;
    doublePointsEndsAt = 0;
    doublePointsRemaining = 0;
    bonusElement.hidden = true;
    stormElement.hidden = true;
    document.body.classList.remove(
      "snake-double-points",
      "snake-snowstorm",
      "snake-golden-flash",
      "snake-game-over",
    );
    hideFeedback();
    updateScore();
  }

  return {
    attach(boardInstance) {
      board = boardInstance;
    },
    onFoodCollected,
    onBonusCollected,
    onGameStart() {
      gameActive = true;
      isPaused = false;
      scheduleBonusSpawn();
    },
    onGameReset: reset,
    onGameEnd() {
      clearTimers();
      gameActive = false;
      doublePointsActive = false;
      bonusElement.hidden = true;
      stormElement.hidden = true;
      document.body.classList.remove(
        "snake-double-points",
        "snake-snowstorm",
        "snake-golden-flash",
      );
    },
    onPauseToggle(paused) {
      if (paused) pauseTimers();
      else resumeTimers();
    },
    onDeath() {
      document.body.classList.add("snake-game-over");
      playSound("game-over");
    },
  };
};
