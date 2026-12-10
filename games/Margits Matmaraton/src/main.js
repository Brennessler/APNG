/**
 * @module main
 * Entry point.  Bootstraps the canvas, starts the fixed-timestep game loop,
 * and delegates all logic to the Game class.
 *
 * Game loop pattern:
 *   - Fixed physics timestep: 1/60 s (FIXED_DT)
 *   - Accumulator absorbs leftover time between rAF frames
 *   - Rendering happens once per rAF frame (after physics updates)
 */

import { Game }      from './game.js';
import { clearFrame } from './input.js';
import { FIXED_DT, CANVAS_W, CANVAS_H } from './constants.js';
import { LEVEL_DATA } from './levelData.js';

// ---------------------------------------------------------------------------
// Canvas setup
// ---------------------------------------------------------------------------

const canvas = document.getElementById('gameCanvas');
const ctx    = canvas.getContext('2d');
const startScreen = document.getElementById('start-screen');
const startButton = document.getElementById('start-button');
const gameMessageScreen = document.getElementById('game-message');
const gameMessageTitle = document.getElementById('game-message-title');
const gameMessageBody = document.getElementById('game-message-body');
const gameMessageControls = document.getElementById('game-message-controls');
const gameMessageOk = document.getElementById('game-message-ok');
const endScreen = document.getElementById('end-screen');
const endTitle = document.getElementById('end-title');
const endStats = document.getElementById('end-stats');
const endOk = document.getElementById('end-ok');
const SCOREBOARD_STORAGE_KEY = 'margitsMatmaratonLastRun';
const END_DIALOG_TRANSITION_MS = 800;
let editorEnabled = false;
let debugSaveHandle = null;
let savedEndingSnapshot = null;
let displayedEndingMessageIndex = null;
let displayedGameMessageId = null;
let endDialogTransitioning = false;
let endReturnPending = false;

canvas.width  = CANVAS_W;
canvas.height = CANVAS_H;
canvas.tabIndex = -1;

// Crisp pixel rendering
ctx.imageSmoothingEnabled = false;

// ---------------------------------------------------------------------------
// Game instance
// ---------------------------------------------------------------------------

const debugLevel = new URLSearchParams(location.search).has('debug');
const game = debugLevel ? new Game(ctx, { debugLevel }) : new Game(ctx);

