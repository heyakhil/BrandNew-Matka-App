import { useEffect, useState, type ReactNode } from "react";
import { api, rupees, type MarketReport } from "../api";
import { Input, Select } from "../components/atoms";
import { DataTable, Pager, Panel, paginateRows } from "../components/molecules";
import type { ActionProps } from "../navigation";

export function MarketProfitReportPage({ onError }: ActionProps): ReactNode {
  const [date, setDate] = useState("");
  const [markets, setMarkets] = useState<MarketReport[]>([]);
  const [marketId, setMarketId] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const query = date ? `?date=${date}` : "";
    const load = async (): Promise<void> => {
      try {
        const rows = await api<MarketReport[]>(`/admin/reports/markets${query}`);
        if (active) setMarkets(rows);
      } catch (cause) {
        if (active) onError(cause);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [date, onError]);

  const filtered = markets.filter(
    (row) => !marketId || row.marketId === marketId
  );
  const paged = paginateRows(filtered, page);

  return (
    <Panel title="Market profit report">
      <div className="toolbar">
        <Input
          label="Market date (today if blank)"
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
        />
        <Select
          label="Market"
          value={marketId}
          onChange={(event) => setMarketId(event.target.value)}
        >
          <option value="">All markets</option>
          {markets.map((market) => (
            <option key={market.marketId} value={market.marketId}>
              {market.marketName}
            </option>
          ))}
        </Select>
        {loading && <span>Loading…</span>}
      </div>
      <DataTable
        headers={["Market", "Total bids", "Winnings", "Profit", "Winners"]}
        isEmpty={!loading && markets.length === 0}
        emptyText="No records found."
      >
        {paged.items.map((row) => (
          <tr key={row.marketId}>
            <td>{row.marketName}</td>
            <td>{rupees(row.bidPaise)}</td>
            <td>{rupees(row.winningPaise)}</td>
            <td className={row.profitPaise < 0 ? "negative" : "positive"}>
              {rupees(row.profitPaise)}
            </td>
            <td>{row.winners}</td>
          </tr>
        ))}
      </DataTable>
      <Pager
        page={paged.safePage}
        totalPages={paged.totalPages}
        hasNext={paged.hasNext}
        onPage={setPage}
      />
    </Panel>
  );
}
