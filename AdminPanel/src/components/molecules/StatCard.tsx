import type { ReactNode } from "react";
import { Panel } from "./Panel";

export function StatCard({
  title,
  value,
  subtitle,
}: {
  title: string;
  value?: string;
  subtitle?: string;
}): ReactNode {
  return (
    <Panel title={title}>
      <strong className="statValue">{value ?? "—"}</strong>
      {subtitle ? <small className="statSubValue">{subtitle}</small> : null}
    </Panel>
  );
}