function setupDebugPanel() {
  if (!game.debugEnabled) return;
  const panel = document.getElementById('debug-panel');
  const levelSelect = document.getElementById('debug-level');
  const checkpointSelect = document.getElementById('debug-checkpoint');
  const status = document.getElementById('debug-status');
  const editor = document.getElementById('debug-editor');
  const isFormFieldFocused = () =>
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
  LEVEL_DATA.forEach((level, index) => {
    const option = document.createElement('option');
    option.value = String(index);
    option.textContent = level.name;
    levelSelect.appendChild(option);
  });
  const updateCheckpoints = () => {
    checkpointSelect.replaceChildren();
    const start = document.createElement('option');
    start.value = '-1';
    start.textContent = 'Banans start';
    checkpointSelect.appendChild(start);
    (LEVEL_DATA[Number(levelSelect.value)].checkpoints ?? []).forEach((checkpoint, index) => {
      const option = document.createElement('option');
      option.value = String(index);
      option.textContent = `Checkpoint ${index + 1} – kolumn ${checkpoint.x}, rad ${checkpoint.y ?? 10}`;
      checkpointSelect.appendChild(option);
    });
  };
  levelSelect.addEventListener('change', updateCheckpoints);
  updateCheckpoints();
  const selectedAbilities = () => [
    document.getElementById('debug-double-jump').checked,
    document.getElementById('debug-cigarette').checked
  ];
  document.getElementById('debug-start').addEventListener('click', () => {
    try {
      game.startDebugLevel(Number(levelSelect.value), Number(checkpointSelect.value), ...selectedAbilities());
      editorEnabled = false;
      document.getElementById('debug-editor-mode').value = 'draw';
      document.getElementById('debug-grab-help').hidden = true;
      document.body.classList.remove('debug-grab-mode');
      document.getElementById('debug-edit-toggle').checked = false;
      const isLevelFour = Number(levelSelect.value) === 3;
      for (const id of ['debug-edit-toggle', 'debug-editor-tool', 'debug-focus-column',
        'debug-launch-direction', 'debug-launch-arc', 'debug-launch-length',
        'debug-boost-speed', 'debug-boost-direction',
        'debug-spinner-speed', 'debug-spinner-arm', 'debug-spinner-radius',
        'debug-enemy-type', 'debug-enemy-speed', 'debug-enemy-jump-force',
        'debug-enemy-jump-interval', 'debug-object-start-time', 'debug-launch-spin',
        'debug-editor-mode', 'debug-load']) {
        document.getElementById(id).disabled = !isLevelFour;
      }
      if (Number(levelSelect.value) === 3) {
        const autoSequenceEnabled = LEVEL_DATA[3].autoSequence?.autopilot === true;
        document.getElementById('debug-auto-sequence').checked = autoSequenceEnabled;
        game.setDebugAutoSequence(autoSequenceEnabled);
      }
      document.getElementById('debug-auto-sequence').disabled = Number(levelSelect.value) !== 3;
      document.getElementById('debug-focus').disabled = Number(levelSelect.value) !== 3;
      document.getElementById('debug-test').disabled = Number(levelSelect.value) !== 3;
      document.getElementById('debug-undo').disabled = true;
      document.getElementById('debug-save').disabled = Number(levelSelect.value) !== 3;
      document.getElementById('debug-checkpoint-save').disabled = true;
      document.getElementById('debug-checkpoint-start').disabled = !game.hasDebugTestCheckpoint;
      document.getElementById('debug-apply-selection').disabled = true;
      document.getElementById('debug-selected-object').textContent =
        'Inget objekt markerat. Klicka på en streckad ram i Grab-läget.';
      status.textContent = '';
      startScreen.hidden = true;
      canvas.focus();
    } catch (error) {
      status.textContent = `Kunde inte starta banan: ${error.message}`;
    }
  });
  document.getElementById('debug-apply-abilities').addEventListener('click', () => {
    try {
      game.setDebugAbilities(...selectedAbilities());
      status.textContent = 'Förmågorna är uppdaterade.';
      canvas.focus();
    } catch (error) {
      status.textContent = `Kunde inte ändra förmågorna: ${error.message}`;
    }
  });
  document.getElementById('debug-edit-toggle').addEventListener('change', event => {
    try {
      game.setDebugEditorEnabled(event.target.checked);
      editorEnabled = event.target.checked;
      if (editorEnabled) game.setDebugGrabMode(document.getElementById('debug-editor-mode').value === 'grab');
      document.getElementById('debug-undo').disabled = !game.canUndoDebugEdit;
      document.getElementById('debug-test').textContent = editorEnabled ? 'Provspela härifrån' : 'Testa / fortsätt';
      status.textContent = editorEnabled
        ? 'Editläge aktivt: Rita placerar verktyg. Välj Grab för att markera objekt eller panorera.'
        : 'Editläge av. Spelet fortsätter med vald spelkontroll.';
      document.getElementById('debug-editor-mode').disabled = !editorEnabled;
      document.getElementById('debug-grab-help').hidden =
        !editorEnabled || document.getElementById('debug-editor-mode').value !== 'grab';
      document.body.classList.toggle('debug-grab-mode',
        editorEnabled && document.getElementById('debug-editor-mode').value === 'grab');
      document.getElementById('debug-editor-tool').disabled =
        !editorEnabled || document.getElementById('debug-editor-mode').value !== 'draw';
      document.getElementById('debug-focus-column').disabled = !editorEnabled;
      document.getElementById('debug-launch-direction').disabled = !editorEnabled;
      document.getElementById('debug-launch-arc').disabled = !editorEnabled;
      document.getElementById('debug-launch-length').disabled = !editorEnabled;
      document.getElementById('debug-boost-speed').disabled = !editorEnabled;
      document.getElementById('debug-boost-direction').disabled = !editorEnabled;
      document.getElementById('debug-spinner-speed').disabled = !editorEnabled;
      document.getElementById('debug-spinner-arm').disabled = !editorEnabled;
      document.getElementById('debug-spinner-radius').disabled = !editorEnabled;
      document.getElementById('debug-enemy-type').disabled = !editorEnabled;
      document.getElementById('debug-enemy-speed').disabled = !editorEnabled;
      document.getElementById('debug-enemy-jump-force').disabled = !editorEnabled;
      document.getElementById('debug-enemy-jump-interval').disabled = !editorEnabled;
      document.getElementById('debug-object-start-time').disabled = !editorEnabled;
      document.getElementById('debug-launch-spin').disabled = !editorEnabled;
      document.getElementById('debug-load').disabled = !editorEnabled;
      document.getElementById('debug-checkpoint-save').disabled = !editorEnabled;
      document.getElementById('debug-checkpoint-start').disabled = !game.hasDebugTestCheckpoint;
      document.getElementById('debug-auto-sequence').disabled = !editorEnabled;
      document.getElementById('debug-focus').disabled = !editorEnabled;
      document.getElementById('debug-test').disabled = !editorEnabled;
      document.getElementById('debug-apply-selection').disabled = true;
      document.getElementById('debug-selected-object').textContent =
        'Inget objekt markerat. Klicka på en streckad ram i Grab-läget.';
      canvas.focus();
    } catch (error) {
      event.target.checked = false;
      editorEnabled = false;
      status.textContent = error.message;
    }
  });
  document.getElementById('debug-focus').addEventListener('click', () => {
    try {
      game.focusDebugColumn(Number(document.getElementById('debug-focus-column').value));
    } catch (error) {
      status.textContent = error.message;
    }
  });
  document.getElementById('debug-auto-sequence').addEventListener('change', event => {
    try {
      game.setDebugAutoSequence(event.target.checked);
      status.textContent = event.target.checked
        ? 'Autopiloten är aktiverad.'
        : 'Manuell testning aktiverad. Spinnerträffar samt launch- och boostzoner fungerar.';
    } catch (error) {
      status.textContent = error.message;
    }
  });
  document.getElementById('debug-test').addEventListener('click', () => {
    if (editorEnabled) {
      document.getElementById('debug-edit-toggle').checked = false;
      document.getElementById('debug-edit-toggle').dispatchEvent(new Event('change'));
    }
    canvas.focus();
  });
  const undoButton = document.getElementById('debug-undo');
  undoButton.addEventListener('click', () => {
    if (game.undoDebugEdit()) {
      status.textContent = 'Senaste ändringen ångrades.';
      undoButton.disabled = !game.canUndoDebugEdit;
    }
  });
  document.addEventListener('keydown', event => {
    if (!editorEnabled || !(event.ctrlKey || event.metaKey) || event.shiftKey ||
        event.key.toLowerCase() !== 'z' ||
        isFormFieldFocused() ||
        !game.canUndoDebugEdit) return;
    event.preventDefault();
    undoButton.click();
  });
  document.addEventListener('keydown', event => {
    if (event.code !== 'KeyP' || event.repeat || event.ctrlKey || event.metaKey ||
        event.altKey || event.shiftKey || isFormFieldFocused() ||
        !game.canToggleDebugEditor) return;
    event.preventDefault();
    const toggle = document.getElementById('debug-edit-toggle');
    toggle.checked = !toggle.checked;
    toggle.dispatchEvent(new Event('change'));
  });
  document.addEventListener('keydown', event => {
    if (event.code !== 'Enter' || event.repeat || event.ctrlKey || event.metaKey ||
        event.altKey || event.shiftKey || isFormFieldFocused() ||
        document.activeElement?.tagName === 'BUTTON' || !editorEnabled) return;
    event.preventDefault();
    editorMode.value = editorMode.value === 'draw' ? 'grab' : 'draw';
    editorMode.dispatchEvent(new Event('change'));
  });
  document.addEventListener('keydown', event => {
    if (event.code !== 'KeyR' || event.repeat || event.ctrlKey || event.metaKey ||
        event.altKey || event.shiftKey || isFormFieldFocused() ||
        Number(levelSelect.value) !== 3 || !game.hasDebugTestCheckpoint) return;
    const restartButton = document.getElementById('debug-checkpoint-start');
    if (restartButton.disabled) return;
    event.preventDefault();
    restartButton.click();
  });
  document.getElementById('debug-save').addEventListener('click', saveDebugDesign);
  const editorMode = document.getElementById('debug-editor-mode');
  const editorTool = document.getElementById('debug-editor-tool');
  editorMode.addEventListener('change', () => {
    game.setDebugGrabMode(editorMode.value === 'grab');
    loadSelection(null);
    editorTool.disabled = !editorEnabled || editorMode.value !== 'draw';
    document.getElementById('debug-grab-help').hidden = editorMode.value !== 'grab';
    document.body.classList.toggle('debug-grab-mode', editorMode.value === 'grab');
    status.textContent = editorMode.value === 'grab'
      ? 'Grab-läge: klicka på ett objekt med streckad ram för att se och ändra dess inställningar. Dra på tom yta för att panorera.'
      : 'Rita-läge: klicka i spelbilden för att placera valt verktyg.';
    canvas.focus();
  });
  const selectionSettings = () => ({
    launchDirection: Number(document.getElementById('debug-launch-direction').value),
    launchArc: Number(document.getElementById('debug-launch-arc').value),
    launchLength: Number(document.getElementById('debug-launch-length').value),
    boostSpeed: Number(document.getElementById('debug-boost-speed').value),
    direction: Number(document.getElementById('debug-boost-direction').value),
    spinnerSpeed: Number(document.getElementById('debug-spinner-speed').value),
    armLength: Number(document.getElementById('debug-spinner-arm').value),
    ballRadius: Number(document.getElementById('debug-spinner-radius').value),
    enemyType: document.getElementById('debug-enemy-type').value,
    enemySpeed: Number(document.getElementById('debug-enemy-speed').value),
    jumpForce: Number(document.getElementById('debug-enemy-jump-force').value),
    jumpInterval: Number(document.getElementById('debug-enemy-jump-interval').value),
    startTime: Number(document.getElementById('debug-object-start-time').value),
    launchSpin: Number(document.getElementById('debug-launch-spin').value)
  });
  document.getElementById('debug-apply-selection').addEventListener('click', () => {
    try {
      game.updateDebugSelection(selectionSettings());
      loadSelection(game.getDebugSelection());
      document.getElementById('debug-undo').disabled = !game.canUndoDebugEdit;
      document.getElementById('debug-checkpoint-start').disabled = !game.hasDebugTestCheckpoint;
      status.textContent = 'Inställningarna för det markerade objektet har uppdaterats.';
    } catch (error) {
      status.textContent = `Kunde inte uppdatera objektet: ${error.message}`;
    }
  });
  document.getElementById('debug-checkpoint-save').addEventListener('click', () => {
    try {
      game.saveDebugTestCheckpoint();
      document.getElementById('debug-checkpoint-start').disabled = false;
      status.textContent = 'Testcheckpoint sparad med Margits hastighet och banans rörelsetid.';
    } catch (error) {
      status.textContent = error.message;
    }
  });
  document.getElementById('debug-checkpoint-start').addEventListener('click', () => {
    try {
      game.startFromDebugTestCheckpoint();
      editorEnabled = false;
      document.getElementById('debug-edit-toggle').checked = false;
      document.getElementById('debug-edit-toggle').dispatchEvent(new Event('change'));
      status.textContent = 'Testet startade från den sparade checkpointen.';
    } catch (error) {
      status.textContent = error.message;
      document.getElementById('debug-checkpoint-start').disabled = !game.hasDebugTestCheckpoint;
    }
  });
  document.getElementById('debug-load').addEventListener('click', () => {
    document.getElementById('debug-load-file').click();
  });
  document.getElementById('debug-load-file').addEventListener('change', async event => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      const design = JSON.parse(await file.text());
      const autoSequenceEnabled = design.levels?.[0]?.autoSequence?.autopilot === true;
      game.loadDebugDesign(design);
      document.getElementById('debug-auto-sequence').checked = autoSequenceEnabled;
      game.setDebugAutoSequence(autoSequenceEnabled);
      game.setDebugGrabMode(editorMode.value === 'grab');
      document.getElementById('debug-undo').disabled = true;
      document.getElementById('debug-checkpoint-start').disabled = true;
      document.getElementById('debug-selected-object').textContent =
        'Inget objekt markerat. Klicka på en streckad ram i Grab-läget.';
      document.getElementById('debug-apply-selection').disabled = true;
      status.textContent = `Läste in Bana 4 från ${file.name}.`;
      canvas.focus();
    } catch (error) {
      status.textContent = `Kunde inte läsa banfilen: ${error.message}`;
    } finally {
      event.target.value = '';
    }
  });
  const loadSelection = selection => {
    const button = document.getElementById('debug-apply-selection');
    const label = document.getElementById('debug-selected-object');
    if (!selection) {
      label.textContent = 'Inget objekt markerat. Klicka på en streckad ram i Grab-läget.';
      button.disabled = true;
      return;
    }
    const { settings } = selection;
    document.getElementById('debug-object-start-time').value = settings.startTime ?? 0;
    if (selection.type === 'enemy') {
      document.getElementById('debug-enemy-type').value = settings.enemyType;
      document.getElementById('debug-enemy-speed').value = settings.enemySpeed;
      document.getElementById('debug-enemy-jump-force').value = settings.jumpForce;
      document.getElementById('debug-enemy-jump-interval').value = settings.jumpInterval;
    } else if (selection.type === 'spinner') {
      document.getElementById('debug-spinner-speed').value = settings.spinnerSpeed;
      document.getElementById('debug-spinner-arm').value = settings.armLength;
      document.getElementById('debug-spinner-radius').value = settings.ballRadius;
    } else if (selection.type === 'boost') {
      document.getElementById('debug-boost-speed').value = settings.boostSpeed;
      document.getElementById('debug-boost-direction').value = String(settings.direction);
    } else if (selection.type === 'launch') {
      document.getElementById('debug-launch-direction').value = String(settings.launchDirection);
      document.getElementById('debug-launch-arc').value = settings.launchArc;
      document.getElementById('debug-launch-length').value = settings.launchLength;
      document.getElementById('debug-launch-spin').value = settings.launchSpin;
    }
    const format = value => Number(value).toLocaleString('sv-SE', { maximumFractionDigits: 1 });
    const point = selection.location
      ? `kolumn ${format(selection.location.x)}, rad ${format(selection.location.y)}`
      : '';
    let details;
    if (selection.type === 'enemy') {
      details = settings.enemyType === 'ground'
        ? `gående, ${format(settings.enemySpeed)} px/s`
        : `hoppkraft ${format(settings.jumpForce)}, intervall ${format(settings.jumpInterval)} s`;
    } else if (selection.type === 'spinner') {
      details = `${format(settings.spinnerSpeed)} rad/s, arm ${format(settings.armLength)} px, kula ${format(settings.ballRadius)} px`;
    } else if (selection.type === 'boost') {
      details = `${settings.direction < 0 ? 'vänster' : 'höger'}, ${format(settings.boostSpeed)} px/s`;
    } else {
      details = `${settings.launchDirection < 0 ? 'vänster' : 'höger'}, vinkel ${format(settings.launchArc)}°, kraft ${format(settings.launchLength)} px/s, spinn ${format(settings.launchSpin)}`;
    }
    label.textContent = `VALT: ${selection.label} · ${point}\n${details} · start ${format(settings.startTime)} s`;
    button.disabled = false;
  };
  let grabPointer = null;
  canvas.addEventListener('pointerdown', event => {
    if (!editorEnabled) return;
    event.preventDefault();
    canvas.focus();
    const rect = canvas.getBoundingClientRect();
    const screenX = (event.clientX - rect.left) * canvas.width / rect.width;
    const screenY = (event.clientY - rect.top) * canvas.height / rect.height;
    const world = game.debugScreenToWorld(screenX, screenY);
    if (editorMode.value === 'grab') {
      const selection = game.selectDebugObjectAt(world.x, world.y);
      loadSelection(selection);
      grabPointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
      canvas.setPointerCapture(event.pointerId);
      status.textContent = selection
        ? `Markerat: ${selection.label}. Inställningarna visas i panelen. Dra för att panorera.`
        : 'Inget objekt markerat. Dra för att panorera.';
      return;
    }
    const settings = {
      ...selectionSettings()
    };
    try {
      game.editDebugAt(Math.floor(world.x / 32), Math.floor(world.y / 32),
        document.getElementById('debug-editor-tool').value, settings);
      undoButton.disabled = !game.canUndoDebugEdit;
      status.textContent = `Ändring placerad vid kolumn ${Math.floor(world.x / 32)}, rad ${Math.floor(world.y / 32)}.`;
    } catch (error) {
      status.textContent = error.message;
    }
  });
  canvas.addEventListener('pointermove', event => {
    if (!grabPointer || grabPointer.id !== event.pointerId) return;
    const rect = canvas.getBoundingClientRect();
    const dx = (event.clientX - grabPointer.x) * canvas.width / rect.width;
    const dy = (event.clientY - grabPointer.y) * canvas.height / rect.height;
    grabPointer.x = event.clientX;
    grabPointer.y = event.clientY;
    try {
      game.panDebugCamera(-dx, -dy);
    } catch (error) {
      grabPointer = null;
      status.textContent = error.message;
    }
  });
  const endGrab = event => {
    if (grabPointer?.id === event.pointerId) grabPointer = null;
  };
  canvas.addEventListener('pointerup', endGrab);
  canvas.addEventListener('pointercancel', endGrab);
  for (const id of ['debug-edit-toggle', 'debug-editor-tool', 'debug-focus-column',
    'debug-launch-direction', 'debug-launch-arc', 'debug-launch-length',
    'debug-boost-speed', 'debug-boost-direction',
    'debug-spinner-speed', 'debug-spinner-arm', 'debug-spinner-radius',
    'debug-enemy-type', 'debug-enemy-speed', 'debug-enemy-jump-force',
    'debug-enemy-jump-interval', 'debug-object-start-time', 'debug-launch-spin',
    'debug-editor-mode', 'debug-auto-sequence', 'debug-focus', 'debug-test', 'debug-undo',
    'debug-save', 'debug-apply-selection', 'debug-checkpoint-save', 'debug-checkpoint-start',
    'debug-load']) {
    document.getElementById(id).disabled = true;
  }
  editor.hidden = false;
  panel.hidden = false;
  document.body.classList.add('debug-enabled');
}

