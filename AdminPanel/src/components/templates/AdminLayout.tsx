import type { ReactNode } from "react";
import type { AdminPermission, SidebarBadges } from "../../api";
import { pageTitle, type Tab } from "../../navigation";
import { StatusMessage } from "../atoms";
import { AdminHeader, AdminSidebar } from "../organisms";

export function AdminLayout({
  email,
  tab,
  permissions,
  badges,
  mobileMenuOpen,
  error,
  notice,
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
  error: string;
  notice: string;
  onSelectTab: (tab: Tab) => void;
  onOpenMobileMenu: () => void;
  onCloseMobileMenu: () => void;
  onLogout: () => void;
  children: ReactNode;
}): ReactNode {
  return (
    <div className="shell">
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
          mobileMenuOpen={mobileMenuOpen}
          onOpenMobileMenu={onOpenMobileMenu}
        />
        <StatusMessage tone="error" message={error} />
        <StatusMessage tone="success" message={notice} />
        {children}
      </main>
    </div>
  );
}
