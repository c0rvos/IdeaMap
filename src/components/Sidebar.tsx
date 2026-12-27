import {
  ArrowDownToLine,
  Clock3,
  Workflow,
  Grid2X2,
  Keyboard,
  LayoutTemplate,
  Search,
  PanelLeftClose,
  Plus,
  Settings2,
  Star,
  X,
} from "lucide-react";
import { COLORS, type Project } from "../model";
import { IconButton, Logo } from "./ui";

type Props = {
  projects: Project[];
  activeId: string;
  onOpen: (id: string) => void;
  onNew: () => void;
  onSearch: () => void;
  onLibrary: (filter: string) => void;
  onTemplates: () => void;
  onImport: () => void;
  onSettings: () => void;
  onHelp: () => void;
  mobileOpen: boolean;
  onMobileClose: () => void;
  /** Hides the sidebar (bring it back from the layout buttons or Ctrl \\). */
  onHide: () => void;
};

export default function Sidebar({
  projects,
  activeId,
  onOpen,
  onNew,
  onSearch,
  onLibrary,
  onTemplates,
  onImport,
  onSettings,
  onHelp,
  mobileOpen,
  onMobileClose,
  onHide,
}: Props) {
  return (
    <>
      {mobileOpen && <div className="sidebar-scrim" onClick={onMobileClose} />}
      <aside className={`sidebar ${mobileOpen ? "mobile-open" : ""}`}>
        <div className="sidebar-brand">
          <Logo />
          <IconButton
            label="Hide sidebar (Ctrl \\)"
            className="sidebar-hide"
            onClick={onHide}
          >
            <PanelLeftClose size={17} />
          </IconButton>
          <IconButton
            label="Close navigation"
            className="mobile-close"
            onClick={onMobileClose}
          >
            <X size={19} />
          </IconButton>
        </div>
        <button className="new-map-button" title="New map (N)" onClick={onNew}>
          <Plus size={17} />
          <span>New map</span>
        </button>
        <nav className="main-nav" aria-label="Workspace navigation">
          <button className="nav-item" title="Search (Ctrl K)" onClick={onSearch}>
            <Search size={17} /><span>Search</span><kbd>Ctrl K</kbd>
          </button>
          <button className="nav-item" onClick={() => onLibrary("all")}>
            <Grid2X2 size={17} />
            <span>All maps</span>
          </button>
          <button className="nav-item" onClick={() => onLibrary("favorites")}>
            <Star size={17} />
            <span>Favorites</span>
          </button>
          <button className="nav-item" onClick={() => onLibrary("recent")}>
            <Clock3 size={17} />
            <span>Recent</span>
          </button>
          <button className="nav-item" onClick={onTemplates}>
            <LayoutTemplate size={17} />
            <span>Templates</span>
          </button>
        </nav>
        <div className="sidebar-divider" />
        <div className="sidebar-section-label">
          <span>My maps</span>
          <IconButton label="Create a map" onClick={onNew}>
            <Plus size={15} />
          </IconButton>
        </div>
        <nav className="project-list" aria-label="Your maps">
          {projects.map((project) => (
            <button
              key={project.id}
              className={`project-item ${project.id === activeId ? "selected" : ""}`}
              onClick={() => {
                onOpen(project.id);
                onMobileClose();
              }}
              title={project.name}
            >
              <span
                className="project-icon"
                style={{ color: COLORS[project.color].ink }}
              >
                <Workflow size={17} />
              </span>
              <span className="project-name">{project.name}</span>
              {project.favorite && <Star className="small-star" size={13} fill="currentColor" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button className="nav-item" onClick={onImport}>
            <ArrowDownToLine size={17} />
            <span>Import a map</span>
          </button>
          <button className="nav-item" onClick={onHelp}>
            <Keyboard size={17} />
            <span>Keyboard shortcuts</span>
            <kbd>?</kbd>
          </button>
          <button className="nav-item" onClick={onSettings}>
            <Settings2 size={17} />
            <span>Settings</span>
          </button>
        </div>
      </aside>
    </>
  );
}
