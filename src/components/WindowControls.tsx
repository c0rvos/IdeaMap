import { useEffect, useState } from "react";
import { Copy, Minus, Square, X } from "lucide-react";
import { desktopBridge } from "../desktop";

/** Custom − □ × buttons for the frameless Electron window. Renders nothing in a browser. */
export default function WindowControls() {
  const [maximized, setMaximized] = useState(false);
  useEffect(() => {
    const controls = desktopBridge()?.windowControls;
    if (!controls) return;
    return controls.onMaximizeChange(setMaximized);
  }, []);
  const controls = desktopBridge()?.windowControls;
  if (!controls) return null;
  return (
    <div className="window-controls" role="group" aria-label="Window controls">
      <button
        className="window-minimize"
        aria-label="Minimize window"
        title="Minimize"
        onClick={() => void controls.minimize()}
      >
        <Minus size={15} />
      </button>
      <button
        className="window-maximize"
        aria-label={maximized ? "Restore window" : "Maximize window"}
        title={maximized ? "Restore" : "Maximize"}
        onClick={() => void controls.toggleMaximize()}
      >
        {maximized ? <Copy size={12} /> : <Square size={11} />}
      </button>
      <button
        className="window-close"
        aria-label="Close window"
        title="Close"
        onClick={() => void controls.close()}
      >
        <X size={16} />
      </button>
    </div>
  );
}
