import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  api,
  type SingleAnkEntry,
  type SingleAnkMarketOption,
  type SingleAnkSummary,
} from "../../api";
import { todayInIndia } from "../../navigation";
import { Button, Select } from "../atoms";
import { Panel, SingleAnkCard } from "../molecules";

const DEFAULT_ANKS: SingleAnkEntry[] = Array.from({ length: 10 }, (_, ank) => ({
  ank,
  totalBids: 0,
  amountPaise: 0,
}));

function formatDisplayDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day) return isoDate;
  const dt = new Date(Date.UTC(year, month - 1, day));
  const dayText = String(day).padStart(2, "0");
  const monthText = new Intl.DateTimeFormat("en-US", {
    month: "short",
    timeZone: "UTC",
  }).format(dt);
  return `${dayText} ${monthText},${year}`;
}

export function SingleAnkGrid({
  onError,
}: {
  onError: (cause: unknown) => void;
}): ReactNode {
  const [date, setDate] = useState(todayInIndia);
  const [markets, setMarkets] = useState<SingleAnkMarketOption[]>([]);
  const [marketId, setMarketId] = useState("");
  const [side, setSide] = useState<"open" | "close">("open");
  const [anks, setAnks] = useState<SingleAnkEntry[]>(DEFAULT_ANKS);
  const [loading, setLoading] = useState(false);

  const fetchSummary = useCallback(
    async (selectedMarketId: string, selectedSide: "open" | "close"): Promise<void> => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ side: selectedSide });
        if (selectedMarketId) params.set("marketId", selectedMarketId);
        const res = await api<SingleAnkSummary>(
          `/admin/dashboard/single-ank?${params.toString()}`
        );
        setDate(res.date);
        setMarkets(res.markets);
        if (res.marketId) setMarketId(res.marketId);
        setAnks(res.anks.length === 10 ? res.anks : DEFAULT_ANKS);
      } catch (cause) {
        onError(cause);
      } finally {
        setLoading(false);
      }
    },
    [onError]
  );

  useEffect(() => {
    void fetchSummary("", "open");
  }, [fetchSummary]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    void fetchSummary(marketId, side);
  };

  return (
    <section className="singleAnkSection">
      <Panel title={`Today Bids on Single Ank of Date ${formatDisplayDate(date)}`}>
        <form onSubmit={handleSubmit}>
          <div className="ankFilterGrid">
            <Select
              label="Game Name"
              value={marketId}
              onChange={(event) => setMarketId(event.target.value)}
            >
              {markets.length === 0 ? (
                <option value="">No markets</option>
              ) : (
                markets.map((market) => (
                  <option key={market._id} value={market._id}>
                    {market.name}
                  </option>
                ))
              )}
            </Select>
            <Select
              label="Market Time"
              value={side}
              onChange={(event) => setSide(event.target.value as "open" | "close")}
            >
              <option value="open">Open</option>
              <option value="close">Close</option>
            </Select>
          </div>
          <div className="ankGetRow">
            <Button type="submit" className="primary" disabled={loading}>
              {loading ? "Loading…" : "GET"}
            </Button>
          </div>
        </form>
        <div className="ankGrid">
          {anks.map((entry) => (
            <SingleAnkCard
              key={entry.ank}
              ank={entry.ank}
              totalBids={entry.totalBids}
              amountPaise={entry.amountPaise}
            />
          ))}
        </div>
      </Panel>
    </section>
  );
}