async function saveDebugDesign() {
  const status = document.getElementById('debug-status');
  try {
    const output = game.getDebugDesign();
    const content = JSON.stringify(output, null, 2);
    if (debugSaveHandle || typeof window.showSaveFilePicker === 'function') {
      try {
        debugSaveHandle ??= await window.showSaveFilePicker({
          suggestedName: 'margit-bana-4.json',
          types: [{ description: 'JSON-fil', accept: { 'application/json': ['.json'] } }]
        });
        const writable = await debugSaveHandle.createWritable();
        await writable.write(content);
        await writable.close();
        status.textContent = `Bana 4 sparad i ${debugSaveHandle.name}.`;
      } catch (error) {
        if (error.name === 'AbortError') {
          status.textContent = 'Sparningen avbröts. Dina ändringar finns kvar i spelet.';
        } else {
          status.textContent = `Kunde inte spara filen: ${error.message}`;
        }
      }
      return;
    }
    const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'margit-bana-4.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = 'JSON-nedladdning startad. Kontrollera Hämtade filer.';
  } catch (error) {
    status.textContent = `Kunde inte skapa banfilen: ${error.message}`;
  }
}

startButton.addEventListener('click', () => {
  game.start();
  startScreen.hidden = true;
  syncGameMessage();
});

gameMessageOk.addEventListener('click', () => {
  game.dismissGameMessage();
  syncGameMessage();
});

