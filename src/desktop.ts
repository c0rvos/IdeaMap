/** Bridge exposed by electron/preload.cjs; absent when running in a browser. */
export type DesktopBridge = {
  platform: string;
  openFile: (file: {
    name: string;
    data: ArrayBuffer | ArrayBufferView;
  }) => Promise<{ ok: boolean; error?: string }>;
  windowControls?: {
    minimize: () => Promise<void>;
    toggleMaximize: () => Promise<void>;
    close: () => Promise<void>;
    onMaximizeChange: (callback: (maximized: boolean) => void) => () => void;
  };
  storage?: {
    getDir: () => Promise<string>;
    chooseDir: () => Promise<{
      ok: boolean;
      directory?: string;
      error?: string;
    }>;
    read: (name: string) => Promise<string | null>;
    write: (name: string, content: string) => Promise<boolean>;
    readMedia: (
      key: string,
    ) => Promise<{ type: string; data: ArrayBuffer } | null>;
    writeMedia: (
      key: string,
      type: string,
      data: ArrayBuffer | ArrayBufferView,
    ) => Promise<boolean>;
    deleteMedia: (key: string) => Promise<void>;
    listMedia: () => Promise<string[]>;
  };
};

export const desktopBridge = (): DesktopBridge | null =>
  typeof window !== "undefined" && "ideamapDesktop" in window
    ? (window as unknown as { ideamapDesktop: DesktopBridge }).ideamapDesktop
    : null;
