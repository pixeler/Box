/**
 * Demo mode.
 *
 * Social-media screenshots and videos need a workspace that looks lived-in,
 * but a real person's data must never be faked or replaced. So demo mode keeps
 * its content in a second IndexedDB database and the app opens that one while
 * the flag is on. Turning it off brings the real database back untouched.
 */
export const DEMO_MODE_KEY = 'box:demo-mode';
export const DEMO_DB_NAME = 'SecondBrainDemoDB';

export function isDemoMode(): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    return localStorage.getItem(DEMO_MODE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setDemoMode(enabled: boolean): void {
  if (typeof localStorage === 'undefined') return;
  try {
    if (enabled) localStorage.setItem(DEMO_MODE_KEY, 'true');
    else localStorage.removeItem(DEMO_MODE_KEY);
  } catch {
    /* Storage disabled: the flag simply does not persist. */
  }
}
