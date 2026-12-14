(() => {
  "use strict";

  const AUDIO = {
    music: "assets/Final Countdown.mp3",
    ticking: "assets/ticking.mp3",
    explosion: "assets/explosion.mp3",
    airhorn: "assets/horn.mp3",
    voices: "assets/paketpanik_repliker/",
  };
  const STORAGE_KEY = "paketpanik-3-v1";
  const CONFIG = {
    minPlayers: 3,
    maxPlayers: 20,
    roundSeconds: [30, 120],
    commandIntervalMs: [7000, 16000],
    resetChance: 0.14,
    personalTaskChance: 0.24,
    giftPauseMs: 5000,
    intro04Segments: [
      "intro_04_a",
      "intro_04_b",
      "intro_04_c",
    ],
  };
  const DEBUG = new URLSearchParams(location.search).has("debug");
  const INTRO_FILES = [
    "intro_01", "intro_02", "intro_03", "intro_05", "intro_08",
  ];
  const READY_INTRO = "intro_09";
  const RULES = [
    "rule_bebis", "rule_robot", "rule_het", "rule_dans", "rule_slowmotion",
    "rule_tung", "rule_blick", "rule_hatt", "rule_finger", "rule_frysansikte",
    "rule_spaghetti", "rule_kliar", "rule_opera", "rule_fragor", "rule_bebisprat",
    "rule_le", "rule_misstanksam", "rule_kandis", "rule_forvirrad", "rule_hicka",
    "rule_tack", "rule_reverse", "rule_nedrakning", "rule_snabbare", "rule_sist",
    "rule_alla_raknar",
  ];
  const TASKS = [
    "task_komplimanger", "task_snurra", "task_knacka", "task_balans", "task_osynlig",
    "task_alien", "task_dodsscen", "task_skurk", "task_djur", "task_anklagelse",
    "task_ansikte", "task_besatt", "task_svimma", "task_helikopter", "task_joddla",
    "task_predikan", "task_agg", "task_mask", "task_kaktus", "task_snark",
    "task_puss", "task_sjunga", "task_krabba", "task_gurgla", "task_vissla",
  ];
  const CONFLICTS = [
    ["rule_snabbare", "rule_slowmotion"],
    ["rule_le", "rule_frysansikte"],
  ];
  const BETWEEN = {
    boom: Array.from({ length: 8 }, (_, i) => `between_boom_${String(i + 1).padStart(2, "0")}`),
    out: Array.from({ length: 4 }, (_, i) => `between_out_${String(i + 1).padStart(2, "0")}`),
    remaining: ["between_remaining_01", "between_remaining_02"],
    ready: Array.from({ length: 4 }, (_, i) => `between_ready_${String(i + 1).padStart(2, "0")}`),
  };
  const ROUND_STARTS = ["round_start_01", "round_start_02", "round_start_03"];
  const FINAL_INTRO = ["final_01", "final_02", "final_03", "final_05", "final_06", "final_04"];
  const GIFT_REMINDERS = ["gifts_reminder_01", "gifts_reminder_02", "gifts_reminder_03", "gifts_reminder_04"];

  const randomInteger = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
  const choose = (items) => items[randomInteger(0, items.length - 1)];
  const numberId = (number) => `number_${String(number).padStart(2, "0")}`;

  class PaketPanikController {
    constructor(root, options = {}) {
      this.root = root;
      this.onExit = options.onExit || (() => {});
      this.getMasterSoundEnabled = options.getMasterSoundEnabled || (() => false);
      this.audioElements = new Map();
      this.currentVoice = null;
      this.firstRoundStarting = false;
      this.musicDucked = false;
      this.wakeLock = null;
      this.missingAssets = new Set();
      this.diagnostics = new Set();
      this.state = this.initialState();
      this.bindEvents();
      this.restoreSavedGame();
      this.renderSetup();
      this.showStage(this.state.recoveryPhase ? "recovery" : "prepare");

      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden" && this.state.sessionActive && this.state.phase !== "paused") {
          this.pause("Spelet pausades automatiskt när sidan doldes.");
        }
      });
      window.addEventListener("pagehide", () => {
        if (this.state.sessionActive && this.state.phase !== "paused") this.pause("Sidan lämnades.");
      });

      if (DEBUG) {
        this.addDiagnostic("Airhorn-ljudet kommer från assets/horn.mp3.");
      }
    }

    initialState() {
      return {
        phase: "prepare",
        sessionActive: false,
        runId: 0,
        players: 6,
        activePlayers: 6,
        totalRounds: 5,
        normalRounds: 4,
        currentRound: 1,
        finalRound: false,
        finalDone: false,
        eliminationOrder: [],
        giftTurn: 1,
        giftOpeningDone: false,
        giftWaitResolve: null,
        giftDelayInterrupted: false,
        twistRevealed: false,
        twistChoice: null,
        direction: "right",
        activeRules: [],
        lastCommandId: null,
        commandTimer: null,
        commandDueAt: 0,
        commandRemainingMs: null,
        roundTimer: null,
        deadline: 0,
        remainingMs: 0,
        commandInFlight: false,
        pausedFrom: null,
        recoveryPhase: null,
        musicEnabled: true,
        resumeWaiters: [],
        giftTimer: null,
      };
    }

    bindEvents() {
      this.element("#panic-prepare-next").addEventListener("click", () => this.showPlayerSetup());
      this.element("#panic-player-minus").addEventListener("click", () => this.setPlayerCount(this.state.players - 1));
      this.element("#panic-player-plus").addEventListener("click", () => this.setPlayerCount(this.state.players + 1));
      this.element("#panic-setup-back").addEventListener("click", () => this.showStage("prepare"));
      this.element("#panic-start").addEventListener("click", () => this.start());
      this.element("#panic-ready").addEventListener("click", () => this.startFirstRound());
      this.element("#panic-pause").addEventListener("click", () => this.pause("Spelet pausades."));
      this.element("#panic-resume").addEventListener("click", () => this.resume());
      this.element("#panic-next-round").addEventListener("click", () => this.startNextRound());
      this.element("#panic-start-final").addEventListener("click", () => this.startFinal());
      this.element("#panic-recovery-action").addEventListener("click", () => this.continueRecoveredGame());
      this.element("#panic-recovery-abort").addEventListener("click", this.onExit);
      this.element("#panic-take-last").addEventListener("click", () => this.selectTwist("last"));
      this.element("#panic-steal-package").addEventListener("click", () => this.selectTwist("steal"));
      this.element("#panic-confirm-twist").addEventListener("click", () => this.confirmTwist());
      this.element("#panic-play-again").addEventListener("click", () => this.resetToSetup());

      ["#panic-abort", "#panic-abort-paused", "#panic-abort-between", "#panic-abort-final"]
        .forEach((selector) => this.element(selector).addEventListener("click", this.onExit));
      ["#panic-finished-menu", "#panic-error-menu"]
        .forEach((selector) => this.element(selector).addEventListener("click", () => {
          this.stopRun();
          this.onExit();
        }));
    }

    element(selector) {
      const element = this.root.querySelector(selector);
      if (!element) throw new Error(`Paketpanik element saknas: ${selector}`);
      return element;
    }

    showStage(name) {
      this.root.querySelectorAll(".panic-stage").forEach((stage) => {
        stage.hidden = stage.id !== `panic-stage-${name}`;
      });
      if (name === "playing") this.renderPlayingStage();
      if (name === "between") this.element("#panic-between-count").textContent = String(this.state.activePlayers);
      if (name === "gifts") this.renderGiftTurn();
      if (name === "twist-confirm") this.renderTwistConfirmation();
    }

    showSetup() {
      if (this.state.sessionActive || this.state.recoveryPhase) {
        this.showStage("recovery");
        return;
      }
      this.state.phase = "prepare";
      this.renderSetup();
      this.showStage("prepare");
    }

    showPlayerSetup() {
      if (!this.getMasterSoundEnabled()) {
        this.element("#panic-audio-warning").hidden = false;
        this.element("#panic-audio-warning").textContent = "Slå på ljudet med knappen uppe i hörnet för att fortsätta.";
        return;
      }
      this.element("#panic-audio-warning").hidden = true;
      this.state.phase = "setup";
      this.renderSetup();
      this.showStage("setup");
      this.element("#panic-player-minus").focus();
    }

    setPlayerCount(count) {
      this.state.players = Math.max(CONFIG.minPlayers, Math.min(CONFIG.maxPlayers, count));
      this.renderSetup();
    }

    renderSetup() {
      const players = this.state.players;
      this.state.totalRounds = players - 1;
      this.state.normalRounds = players - 2;
      this.element("#panic-player-count").value = String(players);
      this.element("#panic-player-count").textContent = String(players);
      this.element("#panic-round-count").textContent = String(this.state.totalRounds);
      this.element("#panic-player-minus").disabled = players <= CONFIG.minPlayers;
      this.element("#panic-player-plus").disabled = players >= CONFIG.maxPlayers;
      const enabled = this.getMasterSoundEnabled();
      this.element("#panic-start").disabled = !enabled;
      this.element("#panic-setup-audio-warning").hidden = enabled;
    }

    setMasterSoundEnabled(enabled) {
      this.refreshVolumes();
      if (!enabled && this.state.sessionActive && this.state.phase !== "paused") {
        this.pause("Ljudet stängdes av. Slå på ljudet och tryck på Återuppta.");
      }
      if (enabled) this.element("#panic-audio-warning").hidden = true;
      this.renderSetup();
    }

    isActive() {
      return this.state.sessionActive || Boolean(this.state.recoveryPhase);
    }

    voicePath(id) {
      return `${AUDIO.voices}${id}.wav`;
    }

    pathFor(id) {
      if (id === "music") return AUDIO.music;
      if (id === "ticking") return AUDIO.ticking;
      if (id === "explosion") return AUDIO.explosion;
      if (id === "airhorn") return AUDIO.airhorn;
      return this.voicePath(id);
    }

    layerFor(id) {
      if (id === "music" || id === "ticking") return id;
      if (id === "explosion" || id === "airhorn") return "effect";
      return "voice";
    }

    getAudio(id) {
      if (this.audioElements.has(id)) return this.audioElements.get(id);
      const audio = new Audio();
      audio.src = this.pathFor(id);
      audio.preload = "auto";
      audio.loop = id === "music" || id === "ticking";
      const record = { audio, layer: this.layerFor(id), wasPlaying: false };
      this.audioElements.set(id, record);
      this.refreshRecordVolume(record);
      return record;
    }

    volumeFor(layer) {
      if (!this.getMasterSoundEnabled()) return 0;
      if (layer === "music") return this.musicDucked ? .12 : .42;
      if (layer === "ticking") return .62;
      if (layer === "effect") return .9;
      return 1;
    }

    refreshRecordVolume(record) {
      record.audio.volume = this.volumeFor(record.layer);
    }

    refreshVolumes() {
      this.audioElements.forEach((record) => this.refreshRecordVolume(record));
    }

    addDiagnostic(message) {
      this.diagnostics.add(message);
      const panel = this.element("#panic-diagnostics");
      if (DEBUG) {
        panel.hidden = false;
        panel.replaceChildren(...[...this.diagnostics].map((text) => {
          const item = document.createElement("p");
          item.textContent = text;
          return item;
        }));
      }
      if (DEBUG) console.warn(`Paketpanik: ${message}`);
    }

    async preload(ids) {
      const results = await Promise.all([...new Set(ids)].map((id) => new Promise((resolve) => {
        const { audio } = this.getAudio(id);
        if (audio.error) {
          resolve(id);
          return;
        }
        if (audio.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
          resolve(null);
          return;
        }
        let settled = false;
        const finish = (missing) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timeout);
          audio.removeEventListener("loadeddata", loaded);
          audio.removeEventListener("error", failed);
          resolve(missing ? id : null);
        };
        const loaded = () => finish(false);
        const failed = () => finish(true);
        const timeout = window.setTimeout(() => finish(true), 12000);
        audio.addEventListener("loadeddata", loaded, { once: true });
        audio.addEventListener("error", failed, { once: true });
        audio.load();
      })));
      return results.filter(Boolean);
    }

    async start() {
      if (this.state.sessionActive) return;
      if (!this.getMasterSoundEnabled()) {
        this.element("#panic-setup-audio-warning").hidden = false;
        this.element("#panic-start").focus();
        return;
      }
      this.state.players = Math.max(CONFIG.minPlayers, Math.min(CONFIG.maxPlayers, this.state.players));
      this.state.activePlayers = this.state.players;
      this.state.currentRound = 1;
      this.state.eliminationOrder = [];
      this.state.finalDone = false;
      this.state.giftTurn = 1;
      this.state.giftOpeningDone = false;
      this.state.twistRevealed = false;
      this.state.twistChoice = null;
      this.state.activeRules = [];
      this.state.direction = "right";
      this.state.lastCommandId = null;
      this.state.sessionActive = true;
      this.state.recoveryPhase = null;
      const runId = ++this.state.runId;
      this.state.phase = "intro";
      this.showStage("loading");
      this.persist();
      const intro04Segments = Array.isArray(CONFIG.intro04Segments) ? CONFIG.intro04Segments : [];
      const introNumbers = [numberId(this.state.players), numberId(this.state.totalRounds)];
      const missing = await this.preload([...new Set([
        ...INTRO_FILES, READY_INTRO, ...intro04Segments, ...introNumbers,
      ])]);
      if (runId !== this.state.runId || !this.state.sessionActive) return;
      if (missing.length) {
        this.showAudioError(missing);
        return;
      }
      const completed = await this.playIntro(runId);
      if (!completed || runId !== this.state.runId || !this.state.sessionActive) return;
      this.state.phase = "ready";
      this.persist();
      this.showStage("intro");
      this.element("#panic-ready").focus();
    }

    async playIntro(runId) {
      this.persist();
      if (this.state.phase !== "paused") this.showStage("loading");
      for (const id of INTRO_FILES.slice(0, 3)) {
        if (!await this.playSequence([id], runId)) return false;
      }
      if (Array.isArray(CONFIG.intro04Segments) && CONFIG.intro04Segments.length === 3) {
        const [beforePlayers, betweenNumbers, afterRounds] = CONFIG.intro04Segments;
        const sequence = [beforePlayers, numberId(this.state.players), betweenNumbers,
          numberId(this.state.totalRounds), afterRounds].filter(Boolean);
        if (!await this.playSequence(sequence, runId)) return false;
      } else {
        if (!await this.playSequence(["intro_04"], runId)) return false;
      }
      for (const id of INTRO_FILES.slice(4)) {
        if (!await this.playSequence([id], runId)) return false;
      }
      return true;
    }

    async startFirstRound() {
      if (!this.state.sessionActive || this.state.phase !== "ready" || this.firstRoundStarting) return;
      if (!this.getMasterSoundEnabled()) {
        this.pause("Slå på ljudet och tryck på Återuppta.");
        return;
      }
      this.firstRoundStarting = true;
      const readyButton = this.element("#panic-ready");
      readyButton.disabled = true;
      const runId = this.state.runId;
      this.showStage("loading");
      try {
        const completed = await this.playSequence([READY_INTRO], runId);
        if (completed && runId === this.state.runId && this.state.sessionActive) {
          await this.activateRound(false, runId);
        }
      } finally {
        this.firstRoundStarting = false;
        if (this.state.phase === "ready") readyButton.disabled = false;
      }
    }

    roundDuration() {
      const [minimum, maximum] = CONFIG.roundSeconds;
      return randomInteger(minimum, maximum) * 1000;
    }

    async startNextRound() {
      if (!this.state.sessionActive || this.state.phase !== "between") return;
      const runId = this.state.runId;
      this.state.phase = "round-start";
      this.persist();
      this.showStage("loading");
      const completed = await this.playSequence([choose(ROUND_STARTS)], runId);
      if (completed && runId === this.state.runId && this.state.sessionActive) {
        await this.activateRound(false, runId);
      }
    }

    async startFinal() {
      if (!this.state.sessionActive || this.state.phase !== "final-ready") return;
      const runId = this.state.runId;
      this.state.phase = "final-start";
      this.persist();
      this.showStage("loading");
      const completed = await this.playSequence(["final_start_01"], runId);
      if (completed && runId === this.state.runId && this.state.sessionActive) {
        await this.activateRound(true, runId);
      }
    }

    async activateRound(finalRound, runId) {
      if (runId !== this.state.runId || !this.state.sessionActive) return;
      this.stopLoops();
      const loopIds = ["ticking"];
      if (this.state.musicEnabled) loopIds.push("music");
      for (const id of loopIds) {
        try {
          const record = this.getAudio(id);
          record.audio.currentTime = 0;
          record.audio.loop = true;
          record.audio.volume = this.volumeFor(record.layer);
          await record.audio.play();
        } catch (error) {
          this.showAudioError([id]);
          return;
        }
      }
      if (runId !== this.state.runId || !this.state.sessionActive) return;
      this.state.phase = finalRound ? "final-playing" : "playing";
      this.state.finalRound = finalRound;
      this.state.activeRules = [];
      this.state.direction = "right";
      this.state.lastCommandId = null;
      this.state.remainingMs = this.roundDuration();
      this.state.deadline = Date.now() + this.state.remainingMs;
      this.state.roundTimer = window.setTimeout(() => this.explode(runId), this.state.remainingMs);
      this.renderPlayingStage();
      this.showStage("playing");
      this.element("#panic-bomb-art").classList.add("is-active");
      this.scheduleNextCommand(runId);
      this.persist();
      this.requestWakeLock();
    }

    renderPlayingStage() {
      const finalRound = this.state.finalRound;
      this.element("#panic-round-label").textContent = finalRound
        ? `FINAL · RUNDA ${this.state.totalRounds} AV ${this.state.totalRounds}`
        : `RUNDA ${this.state.currentRound} AV ${this.state.totalRounds}`;
      this.element("#panic-active-players").textContent = String(this.state.activePlayers);
      this.element("#panic-bomb-art").classList.remove("is-active");
    }

    async requestWakeLock() {
      const status = this.element("#panic-wake-status");
      if (!("wakeLock" in navigator)) {
        status.textContent = "Webbläsaren kan inte hålla skärmen aktiv automatiskt. Håll telefonen upplåst.";
        return;
      }
      try {
        this.wakeLock = await navigator.wakeLock.request("screen");
        status.textContent = "Skärmen hålls aktiv. Håll telefonen hos spelledaren.";
        this.wakeLock.addEventListener("release", () => { this.wakeLock = null; });
      } catch {
        status.textContent = "Håll telefonen upplåst och nära spelarna.";
      }
    }

    async releaseWakeLock() {
      if (!this.wakeLock) return;
      const lock = this.wakeLock;
      this.wakeLock = null;
      try {
        await lock.release();
      } catch {
        this.addDiagnostic("Skärmlåset kunde inte släppas normalt.");
      }
    }

    randomCommandDelay() {
      return randomInteger(CONFIG.commandIntervalMs[0], CONFIG.commandIntervalMs[1]);
    }

    scheduleNextCommand(runId, delay = this.randomCommandDelay()) {
      if (!["playing", "final-playing"].includes(this.state.phase) ||
        runId !== this.state.runId || this.state.commandInFlight) return;
      if (Date.now() + delay >= this.state.deadline - 1500) return;
      this.state.commandDueAt = Date.now() + delay;
      this.state.commandTimer = window.setTimeout(() => {
        this.state.commandTimer = null;
        this.state.commandDueAt = 0;
        this.playRandomCommand(runId);
      }, delay);
      this.persist();
    }

    compatibleRules() {
      return RULES.filter((id) => {
        if (id !== "rule_reverse" && this.state.activeRules.includes(id)) return false;
        return !CONFLICTS.some(([first, second]) =>
          (id === first && this.state.activeRules.includes(second)) ||
          (id === second && this.state.activeRules.includes(first)));
      });
    }

    async playRandomCommand(runId) {
      if (!["playing", "final-playing"].includes(this.state.phase) || runId !== this.state.runId) return;
      this.state.commandInFlight = true;
      const canReset = this.state.activeRules.length > 0 || this.state.direction !== "right";
      const roll = Math.random();
      let completed = false;

      if (canReset && roll < CONFIG.resetChance) {
        await this.playOptionalEffect("airhorn");
        completed = await this.playSequence(["reset_01"], runId);
        if (completed) {
          this.state.activeRules = [];
          this.state.direction = "right";
        }
      } else if (roll < CONFIG.resetChance + CONFIG.personalTaskChance) {
        const task = choose(TASKS);
        this.state.lastCommandId = task;
        completed = await this.playSequence(["target_01", task], runId);
      } else {
        const compatible = this.compatibleRules();
        if (compatible.length) {
          const rule = choose(compatible);
          this.state.lastCommandId = rule;
          completed = await this.playSequence(["rule_allihopa", rule], runId);
          if (completed) {
            if (rule === "rule_reverse") {
              this.state.direction = this.state.direction === "right" ? "left" : "right";
            } else {
              this.state.activeRules.push(rule);
            }
          }
        }
      }

      if (runId !== this.state.runId || !this.state.sessionActive) return;
      this.state.commandInFlight = false;
      this.persist();
      if (completed && ["playing", "final-playing"].includes(this.state.phase)) {
        this.scheduleNextCommand(runId);
      }
    }

    async playOptionalEffect(id) {
      if (!this.getMasterSoundEnabled()) return false;
      const { audio } = this.getAudio(id);
      audio.volume = this.volumeFor("effect");
      audio.currentTime = 0;
      try {
        await audio.play();
        await new Promise((resolve) => {
          audio.addEventListener("ended", resolve, { once: true });
          audio.addEventListener("error", resolve, { once: true });
        });
        return true;
      } catch {
        this.reportMissing(id);
        return false;
      }
    }

    async playSequence(ids, runId) {
      for (const id of ids) {
        if (runId !== this.state.runId || !this.state.sessionActive ||
          !await this.waitUntilResumed(runId)) return false;
        try {
          const completed = await this.playVoice(id);
          if (!completed) return false;
        } catch {
          if (runId === this.state.runId) this.showAudioError([id]);
          return false;
        }
      }
      return true;
    }

    playVoice(id) {
      this.cancelVoice();
      const { audio } = this.getAudio(id);
      audio.loop = false;
      audio.pause();
      audio.currentTime = 0;
      audio.volume = this.volumeFor("voice");
      this.musicDucked = true;
      this.refreshVolumes();

      return new Promise((resolve, reject) => {
        let settled = false;
        const cleanup = () => {
          audio.removeEventListener("ended", onEnded);
          audio.removeEventListener("error", onError);
          if (this.currentVoice === clip) this.currentVoice = null;
          this.musicDucked = false;
          this.refreshVolumes();
        };
        const finish = (success, error) => {
          if (settled) return;
          settled = true;
          cleanup();
          if (error) reject(error);
          else resolve(success);
        };
        const onEnded = () => finish(true);
        const onError = () => {
          this.reportMissing(id);
          finish(false, new Error(id));
        };
        const clip = { audio, finish };
        this.currentVoice = clip;
        audio.addEventListener("ended", onEnded, { once: true });
        audio.addEventListener("error", onError, { once: true });
        audio.play().catch((error) => finish(false, error));
      });
    }

    cancelVoice() {
      if (!this.currentVoice) return;
      const clip = this.currentVoice;
      clip.audio.pause();
      clip.audio.currentTime = 0;
      clip.finish(false);
    }

    stopLoops() {
      ["music", "ticking"].forEach((id) => {
        const record = this.audioElements.get(id);
        if (record) {
          record.audio.pause();
          record.audio.currentTime = 0;
          record.wasPlaying = false;
        }
      });
    }

    pauseAudio() {
      this.audioElements.forEach((record) => {
        record.wasPlaying = !record.audio.paused && !record.audio.ended;
        if (record.wasPlaying) record.audio.pause();
      });
    }

    async resumeAudio() {
      this.refreshVolumes();
      for (const [id, record] of this.audioElements) {
        if (!record.wasPlaying) continue;
        record.wasPlaying = false;
        try {
          await record.audio.play();
        } catch {
          this.showAudioError([id]);
          return;
        }
      }
    }

    stopAudio() {
      this.cancelVoice();
      this.musicDucked = false;
      this.audioElements.forEach((record) => {
        record.audio.pause();
        record.audio.currentTime = 0;
        record.audio.loop = record.layer === "music" || record.layer === "ticking";
        record.wasPlaying = false;
      });
    }

    clearSchedulers() {
      if (this.state.roundTimer !== null) window.clearTimeout(this.state.roundTimer);
      if (this.state.commandTimer !== null) window.clearTimeout(this.state.commandTimer);
      if (this.state.giftTimer !== null) window.clearTimeout(this.state.giftTimer);
      if (this.state.giftWaitResolve) this.state.giftWaitResolve();
      this.state.roundTimer = null;
      this.state.commandTimer = null;
      this.state.giftTimer = null;
      this.state.giftWaitResolve = null;
      this.state.deadline = 0;
      this.state.commandDueAt = 0;
    }

    pause(reason) {
      if (!this.state.sessionActive || this.state.phase === "paused") return;
      const previousPhase = this.state.phase;
      this.state.pausedFrom = previousPhase;
      if (this.state.roundTimer !== null) {
        window.clearTimeout(this.state.roundTimer);
        this.state.roundTimer = null;
        this.state.remainingMs = Math.max(0, this.state.deadline - Date.now());
        this.state.deadline = 0;
      }
      if (this.state.commandTimer !== null) {
        window.clearTimeout(this.state.commandTimer);
        this.state.commandTimer = null;
        this.state.commandRemainingMs = Math.max(0, this.state.commandDueAt - Date.now());
        this.state.commandDueAt = 0;
      }
      if (this.state.giftTimer !== null) {
        window.clearTimeout(this.state.giftTimer);
        this.state.giftTimer = null;
        this.state.giftDelayInterrupted = true;
        if (this.state.giftWaitResolve) {
          this.state.giftWaitResolve();
          this.state.giftWaitResolve = null;
        }
      }
      this.pauseAudio();
      this.releaseWakeLock();
      this.state.phase = "paused";
      this.element("#panic-pause-reason").textContent =
        `${reason} Bombens timer och allt ljud är pausat.`;
      this.persist();
      this.showStage("paused");
    }

    async resume() {
      if (this.state.phase !== "paused" || !this.state.pausedFrom) return;
      if (!this.getMasterSoundEnabled()) {
        this.element("#panic-pause-reason").textContent = "Slå på ljudet innan spelet återupptas.";
        return;
      }
      const phase = this.state.pausedFrom;
      this.state.phase = phase;
      this.state.pausedFrom = null;
      if (["playing", "final-playing"].includes(phase)) {
        const runId = this.state.runId;
        this.state.deadline = Date.now() + this.state.remainingMs;
        this.state.roundTimer = window.setTimeout(() => this.explode(runId), this.state.remainingMs);
        if (!this.state.commandInFlight) {
          this.scheduleNextCommand(runId, this.state.commandRemainingMs ?? this.randomCommandDelay());
        }
        this.state.commandRemainingMs = null;
      }
      this.persist();
      this.showStage(this.stageForPhase(phase));
      await this.resumeAudio();
      if (this.state.phase !== phase) return;
      this.resolveResumeWaiters();
      if (["playing", "final-playing"].includes(phase)) this.requestWakeLock();
      if (phase === "gifts" && this.state.giftDelayInterrupted) {
        this.state.giftDelayInterrupted = false;
        this.continueGiftDistribution(this.state.runId);
      }
    }

    stageForPhase(phase) {
      if (phase === "ready") return this.firstRoundStarting ? "loading" : "intro";
      if (phase === "between") return "between";
      if (phase === "final-ready") return "final-setup";
      if (phase === "gifts") return "gifts";
      if (phase === "twist-choice") return "twist";
      if (phase === "twist-confirm") return "twist-confirm";
      if (phase === "finished") return "finished";
      if (phase === "error") return "error";
      if (phase === "explosion") return "explosion";
      if (phase === "final-intro" || phase === "intro" || phase === "round-start" || phase === "final-start") {
        return "loading";
      }
      return "playing";
    }

    waitUntilResumed(runId) {
      if (runId !== this.state.runId || !this.state.sessionActive) return Promise.resolve(false);
      if (this.state.phase !== "paused") return Promise.resolve(true);
      return new Promise((resolve) => this.state.resumeWaiters.push({ runId, resolve }));
    }

    resolveResumeWaiters() {
      const waiters = this.state.resumeWaiters.splice(0);
      waiters.forEach(({ runId, resolve }) => {
        resolve(runId === this.state.runId && this.state.sessionActive && this.state.phase !== "paused");
      });
    }

    async explode(runId) {
      if (!["playing", "final-playing"].includes(this.state.phase) || runId !== this.state.runId) return;
      const finalRound = this.state.finalRound;
      this.clearSchedulers();
      this.state.runId += 1;
      const explosionRunId = this.state.runId;
      this.state.commandInFlight = false;
      this.state.phase = "explosion";
      this.stopAudio();
      this.releaseWakeLock();
      this.showStage("explosion");
      this.persist();

      await this.completeExplosion(explosionRunId, finalRound);
    }

    async completeExplosion(explosionRunId, finalRound) {
      const explosion = this.getAudio("explosion").audio;
      explosion.loop = false;
      explosion.volume = this.volumeFor("effect");
      try {
        await explosion.play();
        await new Promise((resolve, reject) => {
          explosion.addEventListener("ended", resolve, { once: true });
          explosion.addEventListener("error", reject, { once: true });
        });
      } catch {
        this.reportMissing("explosion");
      }
      if (explosionRunId !== this.state.runId || !this.state.sessionActive) return;

      if (finalRound) {
        this.state.eliminationOrder.push({ placement: 2, elimination: this.state.eliminationOrder.length + 1 });
        this.state.eliminationOrder.push({ placement: 1, elimination: this.state.eliminationOrder.length + 1 });
        this.state.finalDone = true;
        this.state.activePlayers = 1;
        this.state.phase = "final-outcome";
        this.persist();
        await this.playSequence(["final_07", "final_08"], explosionRunId);
        if (explosionRunId === this.state.runId && this.state.sessionActive) {
          await this.beginGiftDistribution(explosionRunId);
        }
        return;
      }

      this.state.activePlayers -= 1;
      const placement = this.state.players - this.state.eliminationOrder.length;
      this.state.eliminationOrder.push({ placement, elimination: this.state.eliminationOrder.length + 1 });
      this.state.currentRound += 1;
      this.state.activeRules = [];
      this.state.direction = "right";
      this.state.phase = "between";
      this.persist();
      await this.playBetweenRound(explosionRunId);
    }

    async playBetweenRound(runId) {
      const ids = [
        choose(BETWEEN.boom),
        choose(BETWEEN.out),
        numberId(this.state.activePlayers),
        choose(BETWEEN.remaining),
        choose(BETWEEN.ready),
      ];
      this.state.phase = "between";
      this.persist();
      this.showStage("between");
      this.element("#panic-next-round").disabled = true;
      const completed = await this.playSequence(ids, runId);
      if (!completed || runId !== this.state.runId || !this.state.sessionActive) return;
      if (this.state.activePlayers === 2) {
        await this.beginFinalIntroduction(runId);
        return;
      }
      this.element("#panic-next-round").disabled = false;
      this.element("#panic-next-round").focus();
    }

    async beginFinalIntroduction(runId) {
      this.state.phase = "final-intro";
      this.state.finalRound = true;
      this.element("#panic-start-final").disabled = true;
      this.persist();
      this.showStage("loading");
      const completed = await this.playSequence(FINAL_INTRO, runId);
      if (!completed || runId !== this.state.runId || !this.state.sessionActive) return;
      this.state.phase = "final-ready";
      this.persist();
      this.element("#panic-start-final").disabled = false;
      this.showStage("final-setup");
      this.element("#panic-start-final").focus();
    }

    async beginGiftDistribution(runId) {
      this.state.phase = "gifts";
      this.state.giftTurn = 1;
      this.state.giftOpeningDone = false;
      this.state.twistRevealed = false;
      this.state.twistChoice = null;
      this.persist();
      this.showStage("gifts");
      const completed = await this.playSequence(["gifts_01"], runId);
      if (!completed || runId !== this.state.runId || !this.state.sessionActive) return;
      this.state.giftOpeningDone = true;
      this.persist();
      await this.continueGiftDistribution(runId);
    }

    renderGiftTurn() {
      const turn = Math.min(this.state.giftTurn, this.state.players);
      this.element("#panic-gift-turn").textContent = `PLACERING ${turn} AV ${this.state.players} · VÄLJ ETT PAKET`;
    }

    async waitGiftPause(runId) {
      if (runId !== this.state.runId || this.state.phase !== "gifts") return false;
      await new Promise((resolve) => {
        this.state.giftWaitResolve = resolve;
        this.state.giftTimer = window.setTimeout(() => {
          this.state.giftTimer = null;
          this.state.giftWaitResolve = null;
          resolve();
        }, CONFIG.giftPauseMs);
      });
      return runId === this.state.runId && this.state.phase === "gifts";
    }

    async continueGiftDistribution(runId) {
      if (!this.state.sessionActive || this.state.phase !== "gifts" || runId !== this.state.runId) return;
      if (!this.state.giftOpeningDone) {
        const opened = await this.playSequence(["gifts_01"], runId);
        if (!opened || runId !== this.state.runId) return;
        this.state.giftOpeningDone = true;
      }

      while (this.state.giftTurn <= this.state.players && runId === this.state.runId &&
        this.state.sessionActive && this.state.phase === "gifts") {
        const turn = this.state.giftTurn;
        this.renderGiftTurn();
        if (turn === this.state.players) {
          this.persist();
          this.showStage("loading");
          const announced = await this.playSequence(["gifts_05"], runId);
          if (!announced || runId !== this.state.runId) return;
          await this.beginTwist(runId);
          return;
        }

        const prompt = turn === 1
          ? ["gifts_02"]
          : turn === 2
            ? ["gifts_03"]
            : [choose(Array.from({ length: 8 }, (_, i) => `gifts_04_${String(i + 1).padStart(2, "0")}`)), numberId(turn)];
        this.state.phase = "gifts";
        this.persist();
        const completed = await this.playSequence(prompt, runId);
        if (!completed || runId !== this.state.runId || !this.state.sessionActive) return;

        this.state.giftTurn = turn + 1;
        const reminderIndex = Math.floor(turn / 4) - 1;
        const useReminder = turn >= 4 && turn % 4 === 0;
        const reminder = useReminder ? GIFT_REMINDERS[reminderIndex % GIFT_REMINDERS.length] : null;
        this.persist();
        if (await this.waitGiftPause(runId) === false) return;
        if (reminder) {
          if (!await this.playSequence([reminder], runId)) return;
          if (await this.waitGiftPause(runId) === false) return;
        }
      }
    }

    async beginTwist(runId) {
      this.state.phase = "twist-reveal";
      this.state.twistRevealed = true;
      this.persist();
      this.showStage("loading");
      const completed = await this.playSequence(["twist_01", "twist_02", "twist_03", "twist_04", "twist_05"], runId);
      if (!completed || runId !== this.state.runId || !this.state.sessionActive) return;
      this.state.phase = "twist-choice";
      this.persist();
      this.showStage("twist");
      this.element("#panic-take-last").focus();
    }

    selectTwist(choice) {
      if (this.state.phase !== "twist-choice" || !["last", "steal"].includes(choice)) return;
      this.state.twistChoice = choice;
      this.state.phase = "twist-confirm";
      this.persist();
      this.showStage("twist-confirm");
      this.element("#panic-confirm-twist").focus();
    }

    renderTwistConfirmation() {
      this.element("#panic-twist-confirm-message").textContent = this.state.twistChoice === "steal"
        ? "Bekräfta när paketet har stulits och den bestulna har fått det sista paketet."
        : "Bekräfta när det sista paketet har valts.";
    }

    async confirmTwist() {
      if (this.state.phase !== "twist-confirm" || !this.state.twistChoice) return;
      const runId = this.state.runId;
      this.state.phase = "twist-finish";
      this.persist();
      this.showStage("loading");
      const completed = await this.playSequence(["twist_06"], runId);
      if (completed && runId === this.state.runId) this.finishTwist(runId);
    }

    finishTwist(runId) {
      if (runId !== this.state.runId) return;
      this.state.phase = "finished";
      this.state.sessionActive = false;
      this.state.finalDone = true;
      this.persist();
      this.showStage("finished");
    }

    async continueRecoveredGame() {
      const phase = this.state.recoveryPhase;
      if (!phase) return;
      if (phase !== "finished" && !this.getMasterSoundEnabled()) {
        this.element("#panic-recovery-message").textContent =
          "Slå på ljudet med knappen uppe i hörnet innan du fortsätter.";
        return;
      }
      this.state.recoveryPhase = null;
      if (phase === "finished") {
        this.state.sessionActive = false;
        this.state.phase = "finished";
        this.showStage("finished");
        return;
      }
      this.state.sessionActive = true;
      const runId = ++this.state.runId;
      if (phase === "playing" || phase === "final-playing") {
        this.state.phase = phase;
        this.state.activeRules = [];
        this.state.direction = "right";
        await this.startRoundAfterRecovery(phase === "final-playing", runId);
        return;
      }
      if (phase === "intro" || phase === "round-start" || phase === "final-start") {
        this.state.phase = "loading";
        this.persist();
        this.showStage("loading");
        if (phase === "intro") {
          const completed = await this.playIntro(runId);
          if (completed && runId === this.state.runId) {
            this.state.phase = "ready";
            this.persist();
            this.showStage("intro");
          }
        } else if (phase === "final-start") {
          this.state.phase = "final-ready";
          this.persist();
          this.showStage("final-setup");
        } else {
          this.state.phase = "between";
          this.persist();
          this.showStage("between");
        }
        return;
      }
      if (phase === "finished") {
        this.state.sessionActive = false;
        this.state.phase = "finished";
        this.showStage("finished");
        return;
      }
      this.state.phase = phase;
      this.persist();
      if (phase === "explosion") await this.completeExplosion(runId, this.state.finalRound);
      else if (phase === "final-outcome") {
        const completed = await this.playSequence(["final_07", "final_08"], runId);
        if (completed && runId === this.state.runId) await this.beginGiftDistribution(runId);
      }
      else if (phase === "twist-finish") {
        const completed = await this.playSequence(["twist_06"], runId);
        if (completed) this.finishTwist(runId);
      }
      else if (phase === "between") await this.playBetweenRound(runId);
      else if (phase === "final-intro") await this.beginFinalIntroduction(runId);
      else if (phase === "gifts") await this.continueGiftDistribution(runId);
      else if (phase === "twist-reveal") await this.beginTwist(runId);
      else this.showStage(this.stageForPhase(phase));
    }

    async startRoundAfterRecovery(finalRound, runId) {
      this.state.phase = "loading";
      this.persist();
      this.showStage("loading");
      const cue = finalRound ? "final_start_01" : choose(ROUND_STARTS);
      const completed = await this.playSequence([cue], runId);
      if (completed && runId === this.state.runId) await this.activateRound(finalRound, runId);
    }

    restoreSavedGame() {
      let saved;
      try {
        saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      } catch (error) {
        this.addDiagnostic(`Sparningen kunde inte läsas: ${error.message}`);
        return;
      }
      if (!saved || typeof saved !== "object" || saved.version !== 1 ||
        !Number.isInteger(saved.players) || saved.players < CONFIG.minPlayers ||
        saved.players > CONFIG.maxPlayers || !Array.isArray(saved.eliminationOrder)) return;
      Object.assign(this.state, saved);
      this.state.runId = 0;
      this.state.roundTimer = null;
      this.state.commandTimer = null;
      this.state.giftTimer = null;
      this.state.resumeWaiters = [];

      if (saved.phase === "finished" && saved.finalDone) {
        this.state.sessionActive = false;
        this.state.recoveryPhase = "finished";
      } else if (saved.sessionActive) {
        const interruptedPhase = saved.phase === "paused" ? saved.pausedFrom : saved.phase;
        this.state.sessionActive = true;
        this.state.recoveryPhase = interruptedPhase || "setup";
        this.state.phase = "recovery";
        this.element("#panic-recovery-message").textContent =
          interruptedPhase === "playing" || interruptedPhase === "final-playing"
            ? "En aktiv runda avbröts. Starta om rundan; den tidigare bombtiden fortsätter inte i bakgrunden."
            : "Spelet kan fortsätta från den senast sparade delen.";
        this.element("#panic-recovery-action").textContent =
          interruptedPhase === "playing" || interruptedPhase === "final-playing"
            ? "STARTA OM AVBRUTEN RUNDA"
            : interruptedPhase === "finished" ? "VISA SPELET" : "FORTSÄTT SPELET";
      } else if (saved.phase === "finished") {
        this.state.recoveryPhase = "finished";
        this.state.phase = "finished";
      }
      if (saved.phase === "final-outcome" && saved.finalDone) {
        this.state.sessionActive = true;
        this.state.recoveryPhase = "final-outcome";
        this.state.phase = "recovery";
        this.element("#panic-recovery-message").textContent = "Finalen är avgjord. Fortsätt med den sparade paketutdelningen.";
        this.element("#panic-recovery-action").textContent = "FORTSÄTT SPELET";
      }
      this.renderSetup();
    }

    persist() {
      const snapshot = {
        version: 1,
        phase: this.state.phase,
        sessionActive: this.state.sessionActive,
        players: this.state.players,
        activePlayers: this.state.activePlayers,
        totalRounds: this.state.totalRounds,
        normalRounds: this.state.normalRounds,
        currentRound: this.state.currentRound,
        finalRound: this.state.finalRound,
        finalDone: this.state.finalDone,
        eliminationOrder: this.state.eliminationOrder,
        giftTurn: this.state.giftTurn,
        giftOpeningDone: this.state.giftOpeningDone,
        twistRevealed: this.state.twistRevealed,
        twistChoice: this.state.twistChoice,
        direction: this.state.direction,
        activeRules: this.state.activeRules,
        lastCommandId: this.state.lastCommandId,
        pausedFrom: this.state.pausedFrom,
      };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
      } catch (error) {
        this.addDiagnostic(`Spelet kunde inte sparas lokalt: ${error.message}`);
      }
    }

    async showAudioError(ids) {
      this.clearSchedulers();
      this.stopAudio();
      this.releaseWakeLock();
      this.state.sessionActive = false;
      this.state.phase = "error";
      this.persist();
      const list = this.element("#panic-missing-assets");
      list.replaceChildren();
      [...new Set(ids)].forEach((id) => {
        const item = document.createElement("li");
        item.textContent = this.pathFor(id);
        list.append(item);
        this.reportMissing(id);
      });
      this.showStage("error");
    }

    reportMissing(id) {
      if (this.missingAssets.has(id)) return;
      this.missingAssets.add(id);
      const message = `Saknad eller ospelbar ljudfil: ${this.pathFor(id)}`;
      console.error(`Paketpanik saknar ljud-ID ${id}: ${this.pathFor(id)}`);
      if (DEBUG) {
        this.addDiagnostic(message);
      }
    }

    async requestWakeLockWhenVisible() {
      if (document.visibilityState === "visible" && this.state.phase === "playing") {
        await this.requestWakeLock();
      }
    }

    resetToSetup() {
      this.stopRun();
      this.state = this.initialState();
      this.renderSetup();
      this.showStage("prepare");
      this.element("#panic-audio-warning").hidden = true;
      this.element("#panic-setup-audio-warning").hidden = true;
    }

    stopRun() {
      this.state.runId += 1;
      this.clearSchedulers();
      this.stopAudio();
      this.releaseWakeLock();
      this.state.sessionActive = false;
      this.state.commandInFlight = false;
      this.state.activeRules = [];
      this.state.pausedFrom = null;
      this.state.recoveryPhase = null;
      this.resolveResumeWaiters();
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch (error) {
        this.addDiagnostic(`Sparningen kunde inte rensas: ${error.message}`);
      }
    }
  }

  window.PaketPanikController = PaketPanikController;
})();
