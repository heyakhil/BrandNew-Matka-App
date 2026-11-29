import type { ReactNode } from "react";
import { timeMinutes, type Market } from "../api";
import { RateEditor } from "../components/organisms";
import type { ActionProps } from "../navigation";

export function MarketRatesPage({
  markets,
  onChanged,
  onError,
}: ActionProps & { markets: Market[] }): ReactNode {
  const sortedMarkets = [...markets].sort(
    (a, b) => timeMinutes(a.openTime) - timeMinutes(b.openTime)
  );

  return (
    <RateEditor markets={sortedMarkets} onChanged={onChanged} onError={onError} />
  );
}
