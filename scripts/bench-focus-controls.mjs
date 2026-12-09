import { createRequire } from 'node:module';
import { performance } from 'node:perf_hooks';

const require = createRequire(import.meta.url);
const {
  normalizeFocusHudState,
  focusHudSignature,
  buildThumbarModel,
} = require('../electron/focus-hud-state.cjs');

const iterations = 250_000;
const payloads = [
  {
    visible: true,
    timerState: 'running',
    remainingSeconds: 1499,
    durationSeconds: 1500,
    taskTitle: 'نوشتن پیشنهاد',
    soundLabel: 'باران · معمولی · رعد',
    hasSound: true,
    isSoundPlaying: true,
  },
  {
    visible: true,
    timerState: 'paused',
    remainingSeconds: 812,
    durationSeconds: 1500,
    taskTitle: 'بازبینی قرارداد',
    soundLabel: 'دریا · آرام',
    hasSound: true,
    isSoundPlaying: false,
  },
  {
    visible: true,
    timerState: 'running',
    remainingSeconds: 300,
    durationSeconds: 300,
    taskTitle: 'تمرکز آزاد',
    soundLabel: 'بدون صدا',
    hasSound: false,
    isSoundPlaying: false,
  },
  {
    visible: false,
    timerState: 'idle',
    remainingSeconds: 0,
    durationSeconds: 1500,
    taskTitle: '',
    soundLabel: '',
    hasSound: false,
    isSoundPlaying: false,
  },
];

function run(rounds) {
  let checksum = 0;
  for (let index = 0; index < rounds; index += 1) {
    const state = normalizeFocusHudState(payloads[index % payloads.length]);
    checksum += focusHudSignature(state).length;
    checksum += buildThumbarModel(state).length;
  }
  return checksum;
}

function benchmark(label, work) {
  work();
  const started = performance.now();
  const checksum = work();
  const elapsed = performance.now() - started;
  const ops = (iterations * payloads.length) / (elapsed / 1000);
  console.log(
    `${label}: ${(iterations * payloads.length).toLocaleString('en-US')} updates in ${elapsed.toFixed(
      1
    )} ms — ${Math.round(ops).toLocaleString('en-US')} updates/s (checksum ${checksum})`
  );
  return elapsed;
}

console.log('Focus surface state pipeline (pure JS, no Electron window)');
benchmark('HUD + thumbar model', () => run(iterations));
benchmark('HUD + thumbar model (repeat)', () => run(iterations));
console.log(`Iterations per run: ${iterations.toLocaleString('en-US')} × ${payloads.length} states`);
