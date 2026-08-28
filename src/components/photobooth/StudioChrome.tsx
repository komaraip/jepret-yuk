"use client";

import type { ComponentType, ReactNode } from "react";
import { X } from "lucide-react";
import { clsx } from "clsx";

export type StudioToolId =
  | "camera"
  | "layout"
  | "edit"
  | "export";

export type StudioToolItem = {
  id: StudioToolId;
  label: string;
  icon: ComponentType<{ size?: number; strokeWidth?: number }>;
  disabled?: boolean;
  disabledReason?: string;
};

type StudioShellProps = {
  header: ReactNode;
  tools: ReactNode;
  photos: ReactNode;
  stage: ReactNode;
  inspector: ReactNode;
  inspectorOpen: boolean;
  onCloseInspector: () => void;
};

export function StudioShell({
  header,
  tools,
  photos,
  stage,
  inspector,
  inspectorOpen,
  onCloseInspector,
}: StudioShellProps) {
  return (
    <main className="studio-shell">
      <header className="studio-header">{header}</header>
      <div className="studio-workspace">
        <div className="studio-main">
          <section className="studio-stage">{stage}</section>
          <div className="studio-bottom-bar">
            <nav className="studio-toolbar" aria-label="Creative tools">
              {tools}
            </nav>
            <aside className="studio-photo-card" aria-label="Photo results">
              {photos}
            </aside>
          </div>
        </div>
        <button
          type="button"
          className={clsx("studio-inspector-backdrop", inspectorOpen && "is-visible")}
          onClick={onCloseInspector}
          aria-label="Close inspector"
          tabIndex={inspectorOpen ? 0 : -1}
        />
        <aside className={clsx("studio-inspector", inspectorOpen && "is-open")}>{inspector}</aside>
      </div>
    </main>
  );
}

type StudioToolbarProps = {
  items: StudioToolItem[];
  activeTool: StudioToolId;
  onSelect: (tool: StudioToolId) => void;
};

export function StudioToolbar({ items, activeTool, onSelect }: StudioToolbarProps) {
  return (
    <div className="studio-tool-list">
      {items.map((item) => {
        const Icon = item.icon;
        const active = item.id === activeTool;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            disabled={item.disabled}
            className={clsx("studio-tool-button", active && "is-active")}
            aria-pressed={active}
            aria-label={item.disabledReason ? `${item.label}: ${item.disabledReason}` : item.label}
            title={item.disabledReason ?? item.label}
          >
            <span className="studio-tool-icon">
              <Icon size={20} strokeWidth={2.4} />
            </span>
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}

type InspectorPanelProps = {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
};

export function InspectorPanel({ eyebrow, title, description, children, footer, onClose }: InspectorPanelProps) {
  return (
    <div className="inspector-panel">
      <div className="inspector-heading">
        <div>
          <p className="inspector-eyebrow">{eyebrow}</p>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
        <button type="button" onClick={onClose} className="inspector-close" aria-label="Close inspector">
          <X size={20} />
        </button>
      </div>
      <div className="inspector-scroll">{children}</div>
      {footer ? <div className="inspector-footer">{footer}</div> : null}
    </div>
  );
}
