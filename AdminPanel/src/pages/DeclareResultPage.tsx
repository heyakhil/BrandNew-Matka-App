import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { api, type Market, type ResultDay } from "../api";
import { Button, Input, Select } from "../components/atoms";
import {
  DataTable,
  Pager,
  Panel,
  type DataTableHeader,
} from "../components/molecules";
import { todayInIndia, type ActionProps } from "../navigation";

type ResultSortKey =
  | "id"
  | "marketName"
  | "date"
  | "line"
  | "openPanna"
  | "closePanna"
  | "createdAt";

function formatDeclareMarketOption(market: Market, day?: ResultDay): string {
  if (!day || day.line === "—") {
    return day?.cancelled ? `✕ ${market.name} (Cancelled)` : market.name;
  }
  if (day.cancelled) {
    return `✕ ${market.name} (Cancelled)`;
  }
  if (day.openPanna && day.closePanna) {
    return `✅ ${market.name} (${day.line})`;
  }
  return `✓ ${market.name} (Open: ${day.line})`;
}

export function DeclareResultPage({
  markets,
  days,
  page,
  onPage,
  onChanged,
  onError,
}: ActionProps & {
  markets: Market[];
  days: ResultDay[];
  page: number;
  onPage: (page: number) => void;
}): ReactNode {
  const [marketId, setMarketId] = useState("");
  const [dateOverride, setDateOverride] = useState<string | null>(null);
  const [side, setSide] = useState<"open" | "close">("open");
  const [panna, setPanna] = useState("");
  const [dateDays, setDateDays] = useState<ResultDay[]>(days);

  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [historyRows, setHistoryRows] = useState<ResultDay[]>(days);
  const [sortBy, setSortBy] = useState<ResultSortKey>("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const selectedMarketId = marketId || markets[0]?._id || "";
  const selectedMarket = markets.find((market) => market._id === selectedMarketId);
  const date = dateOverride ?? selectedMarket?.sessionDate ?? todayInIndia();

  useEffect(() => {
    let active = true;
    const loadDateStatus = async (): Promise<void> => {
      try {
        const rows = await api<ResultDay[]>(
          `/admin/results/history?date=${encodeURIComponent(date)}`
        );
        if (active) setDateDays(rows);
      } catch {
        if (active) setDateDays(days);
      }
    };
    void loadDateStatus();
    return () => {
      active = false;
    };
  }, [date, days]);

  const loadPreviousResults = useCallback(async (): Promise<void> => {
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (appliedSearch.trim()) params.set("search", appliedSearch.trim());
      const rows = await api<ResultDay[]>(
        `/admin/results/history?${params.toString()}`
      );
      setHistoryRows(rows);
    } catch (cause) {
      onError(cause);
    }
  }, [page, appliedSearch, onError]);

  useEffect(() => {
    if (!appliedSearch.trim()) {
      setHistoryRows(days);
      return;
    }
    void loadPreviousResults();
  }, [days, appliedSearch, loadPreviousResults]);

  const dayByMarketId = new Map(
    dateDays
      .filter((day) => day.date === date)
      .map((day) => [day.marketId, day])
  );
  const selectedDay = dayByMarketId.get(selectedMarketId);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!selectedMarketId) {
      onError(new Error("Create a market first."));
      return;
    }
    if (!/^\d{3}$/.test(panna)) {
      onError(new Error("Enter exactly three digits."));
      return;
    }
    try {
      const result = await api<{ line: string; noop: boolean }>(
        "/admin/results/declare",
        {
          method: "POST",
          body: JSON.stringify({ marketId: selectedMarketId, date, side, panna }),
        }
      );
      onChanged(
        result.noop
          ? `Already declared: ${result.line}`
          : `Declared ${result.line}.`
      );
      setPanna("");
    } catch (cause) {
      onError(cause);
    }
  }

  async function reverse(
    day: ResultDay,
    targetSide: "open" | "close"
  ): Promise<void> {
    if (
      !window.confirm(
        `Revert the ${targetSide} result for ${day.date}? Credited winnings will be debited.`
      )
    ) {
      return;
    }
    try {
      await api("/admin/results/reverse", {
        method: "POST",
        body: JSON.stringify({
          marketId: day.marketId,
          date: day.date,
          side: targetSide,
        }),
      });
      onChanged("Result reverted.");
    } catch (cause) {
      onError(cause);
    }
  }

  async function cancel(day: ResultDay): Promise<void> {
    if (!window.confirm(`Cancel ${day.date}? Pending slips will be refunded.`)) {
      return;
    }
    try {
      await api("/admin/results/cancel", {
        method: "POST",
        body: JSON.stringify({ marketId: day.marketId, date: day.date }),
      });
      onChanged("Market day cancelled.");
    } catch (cause) {
      onError(cause);
    }
  }

  const marketNameFor = (day: ResultDay): string =>
    day.marketName ??
    markets.find((market) => market._id === day.marketId)?.name ??
    day.marketId;

  const toggleSort = (key: ResultSortKey): void => {
    if (sortBy === key) {
      setSortDir((current) => (current === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(key);
      setSortDir("desc");
    }
  };

  const sortedHistory = useMemo(() => {
    const copy = [...historyRows];
    copy.sort((a, b) => {
      let cmp = 0;
      switch (sortBy) {
        case "id":
          cmp = a._id.localeCompare(b._id);
          break;
        case "marketName":
          cmp = (
            a.marketName ??
            markets.find((m) => m._id === a.marketId)?.name ??
            ""
          ).localeCompare(
            b.marketName ??
              markets.find((m) => m._id === b.marketId)?.name ??
              ""
          );
          break;
        case "createdAt":
          cmp =
            new Date(a.createdAt ?? a.date).getTime() -
            new Date(b.createdAt ?? b.date).getTime();
          break;
        default:
          cmp = String(a[sortBy] ?? "").localeCompare(String(b[sortBy] ?? ""));
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
    return copy;
  }, [historyRows, sortBy, sortDir, markets]);

  const sortHeader = (key: ResultSortKey, label: string): DataTableHeader => {
    const active = sortBy === key;
    return {
      key,
      content: (
        <button
          type="button"
          className={active ? "sortHeaderBtn active" : "sortHeaderBtn"}
          onClick={() => toggleSort(key)}
        >
          <span>{label}</span>
          <span className="sortIndicator" aria-hidden="true">
            {!active ? "↕" : sortDir === "asc" ? "▲" : "▼"}
          </span>
        </button>
      ),
    };
  };

  return (
    <>
      <Panel title="Declare panna">
        <p>
          The jodi is calculated from the open and close pannas. Digits are
          stored in canonical order. Overnight results use the market's opening date.
        </p>
        <form className="formGrid" onSubmit={(event) => void submit(event)}>
          <Select
            label="Market"
            value={selectedMarketId}
            onChange={(event) => {
              setMarketId(event.target.value);
              setDateOverride(null);
            }}
          >
            {markets.map((market) => (
              <option key={market._id} value={market._id}>
                {formatDeclareMarketOption(market, dayByMarketId.get(market._id))}
              </option>
            ))}
          </Select>
          <Input
            label="Market date"
            type="date"
            required
            value={date}
            onChange={(event) => setDateOverride(event.target.value)}
          />
          <Select
            label="Draw"
            value={side}
            onChange={(event) => setSide(event.target.value as "open" | "close")}
          >
            <option value="open">
              {selectedDay?.openPanna ? "✓ Open (Declared)" : "Open"}
            </option>
            <option value="close">
              {selectedDay?.closePanna ? "✓ Close (Declared)" : "Close"}
            </option>
          </Select>
          <Input
            label="Panna"
            inputMode="numeric"
            pattern="[0-9]{3}"
            maxLength={3}
            required
            value={panna}
            onChange={(event) => setPanna(event.target.value.replace(/\D/g, ""))}
          />
          <Button type="submit" className="primary">
            Declare result
          </Button>
        </form>
      </Panel>

      <Panel title="Previous Results">
        <form
          className="inlineSearchBar"
          onSubmit={(event) => {
            event.preventDefault();
            onPage(1);
            setAppliedSearch(searchInput);
          }}
        >
          <input
            type="search"
            placeholder="Search by market, date, or result..."
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
          />
          <Button type="submit">🔍 Search</Button>
        </form>

        <DataTable
          headers={[
            sortHeader("id", "ID"),
            sortHeader("marketName", "Game Name"),
            sortHeader("date", "Result Date"),
            sortHeader("line", "Result"),
            sortHeader("openPanna", "Open pana"),
            sortHeader("closePanna", "Close pana"),
            "Action",
            sortHeader("createdAt", "Created At"),
          ]}
          isEmpty={sortedHistory.length === 0}
          emptyText="No previous results found."
        >
          {sortedHistory.map((day) => (
            <tr key={day._id}>
              <td>{day._id.slice(-6).toUpperCase()}</td>
              <td>{marketNameFor(day)}</td>
              <td>{day.date}</td>
              <td className="resultLine">
                {day.cancelled ? "Cancelled" : day.line}
              </td>
              <td>{day.openPanna ?? "—"}</td>
              <td>{day.closePanna ?? "—"}</td>
              <td className="actions">
                <Button
                  disabled={day.cancelled || day.line === "—"}
                  onClick={() =>
                    void reverse(day, day.closePanna ? "close" : "open")
                  }
                >
                  Revert
                </Button>
                <Button
                  disabled={day.cancelled}
                  onClick={() => void cancel(day)}
                >
                  Cancel
                </Button>
              </td>
              <td>
                {day.createdAt
                  ? new Date(day.createdAt).toLocaleString("en-IN")
                  : "—"}
              </td>
            </tr>
          ))}
        </DataTable>
        <Pager
          page={page}
          hasNext={historyRows.length === 25}
          onPage={onPage}
        />
      </Panel>
    </>
  );
}
