import type { ReactNode } from "react";

export function BrandLogo({
  className = "brand",
  action,
}: {
  className?: string;
  action?: ReactNode;
}): ReactNode {
  return (
    <div className={className}>
      <img className="brandIcon" src="/royal-club-logo.png" alt="Royal Club" />
      <div>
        <strong>Royal Club</strong>
        <small>Admin Panel</small>
      </div>
      {action}
    </div>
  );
}
