export interface McpStatus {
  available: boolean;
  enabled: boolean;
  running: boolean;
  port: number | null;
  url: string | null;
  token: string | null;
  error?: string | null;
}

export interface McpToolDescriptor {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export type FocusHudTimerState = 'running' | 'paused' | 'idle' | 'completed';
export type FocusCommand = 'toggle' | 'sound' | 'sound-picker' | 'open' | 'add-minute';

/** The compact Windows taskbar timer, mirrored from the focus session. */
export interface FocusHudState {
  visible: boolean;
  timerState: FocusHudTimerState;
  remainingSeconds: number;
  durationSeconds: number;
  taskTitle: string;
  soundLabel: string;
  hasSound: boolean;
  isSoundPlaying: boolean;
}

/** The local MCP server, present only inside the desktop shell. */
export interface McpBridge {
  getStatus: () => Promise<McpStatus>;
  setEnabled: (enabled: boolean) => Promise<McpStatus>;
  rotateToken: () => Promise<McpStatus>;
  setTools: (tools: McpToolDescriptor[]) => void;
  onToolCall: (
    callback: (payload: { id: string; name: string; args: unknown }) => void | Promise<void>
  ) => () => void;
  result: (id: string, result: unknown) => void;
}

export interface DesktopBridge {
  platform: string;
  minimize: () => void;
  toggleMaximize: () => void;
  close: () => void;
  isMaximized: () => Promise<boolean>;
  onMaximizedChange: (callback: (maximized: boolean) => void) => () => void;
  /** Native OS notification (Windows toast). */
  notify: (title: string, body: string) => void;
  /** Taskbar badge: a PNG data URL plus a label, or null to clear it. */
  setFocusBadge: (dataUrl: string | null, label?: string) => void;
  /** Keep the small Windows focus clock beside the taskbar in sync. */
  setFocusHud?: (state: FocusHudState) => void;
  /** Pause/resume or sound actions from the Windows taskbar thumbnail toolbar. */
  onFocusCommand?: (callback: (command: FocusCommand) => void) => () => void;
  /** Reload the desktop renderer window. */
  reload?: () => void;
  /** Toggle Chromium DevTools in the desktop window. */
  toggleDevTools?: () => void;
  /** Render an HTML document to a real PDF file through a save dialog. */
  savePdfAsFile?: (
    html: string,
    fileName: string
  ) => Promise<{ saved: boolean; canceled?: boolean; filePath?: string; error?: string }>;
  /** Local MCP server for connecting any model to the app's data. */
  mcp?: McpBridge;
}

declare global {
  interface Window {
    desktop?: DesktopBridge;
  }
}

/** Present only inside the Electron shell, never in a browser tab. */
export const desktop: DesktopBridge | undefined =
  typeof window !== 'undefined' ? window.desktop : undefined;
