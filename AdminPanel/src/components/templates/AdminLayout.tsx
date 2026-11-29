import { useState, type ReactNode } from "react";
import type { AdminPermission, SidebarBadges } from "../../api";
import { pageTitle, type Tab } from "../../navigation";
import { AdminHeader, AdminSidebar } from "../organisms";

export function AdminLayout({
  email,
  tab,
  permissions,
  badges,
  mobileMenuOpen,
  onSelectTab,
  onOpenMobileMenu,
  onCloseMobileMenu,
  onLogout,
  children,
}: {
  email: string;
  tab: Tab;
  permissions: AdminPermission[];
  badges: SidebarBadges;
  mobileMenuOpen: boolean;
  onSelectTab: (tab: Tab) => void;
  onOpenMobileMenu: () => void;
  onCloseMobileMenu: () => void;
  onLogout: () => void;
  children: ReactNode;
}): ReactNode {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  return (
    <div className={sidebarCollapsed ? "shell sidebarCollapsed" : "shell"}>
      <AdminSidebar
        email={email}
        tab={tab}
        permissions={permissions}
        badges={badges}
        mobileMenuOpen={mobileMenuOpen}
        onSelectTab={onSelectTab}
        onCloseMobileMenu={onCloseMobileMenu}
        onLogout={onLogout}
      />
      <main className="main">
        <AdminHeader
          title={pageTitle(tab)}
          sidebarCollapsed={sidebarCollapsed}
          onToggleSidebar={() => setSidebarCollapsed((current) => !current)}
          mobileMenuOpen={mobileMenuOpen}
          onOpenMobileMenu={onOpenMobileMenu}
        />
        {children}
      </main>
    </div>
  );
}
