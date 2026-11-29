import { useEffect, useState, type ReactNode } from "react";
import type { AdminPermission, SidebarBadges } from "../../api";
import { hasNavPermission, navGroups, type Tab } from "../../navigation";
import { BrandLogo, Button, CloseIcon } from "../atoms";

function badgeCountForTab(tabId: Tab, badges?: SidebarBadges): number {
  if (!badges) return 0;
  if (tabId === "users") return badges.users;
  if (tabId === "deposits") return badges.deposits;
  if (tabId === "withdrawals") return badges.withdrawals;
  return 0;
}

export function AdminSidebar({
  email,
  tab,
  permissions,
  badges,
  mobileMenuOpen,
  onSelectTab,
  onCloseMobileMenu,
  onLogout,
}: {
  email: string;
  tab: Tab;
  permissions: AdminPermission[];
  badges?: SidebarBadges;
  mobileMenuOpen: boolean;
  onSelectTab: (tab: Tab) => void;
  onCloseMobileMenu: () => void;
  onLogout: () => void;
}): ReactNode {
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    Market: true,
  });

  useEffect(() => {
    for (const group of navGroups) {
      if (group.collapsible && group.items.some((item) => item.id === tab)) {
        setOpenGroups((prev) => (prev[group.label] ? prev : { ...prev, [group.label]: true }));
      }
    }
  }, [tab]);

  const toggleGroup = (label: string): void => {
    setOpenGroups((prev) => ({ ...prev, [label]: !prev[label] }));
  };

  return (
    <>
      <button
        type="button"
        className={mobileMenuOpen ? "sidebarBackdrop visible" : "sidebarBackdrop"}
        aria-label="Close navigation"
        onClick={onCloseMobileMenu}
      />
      <aside id="admin-sidebar" className={mobileMenuOpen ? "sidebar mobileOpen" : "sidebar"}>
        <BrandLogo
          action={
            <Button
              className="closeSidebar"
              aria-label="Close navigation"
              onClick={onCloseMobileMenu}
            >
              <CloseIcon />
            </Button>
          }
        />
        <nav>
          {navGroups.map((group) => {
            const items = group.items.filter((item) =>
              hasNavPermission(item, permissions)
            );
            if (items.length === 0) return null;
            const isCollapsible = Boolean(group.collapsible);
            const isExpanded = !isCollapsible || Boolean(openGroups[group.label]);
            const hasActiveChild = items.some((item) => item.id === tab);

            return (
              <section className="navGroup" key={group.label}>
                {isCollapsible ? (
                  <button
                    type="button"
                    className={
                      hasActiveChild
                        ? "navGroupToggle parentMenu activeParent"
                        : "navGroupToggle parentMenu"
                    }
                    aria-expanded={isExpanded}
                    onClick={() => toggleGroup(group.label)}
                  >
                    <span>{group.label}</span>
                    <span className="navChevron" aria-hidden="true">
                      {isExpanded ? "▾" : "▸"}
                    </span>
                  </button>
                ) : (
                  <div className="navGroupToggle">
                    <span>{group.label}</span>
                  </div>
                )}
                {isExpanded && (
                  <div className={isCollapsible ? "subNavList" : ""}>
                    {items.map((item) => {
                      const badgeCount = badgeCountForTab(item.id, badges);
                      return (
                        <a
                          key={item.id}
                          className={tab === item.id ? "nav active" : "nav"}
                          href={`#/${item.id}`}
                          onClick={() => onSelectTab(item.id)}
                        >
                          <span>{item.label}</span>
                          {badgeCount > 0 ? (
                            <span
                              className="navBadge"
                              aria-label={`${badgeCount} new`}
                            >
                              {badgeCount > 99 ? "99+" : badgeCount}
                            </span>
                          ) : null}
                        </a>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </nav>
        <div className="account">
          <small>{email}</small>
          <Button onClick={onLogout}>Sign out</Button>
        </div>
      </aside>
    </>
  );
}