function syncGameMessage() {
  const message = game.gameMessage;
  if (!message) {
    const wasVisible = !gameMessageScreen.hidden;
    gameMessageScreen.hidden = true;
    gameMessageScreen.classList.remove('is-visible');
    gameMessageOk.disabled = false;
    displayedGameMessageId = null;
    if (wasVisible) canvas.focus();
    return;
  }

  const wasHidden = gameMessageScreen.hidden;
  gameMessageScreen.hidden = false;
  if (message.id !== displayedGameMessageId) {
    displayedGameMessageId = message.id;
    gameMessageTitle.textContent = message.title;
    gameMessageBody.textContent = message.body;
    gameMessageControls.replaceChildren();
    const controls = message.controls ?? [];
    gameMessageControls.hidden = controls.length === 0;
    for (const control of controls) {
      const row = document.createElement('li');
      const action = document.createElement('strong');
      const keys = document.createElement('span');
      action.textContent = control.action;
      keys.textContent = control.keys;
      row.append(action, keys);
      gameMessageControls.appendChild(row);
    }
  }
  gameMessageOk.disabled = message.dismissible === false;
  if (wasHidden) {
    gameMessageScreen.classList.remove('is-visible');
    window.requestAnimationFrame(() => {
      if (!gameMessageScreen.hidden) {
        gameMessageScreen.classList.add('is-visible');
        gameMessageOk.focus();
      }
    });
  }
}

