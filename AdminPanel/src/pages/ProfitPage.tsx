import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { api, type ProfitSummary, type SingleAnkMarketOption } from "../api";
import { Button, Select } from "../components/atoms";
import { Panel } from "../components/molecules";
import { todayInIndia, type ActionProps } from "../navigation";

const MONTHS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "01", label: "January" },
  { value: "02", label: "February" },
  { value: "03", label: "March" },
  { value: "04", label: "April" },
  { value: "05", label: "May" },
  { value: "06", label: "June" },
  { value: "07", label: "July" },
  { value: "08", label: "August" },
  { value: "09", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
];

function formatRupeesCompact(paise: number): string {
  const absValue = Math.abs(paise) / 100;
  return `₹${absValue.toLocaleString("en-IN", {
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function daysInMonth(year: string, month: string): number {
  if (!month) return 31;
  const numericMonth = Number(month);
  const numericYear = year ? Number(year) : 2024;
  return new Date(numericYear, numericMonth, 0).getDate();
}

export function ProfitPage({ onError }: ActionProps): ReactNode {
  const [todayYear, todayMonth, todayDay] = useMemo(
    () => todayInIndia().split("-"),
    []
  );
  const [markets, setMarkets] = useState<SingleAnkMarketOption[]>([]);
  const [marketId, setMarketId] = useState("");
  const [year, setYear] = useState(todayYear);
  const [month, setMonth] = useState(todayMonth);
  const [day, setDay] = useState(todayDay);
  const [summary, setSummary] = useState<ProfitSummary | null>(null);
  const [loading, setLoading] = useState(false);

  const yearOptions = useMemo(() => {
    const current = Number(todayYear) || new Date().getFullYear();
    const start = Math.min(2024, current - 2);
    const end = current + 1;
    const list: string[] = [];
    for (let y = end; y >= start; y -= 1) {
      list.push(String(y));
    }
    return list;
  }, [todayYear]);

  const dayOptions = useMemo(() => {
    const count = daysInMonth(year, month);
    return Array.from({ length: count }, (_, idx) =>
      String(idx + 1).padStart(2, "0")
    );
  }, [year, month]);

  const fetchProfit = useCallback(
    async (filters: {
      marketId: string;
      year: string;
      month: string;
      day: string;
    }): Promise<void> => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (filters.marketId) params.set("marketId", filters.marketId);
        if (filters.year) params.set("year", filters.year);
        if (filters.month) params.set("month", filters.month);
        if (filters.day) params.set("day", filters.day);
        const query = params.toString();
        const data = await api<ProfitSummary>(
          query ? `/admin/reports/profit?${query}` : "/admin/reports/profit"
        );
        setMarkets(data.markets);
        setSummary(data);
      } catch (cause) {
        onError(cause);
      } finally {
        setLoading(false);
      }
    },
    [onError]
  );

  useEffect(() => {
    void fetchProfit({
      marketId: "",
      year: todayYear,
      month: todayMonth,
      day: todayDay,
    });
  }, [fetchProfit, todayYear, todayMonth, todayDay]);

  const handleMonthChange = (nextMonth: string): void => {
    setMonth(nextMonth);
    if (day) {
      const maxDays = daysInMonth(year, nextMonth);
      if (Number(day) > maxDays) {
        setDay(String(maxDays).padStart(2, "0"));
      }
    }
  };

  const handleYearChange = (nextYear: string): void => {
    setYear(nextYear);
    if (day) {
      const maxDays = daysInMonth(nextYear, month);
      if (Number(day) > maxDays) {
        setDay(String(maxDays).padStart(2, "0"));
      }
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    void fetchProfit({ marketId, year, month, day });
  };

  const isLoss = (summary?.profitPaise ?? 0) < 0;

  return (
    <Panel title="Profit">
      <form onSubmit={handleSubmit}>
        <div className="profitFiltersRow">
          <Select
            label="Markets"
            value={marketId}
            onChange={(event) => setMarketId(event.target.value)}
          >
            <option value="">All Markets</option>
            {markets.map((market) => (
              <option key={market._id} value={market._id}>
                {market.name}
              </option>
            ))}
          </Select>

          <div className="field">
            <span>Date</span>
            <div className="profitDateSelects">
              <select
                aria-label="Year"
                value={year}
                onChange={(event) => handleYearChange(event.target.value)}
              >
                <option value="">All Years</option>
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              <select
                aria-label="Month"
                value={month}
                onChange={(event) => handleMonthChange(event.target.value)}
              >
                <option value="">All Months</option>
                {MONTHS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Day"
                value={day}
                onChange={(event) => setDay(event.target.value)}
              >
                <option value="">All Days</option>
                {dayOptions.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="profitResultBar">
          <Button type="submit" className="primary" disabled={loading}>
            {loading ? "Loading…" : "Get"}
          </Button>
          <div className="profitMetrics">
            <span className="profitMetric">
              Total amount:{" "}
              <strong>
                {summary ? formatRupeesCompact(summary.totalAmountPaise) : "—"}
              </strong>
            </span>
            <span className="profitMetric">
              Total win amount:{" "}
              <strong>
                {summary
                  ? formatRupeesCompact(summary.totalWinAmountPaise)
                  : "—"}
              </strong>
            </span>
            <span
              className={`profitMetric ${
                summary ? (isLoss ? "negative" : "positive") : ""
              }`}
            >
              {summary ? (isLoss ? "Loss: " : "Win: ") : "Loss/Win: "}
              <strong>
                {summary ? formatRupeesCompact(summary.profitPaise) : "—"}
              </strong>
            </span>
          </div>
        </div>
      </form>
    </Panel>
  );
}
