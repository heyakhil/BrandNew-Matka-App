import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { api, rupees, type PanaChartRow, type PanaChartSummary, type SingleAnkMarketOption } from "../api";
import { Button, Input, Select } from "../components/atoms";
import { Panel, SummaryStrip } from "../components/molecules";
import { todayInIndia, type ActionProps } from "../navigation";

const CHART_ANK_LABELS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0] as const;

function formatCompactRupees(paise: number): string {
  const value = paise / 100;
  return value.toLocaleString("en-IN", {
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

function sumChartRows(rows: readonly PanaChartRow[]): number {
  return rows.reduce((sum, row) => sum + row.totalPaise, 0);
}

function PanaGridPanel({
  title,
  rows,
}: {
  title: string;
  rows: PanaChartRow[];
}): ReactNode {
  if (rows.length === 0) return null;
  const grandTotalPaise = sumChartRows(rows);
  const columnTotals = CHART_ANK_LABELS.map((_, colIdx) =>
    rows.reduce((sum, row) => sum + (row.cells[colIdx]?.amountPaise ?? 0), 0)
  );

  return (
    <Panel title={title}>
      <SummaryStrip label={`${title} Grand Total`} value={rupees(grandTotalPaise)} />
      <div className="panaChartScroll">
        <div className="panaChartGrid">
          {rows.map((row, rowIdx) => (
            <div className="panaChartRow" key={rowIdx}>
              {row.cells.map((cell, cellIdx) => (
                <div className="panaChartCell" key={cell.panna || cellIdx}>
                  <span className="panaChartNum">{cell.panna}</span>
                  <span className="panaChartAmt">
                    {formatCompactRupees(cell.amountPaise)}
                  </span>
                </div>
              ))}
              <div className="panaChartCell total">
                <span className="panaChartNum">Total</span>
                <strong className="panaChartAmt">
                  {formatCompactRupees(row.totalPaise)}
                </strong>
              </div>
            </div>
          ))}
          <div className="panaChartRow grandTotalRow">
            {columnTotals.map((colTotal, colIdx) => (
              <div className="panaChartCell total" key={CHART_ANK_LABELS[colIdx]}>
                <span className="panaChartNum">Ank {CHART_ANK_LABELS[colIdx]}</span>
                <strong className="panaChartAmt">
                  {formatCompactRupees(colTotal)}
                </strong>
              </div>
            ))}
            <div className="panaChartCell grandTotalCell">
              <span className="panaChartNum">Grand Total</span>
              <strong className="panaChartAmt">
                {rupees(grandTotalPaise)}
              </strong>
            </div>
          </div>
        </div>
      </div>
    </Panel>
  );
}

export function MarketChartPage({ onError }: ActionProps): ReactNode {
  const [date, setDate] = useState(todayInIndia);
  const [marketId, setMarketId] = useState("");
  const [session, setSession] = useState<"all" | "open" | "close">("all");
  const [markets, setMarkets] = useState<SingleAnkMarketOption[]>([]);
  const [chart, setChart] = useState<PanaChartSummary | null>(null);
  const [loading, setLoading] = useState(false);

  const loadChart = useCallback(
    async (filters: {
      date: string;
      marketId: string;
      session: "all" | "open" | "close";
    }): Promise<void> => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          date: filters.date,
          session: filters.session,
        });
        if (filters.marketId) params.set("marketId", filters.marketId);
        const data = await api<PanaChartSummary>(
          `/admin/market/chart?${params.toString()}`
        );
        setMarkets(data.markets);
        setChart(data);
      } catch (cause) {
        onError(cause);
      } finally {
        setLoading(false);
      }
    },
    [onError]
  );

  useEffect(() => {
    void loadChart({ date: todayInIndia(), marketId: "", session: "all" });
  }, [loadChart]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    void loadChart({ date, marketId, session });
  };

  return (
    <>
      <Panel title="Pana Chart">
        <form onSubmit={handleSubmit}>
          <div className="chartFilterGrid">
            <Input
              label="Date"
              type="date"
              required
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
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
            <Select
              label="Session"
              value={session}
              onChange={(event) =>
                setSession(event.target.value as "all" | "open" | "close")
              }
            >
              <option value="all">-- Session --</option>
              <option value="open">Open</option>
              <option value="close">Close</option>
            </Select>
          </div>
          <Button type="submit" className="primary" disabled={loading}>
            {loading ? "Loading…" : "Reload"}
          </Button>
        </form>
      </Panel>

      {chart && (
        <>
          <Panel title="Overall Pana Summary">
            <SummaryStrip
              label="Grand Total (Single + Double + Triple Pana)"
              value={rupees(
                sumChartRows(chart.singlePana) +
                  sumChartRows(chart.doublePana) +
                  sumChartRows(chart.triplePana)
              )}
            />
          </Panel>
          <PanaGridPanel title="Single Pana" rows={chart.singlePana} />
          <PanaGridPanel title="Double Pana" rows={chart.doublePana} />
          <PanaGridPanel title="Triple Pana" rows={chart.triplePana} />
        </>
      )}
    </>
  );
}
