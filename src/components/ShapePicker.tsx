import { useEffect, useRef, useState } from "react";
import { Shapes } from "lucide-react";
import { SHAPES, shapeNames, type ShapeName } from "../shapes";
import { IconButton } from "./ui";

type Props = { value?: ShapeName; onSelect: (name: ShapeName) => void };

export function ShapePicker({ value, onSelect }: Props) {
  return (
    <div className="form-grid">
      {shapeNames.map((name) => {
        const [label, outline] = SHAPES[name];
        return (
          <button key={name} type="button" title={label}
            aria-label={`${label} shape`}
            aria-pressed={value ? value === name : undefined}
            onClick={() => onSelect(name)}>
            <svg width="29" height="21" viewBox="-4 -5 108 110" preserveAspectRatio="none" aria-hidden="true">
              <path d={outline} stroke="currentColor" strokeWidth="1.45" fill="none"
                strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </svg>
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ShapeTool({ onSelect }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        ref.current?.querySelector("button")?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <div ref={ref} onBlur={(e) => {
      if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
    }}>
      <IconButton label="Add shape" active={open} aria-expanded={open}
        onClick={() => setOpen(!open)}><Shapes size={20} /></IconButton>
      {open && <div className="shape-popover">
        <strong>Add a shape</strong>
        <ShapePicker onSelect={(name) => { setOpen(false); onSelect(name); }} />
      </div>}
    </div>
  );
}
