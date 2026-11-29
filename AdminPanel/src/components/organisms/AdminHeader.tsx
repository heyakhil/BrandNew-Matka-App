import type { ReactNode } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Button } from "../atoms";

export function AdminHeader({
  title,
  sidebarCollapsed,
  onToggleSidebar,
  mobileMenuOpen,
  onOpenMobileMenu,
}: {
  title: string;
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  mobileMenuOpen: boolean;
  onOpenMobileMenu: () => void;
}): ReactNode {
  return (
    <header>
      <Button
        className="desktopMenuButton"
        aria-label={sidebarCollapsed ? "Open navigation" : "Close navigation"}
        aria-expanded={!sidebarCollapsed}
        aria-controls="admin-sidebar"
        title={sidebarCollapsed ? "Open navigation" : "Close navigation"}
        onClick={onToggleSidebar}
      >
        {sidebarCollapsed ? (
          <PanelLeftOpen size={20} aria-hidden="true" />
        ) : (
          <PanelLeftClose size={20} aria-hidden="true" />
        )}
      </Button>
      <Button
        className="mobileMenuButton"
        aria-label="Open navigation"
        aria-expanded={mobileMenuOpen}
        aria-controls="admin-sidebar"
        onClick={onOpenMobileMenu}
      >
        ☰
      </Button>
      <div>
        <small>ROYAL CLUB CONTROL</small>
        <h1>{title}</h1>
      </div>
      <span className="live">● Live</span>
    </header>
  );
}