endOk.addEventListener('click', () => {
  if (endDialogTransitioning || game.endingFadeOut) return;
  if (game.endingMessageIndex === 0) {
    document.getElementById('lucka-11-download').click();
    endDialogTransitioning = true;
    endScreen.classList.add('is-fading-out');
    window.setTimeout(() => {
      if (!game.showEndDialog || game.endingFadeOut) {
        endDialogTransitioning = false;
        return;
      }
      game.advanceEndingMessage();
      displayedEndingMessageIndex = null;
      endDialogTransitioning = false;
      endScreen.classList.remove('is-fading-out');
      syncEndScreen();
    }, END_DIALOG_TRANSITION_MS);
    return;
  }

  document.getElementById('win-download').click();
  endReturnPending = true;
  game.returnToTitle();
  syncEndScreen();
});

function syncEndScreen() {
  const visible = game.showEndDialog;
  if (!visible) {
    endScreen.hidden = true;
    endScreen.classList.remove('is-visible', 'is-fading-out');
    displayedEndingMessageIndex = null;
    endDialogTransitioning = false;
    if (endReturnPending) {
      endReturnPending = false;
      startScreen.hidden = false;
      startButton.focus();
    }
    return;
  }

  const wasHidden = endScreen.hidden;
  endScreen.hidden = false;
  if (wasHidden) {
    endScreen.classList.remove('is-fading-out', 'is-visible');
    window.requestAnimationFrame(() => {
      if (!endScreen.hidden) endScreen.classList.add('is-visible');
    });
  }
  if (game.endingFadeOut) {
    endScreen.classList.add('is-fading-out');
    endOk.disabled = true;
  } else {
    if (!endDialogTransitioning) endScreen.classList.remove('is-fading-out');
    endOk.disabled = false;
  }

  const messageIndex = game.endingMessageIndex;
  if (messageIndex !== displayedEndingMessageIndex) {
    displayedEndingMessageIndex = messageIndex;
    endTitle.textContent = messageIndex === 0
      ? 'Väl matmaratonat! Margit skippar ölen och kör på hembränt och julmust istället.'
      : 'Stats';
    endStats.hidden = messageIndex === 0;
  }

  const { deaths, score, elapsedSeconds, itemsCollected, totalCollectibles } = game.endingStats;
  const endingSnapshot = JSON.stringify({ deaths, score, elapsedSeconds });
  if (endingSnapshot !== savedEndingSnapshot) {
    savedEndingSnapshot = endingSnapshot;
    try {
      localStorage.setItem(SCOREBOARD_STORAGE_KEY, endingSnapshot);
    } catch (error) {
      console.error('Could not save Margits Matmaraton results for the scoreboard.', error);
    }
  }
  const minutes = Math.floor(elapsedSeconds / 60);
  const seconds = Math.floor(elapsedSeconds % 60).toString().padStart(2, '0');
  endStats.textContent =
    `Deaths: ${deaths} · Totalpoäng: ${score} · Speltid: ${minutes}:${seconds} · ` +
    `Avprickad inköpslista ${itemsCollected}/${totalCollectibles}`;
}

