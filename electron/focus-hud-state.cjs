'use strict';

// Pure state shaping for the native focus surface. Keeping it out of main.cjs
// lets the benchmark exercise the same code the app runs without booting
// Electron or touching a real taskbar.

const TIMER_STATES = new Set(['running', 'paused', 'idle', 'completed']);

function normalizeFocusHudState(payload) {
  const timerState = TIMER_STATES.has(payload?.timerState) ? payload.timerState : 'idle';
  const remainingSeconds = Number.isFinite(payload?.remainingSeconds)
    ? Math.max(0, Math.floor(payload.remainingSeconds))
    : 0;
  const durationSeconds = Number.isFinite(payload?.durationSeconds)
    ? Math.max(1, Math.floor(payload.durationSeconds))
    : 1;

  return {
    visible:
      Boolean(payload?.visible) && (timerState === 'running' || timerState === 'paused'),
    timerState,
    remainingSeconds,
    durationSeconds,
    taskTitle:
      typeof payload?.taskTitle === 'string' && payload.taskTitle.trim()
        ? payload.taskTitle.trim().slice(0, 90)
        : 'تمرکز آزاد',
    soundLabel:
      typeof payload?.soundLabel === 'string' && payload.soundLabel.trim()
        ? payload.soundLabel.trim().slice(0, 90)
        : 'بدون صدا',
    hasSound: Boolean(payload?.hasSound),
    isSoundPlaying: Boolean(payload?.isSoundPlaying),
  };
}

function focusHudSignature(state) {
  if (!state.visible) return 'idle';
  return `${state.timerState}|${state.hasSound}|${state.isSoundPlaying}`;
}

function buildThumbarModel(state) {
  if (!state.visible) return [];

  const running = state.timerState === 'running';
  const soundEnabled = running && state.hasSound;

  return [
    {
      command: 'toggle',
      iconName: running ? 'pause' : 'play',
      tooltip: running ? 'مکث تمرکز' : 'ادامهٔ تمرکز',
      enabled: true,
    },
    {
      command: 'sound',
      iconName: state.isSoundPlaying ? 'sound-off' : 'sound-on',
      tooltip: state.isSoundPlaying ? 'قطع صدای تمرکز' : 'وصل صدای تمرکز',
      enabled: soundEnabled,
    },
    {
      command: 'sound-picker',
      iconName: 'sound-change',
      tooltip: 'تغییر صدای تمرکز',
      enabled: true,
      bringToFront: true,
    },
  ];
}

module.exports = {
  normalizeFocusHudState,
  focusHudSignature,
  buildThumbarModel,
};
