import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  api,
  type MarketDataCell,
  type MarketDataResponse,
  type SingleAnkMarketOption,
} from "../api";
import { Button, Input, Select } from "../components/atoms";
import { DEFAULT_PAGE_SIZE, DataTable, Pager, Panel } from "../components/molecules";
import { todayInIndia, type ActionProps } from "../navigation";

function formatPlainAmount(amountPaise: number): string {
  const val = amountPaise / 100;
  return Number.isInteger(val) ? String(val) : val.toFixed(2);
}

function formatCell(item?: MarketDataCell): string {
  if (!item) return "";
  return `${item.number} = ${formatPlainAmount(item.amountPaise)}`;
}

const CLIPBOARD_SEPARATOR = "------------------------";

const COLUMN_DEFS: ReadonlyArray<{
  key: keyof MarketDataResponse["columns"];
  label: string;
}> = [
  { key: "jodiDigit", label: "Jodi Digit" },
  { key: "halfSangamA", label: "Half Sangam A" },
  { key: "halfSangamB", label: "Half Sangam B" },
  { key: "fullSangam", label: "Full Sangam" },
  { key: "singleDigit", label: "Single Digit" },
  { key: "singlePana", label: "Single Pana" },
  { key: "doublePana", label: "Double Pana" },
  { key: "triplePana", label: "Triple Pana" },
];

function sumColumnPaise(cells: readonly MarketDataCell[]): number {
  return cells.reduce((sum, item) => sum + item.amountPaise, 0);
}

function buildClipboardText(data: MarketDataResponse): string {
  const marketName =
    data.markets.find((market) => market._id === data.marketId)?.name ??
    "All markets";
  const lines = [
    `Market: ${marketName}`,
    `Date: ${data.date}`,
    `Market Time: ${data.side === "open" ? "Open" : "Close"}`,
  ];
  let grandTotalPaise = 0;

  for (const { key, label } of COLUMN_DEFS) {
    const cells = data.columns[key];
    lines.push(label);
    for (const cell of cells) {
      lines.push(`${cell.number} - ${formatPlainAmount(cell.amountPaise)}`);
      grandTotalPaise += cell.amountPaise;
    }
    lines.push(CLIPBOARD_SEPARATOR);
  }

  lines.push(`Total  ${formatPlainAmount(grandTotalPaise)}`);
  return lines.join("\n");
}

async function writeTextToClipboard(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  try {
    const ok = document.execCommand("copy");
    if (!ok) throw new Error("Copy command failed.");
  } finally {
    document.body.removeChild(textarea);
  }
}

export function MarketDataPage({ onChanged, onError }: ActionProps): ReactNode {
  const [date, setDate] = useState(todayInIndia);
  const [marketId, setMarketId] = useState("");
  const [side, setSide] = useState<"open" | "close">("open");
  const [markets, setMarkets] = useState<SingleAnkMarketOption[]>([]);
  const [data, setData] = useState<MarketDataResponse | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const loadData = useCallback(
    async (filters: {
      date: string;
      marketId: string;
      side: "open" | "close";
    }): Promise<void> => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          date: filters.date,
          side: filters.side,
        });
        if (filters.marketId) params.set("marketId", filters.marketId);
        const res = await api<MarketDataResponse>(
          `/admin/market/data?${params.toString()}`
        );
        setMarkets(res.markets);
        if (res.marketId) setMarketId(res.marketId);
        setData(res);
      } catch (cause) {
        onError(cause);
      } finally {
        setLoading(false);
      }
    },
    [onError]
  );

  useEffect(() => {
    void loadData({ date: todayInIndia(), marketId: "", side: "open" });
  }, [loadData]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    setPage(1);
    void loadData({ date, marketId, side });
  };

  const handleCopy = async (): Promise<void> => {
    if (!data?.columns) return;
    try {
      await writeTextToClipboard(buildClipboardText(data));
      setCopied(true);
      onChanged("Market data copied to clipboard.");
      window.setTimeout(() => setCopied(false), 2000);
    } catch (cause) {
      onError(cause);
    }
  };

  const columns = data?.columns;
  const rowCount = columns
    ? Math.max(
        columns.jodiDigit.length,
        columns.halfSangamA.length,
        columns.halfSangamB.length,
        columns.fullSangam.length,
        columns.singleDigit.length,
        columns.singlePana.length,
        columns.doublePana.length,
        columns.triplePana.length
      )
    : 0;
  const totalPages = Math.max(1, Math.ceil(rowCount / DEFAULT_PAGE_SIZE));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIdx = (safePage - 1) * DEFAULT_PAGE_SIZE;
  const visibleCount = Math.max(0, Math.min(DEFAULT_PAGE_SIZE, rowCount - startIdx));

  return (
    <Panel title={`General Markets Record (${data?.date ?? date})`}>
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
            label="Market Name"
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
            onChange={(event) =>
              setSide(event.target.value as "open" | "close")
            }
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

      <DataTable
        headers={[
          "Sr No.",
          "Jodi Digit",
          "Half Sangam A",
          "Half Sangam B",
          "Full Sangam",
          "Single Digit",
          "Single Pana",
          "Double Pana",
          "Triple Pana",
        ]}
        isEmpty={!loading && rowCount === 0}
        emptyText="No bids recorded for this market and session."
      >
        {Array.from({ length: visibleCount }, (_, offset) => {
          const idx = startIdx + offset;
          return (
            <tr key={idx}>
              <td>{idx + 1}</td>
              <td>{formatCell(columns?.jodiDigit[idx])}</td>
              <td>{formatCell(columns?.halfSangamA[idx])}</td>
              <td>{formatCell(columns?.halfSangamB[idx])}</td>
              <td>{formatCell(columns?.fullSangam[idx])}</td>
              <td>{formatCell(columns?.singleDigit[idx])}</td>
              <td>{formatCell(columns?.singlePana[idx])}</td>
              <td>{formatCell(columns?.doublePana[idx])}</td>
              <td>{formatCell(columns?.triplePana[idx])}</td>
            </tr>
          );
        })}
        {columns && rowCount > 0 ? (
          <tr className="marketDataTotalRow">
            <td>
              <strong>Total.</strong>
            </td>
            {COLUMN_DEFS.map(({ key }) => (
              <td key={key}>
                <strong>{formatPlainAmount(sumColumnPaise(columns[key]))}</strong>
              </td>
            ))}
          </tr>
        ) : null}
      </DataTable>
      <Pager
        page={safePage}
        totalPages={totalPages}
        hasNext={safePage < totalPages}
        onPage={setPage}
      />
      <div className="marketDataCopyRow">
        <Button
          className="btnCopyClipboard"
          disabled={!columns || loading}
          onClick={() => void handleCopy()}
        >
          {copied ? "Copied!" : "Copy to Clipboard"}
        </Button>
      </div>
    </Panel>
  );
}