// ---------------------------------------------------------------------------
// Fixed-timestep loop
// ---------------------------------------------------------------------------

let lastTime   = null;
let accumulator = 0;

/** @param {DOMHighResTimeStamp} timestamp */
function loop(timestamp) {
  if (lastTime === null) lastTime = timestamp;
  const elapsed = (timestamp - lastTime) / 1000; // convert ms → s
  lastTime = timestamp;

  // Cap elapsed to avoid spiral of death on tab switch / long pauses
  const dt = Math.min(elapsed, 0.1);
  accumulator += dt;

  // Fixed-step physics updates
  while (accumulator >= FIXED_DT) {
    game.update(FIXED_DT);
    syncGameMessage();
    syncEndScreen();
    clearFrame();
    accumulator -= FIXED_DT;
  }

  // Render
  game.draw();

  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------------------
// Async init then start loop
// ---------------------------------------------------------------------------

game.init()
  .then(() => {
    setupDebugPanel();
    startButton.disabled = false;
    if (game.hasSavedProgress) startButton.textContent = 'Fortsätt spelet';
    requestAnimationFrame(loop);
  })
  .catch(err => {
    startScreen.hidden = true;
    ctx.fillStyle = '#07080F';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.fillStyle = '#F03030';
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('Failed to load game assets.', CANVAS_W / 2, CANVAS_H / 2 - 20);
    ctx.fillStyle = '#C0D0FF';
    ctx.font = '12px monospace';
    ctx.fillText(err.message, CANVAS_W / 2, CANVAS_H / 2 + 10);
    ctx.fillText('Check that all game assets are available on the server.', CANVAS_W / 2, CANVAS_H / 2 + 35);
    console.error(err);
  });
