import type { ReactNode } from "react";

export function SummaryStrip({
  label,
  value,
}: {
  label: string;
  value: ReactNode;
}): ReactNode {
  return (
    <div className="summaryStrip">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
