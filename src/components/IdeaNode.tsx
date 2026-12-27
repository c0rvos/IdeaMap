import {
  createContext,
  memo,
  useContext,
  type CSSProperties,
  type MouseEvent,
} from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import {
  ArrowUpRight,
  BookOpen,
  Eye,
  FileText,
  Layers2,
  Lightbulb,
  MessageCircle,
  Paperclip,
  Pin,
  ScanLine,
  Sparkles,
  Target,
  UsersRound,
} from "lucide-react";
import { COLORS, type Idea } from "../model";
import { SHAPES } from "../shapes";
import { Illustration } from "./Illustration";

export const NodeActionsContext = createContext<{
  openInside: (id: string) => void;
  openMenu: (id: string, event: MouseEvent<HTMLButtonElement>) => void;
}>({ openInside: () => {}, openMenu: () => {} });
const icons: Record<string, typeof Sparkles> = {
  sparkles: Sparkles,
  users: UsersRound,
  lightbulb: Lightbulb,
  target: Target,
  message: MessageCircle,
  scan: ScanLine,
  pin: Pin,
  book: BookOpen,
  eye: Eye,
  file: FileText,
};

function IdeaNode({ id, data, selected }: NodeProps<Idea>) {
  const { openInside, openMenu } = useContext(NodeActionsContext);
  const color = COLORS[data.color] || COLORS.lavender;
  const Icon = Object.prototype.hasOwnProperty.call(icons, data.icon) ? icons[data.icon] : null;
  const inside = data.children?.nodes.length || 0;
  const isRoot = data.kind === "root";
  const isNote = data.kind === "note";
  const variables = {
    "--node-fill": color.fill,
    "--node-border": color.border,
    "--node-ink": isRoot && data.color === "blue" ? "#5050ef" : color.ink,
    "--node-dot": color.dot,
  } as CSSProperties;

  return (
    <div
      className={`idea-node ${isRoot ? "root-node" : ""} ${isNote ? "note-node" : ""} ${data.compact ? "compact-node" : ""} shape-${data.shape} appearance-${data.appearance} ${selected ? "is-selected" : ""} ${data.dimmed ? "is-dimmed" : ""}`}
      style={variables}
    >
      <Handle
        type="source"
        position={Position.Left}
        id="left"
        aria-label="Connect to this idea"
      />
      {data.shape !== "rounded" && (
        <svg className="node-outline" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d={SHAPES[data.shape]?.[1]} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        </svg>
      )}
      <div className="node-content">
        {!data.compact && data.icon !== "none" && (
          Icon ? <Icon className="node-symbol" size={23} /> : <Illustration name={data.icon} />
        )}
              <button
                className="node-more nodrag nopan"
                aria-label={`Options for ${data.label}`}
                onClick={(event) => {
                  event.stopPropagation();
                  openMenu(id, event);
                }}
              >
                <i />
                <i />
                <i />
              </button>
        <div className="node-title">{data.label || "Untitled idea"}</div>
        {data.subtitle && <div className="node-subtitle">{data.subtitle}</div>}
        {(inside > 0 || data.attachments.length > 0) && (
          <div className="node-footer">
            {inside > 0 && (
              <button
                className="inside-link nodrag nopan"
                onClick={(event) => {
                  event.stopPropagation();
                  openInside(id);
                }}
                aria-label={`Open inside ${data.label}`}
              >
                <Layers2 size={12} />
                <span>{inside}</span>
                <ArrowUpRight size={13} />
              </button>
            )}
            {data.attachments.length > 0 && (
              <span className="node-attachments">
                <Paperclip size={12} />
                {data.attachments.length}
              </span>
            )}
          </div>
        )}
      </div>
      <Handle
        type="source"
        position={Position.Right}
        id="right"
        aria-label="Connect this idea to another"
      />
      <Handle
        type="source"
        position={Position.Top}
        id="top"
        className="secondary-handle"
      />
      <Handle
        type="source"
        position={Position.Bottom}
        id="bottom"
        className="secondary-handle"
      />
    </div>
  );
}

export default memo(IdeaNode);
