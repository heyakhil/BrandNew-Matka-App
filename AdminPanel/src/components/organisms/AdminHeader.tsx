import type { ReactNode } from "react";
import { Button } from "../atoms";

export function AdminHeader({
  title,
  mobileMenuOpen,
  onOpenMobileMenu,
}: {
  title: string;
  mobileMenuOpen: boolean;
  onOpenMobileMenu: () => void;
}): ReactNode {
  return (
    <header>
      <Button
        className="mobileMenuButton"
        aria-label="Open navigation"
        aria-expanded={mobileMenuOpen}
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
