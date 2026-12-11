import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  api,
  rupees,
  type Market,
  type ResultDay,
  type ResultWinnerPreview,
} from "../api";
import { Badge, Button, Input, Select } from "../components/atoms";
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
  const [winnerPreview, setWinnerPreview] =
    useState<ResultWinnerPreview | null>(null);
  const [showingWinners, setShowingWinners] = useState(false);
  const [loadingWinners, setLoadingWinners] = useState(false);
  const previewRequestId = useRef(0);

  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [historyRows, setHistoryRows] = useState<ResultDay[]>(days);
  const [sortBy, setSortBy] = useState<ResultSortKey>("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const selectedMarketId = marketId || markets[0]?._id || "";
  const selectedMarket = markets.find((market) => market._id === selectedMarketId);
  const date = dateOverride ?? selectedMarket?.sessionDate ?? todayInIndia();
  const jodiDigit = useMemo(
    () =>
      /^\d{3}$/.test(panna)
        ? String([...panna].reduce((total, digit) => total + Number(digit), 0) % 10)
        : "",
    [panna]
  );

  const clearWinnerPreview = useCallback((): void => {
    previewRequestId.current += 1;
    setWinnerPreview(null);
    setShowingWinners(false);
    setLoadingWinners(false);
  }, []);

  useEffect(() => {
    clearWinnerPreview();
    return () => {
      previewRequestId.current += 1;
    };
  }, [selectedMarketId, date, clearWinnerPreview]);

  const loadDateStatus = useCallback(async (): Promise<void> => {
    try {
      const rows = await api<ResultDay[]>(
        `/admin/results/history?date=${encodeURIComponent(date)}`
      );
      setDateDays(rows);
    } catch {
      setDateDays(days);
    }
  }, [date, days]);

  useEffect(() => {
    let active = true;
    const load = async (): Promise<void> => {
      try {
        const rows = await api<ResultDay[]>(
          `/admin/results/history?date=${encodeURIComponent(date)}`
        );
        if (active) setDateDays(rows);
      } catch {
        if (active) setDateDays(days);
      }
    };
    void load();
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
      clearWinnerPreview();
      await Promise.all([loadDateStatus(), loadPreviousResults()]);
    } catch (cause) {
      onError(cause);
    }
  }

  async function showWinners(): Promise<void> {
    if (!selectedMarketId) {
      onError(new Error("Create a market first."));
      return;
    }
    if (!/^\d{3}$/.test(panna)) {
      onError(new Error("Enter exactly three digits."));
      return;
    }
    const requestId = ++previewRequestId.current;
    setWinnerPreview(null);
    setShowingWinners(false);
    setLoadingWinners(true);
    try {
      const params = new URLSearchParams({
        marketId: selectedMarketId,
        date,
        side,
        panna,
      });
      const preview = await api<ResultWinnerPreview>(
        `/admin/results/winners-preview?${params.toString()}`
      );
      if (requestId === previewRequestId.current) {
        setWinnerPreview(preview);
        setShowingWinners(true);
      }
    } catch (cause) {
      if (requestId === previewRequestId.current) onError(cause);
    } finally {
      if (requestId === previewRequestId.current) setLoadingWinners(false);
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
      clearWinnerPreview();
      await Promise.all([loadDateStatus(), loadPreviousResults()]);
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
      clearWinnerPreview();
      await Promise.all([loadDateStatus(), loadPreviousResults()]);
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
              clearWinnerPreview();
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
            onChange={(event) => {
              setDateOverride(event.target.value);
              clearWinnerPreview();
            }}
          />
          <Select
            label="Draw"
            value={side}
            onChange={(event) => {
              setSide(event.target.value as "open" | "close");
              clearWinnerPreview();
            }}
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
            onChange={(event) => {
              setPanna(event.target.value.replace(/\D/g, ""));
              clearWinnerPreview();
            }}
          />
          <Input
            label="Jodi Digit"
            inputMode="numeric"
            maxLength={1}
            value={jodiDigit}
            readOnly
            aria-label="Calculated Jodi Digit"
            className="readonlyDigitInput"
            placeholder="—"
          />
          <div className="resultFormActions">
            <Button type="submit" className="primary">
              Declare Result
            </Button>
            <Button
              type="button"
              disabled={loadingWinners}
              onClick={() => void showWinners()}
            >
              {loadingWinners ? "Loading…" : "Show Winner"}
            </Button>
          </div>
        </form>
      </Panel>

      {showingWinners && winnerPreview ? (
        <Panel title="Potential Winner Details">
          <p>Preview for the selected draw and panna. No winnings have been credited by this preview.</p>
          {winnerPreview.requiresOpenPanna ? (
            <p>The open result is not declared. Jodi and sangam winners cannot be calculated yet, so this preview is incomplete.</p>
          ) : null}
          <div className="winnerSummaryGrid">
            <div className="winnerSummaryCard">
              <span>Total Biding Amount</span>
              <strong>{rupees(winnerPreview.totalBiddingPaise)}</strong>
            </div>
            <div className="winnerSummaryCard">
              <span>Projected Winning Amount</span>
              <strong>{rupees(winnerPreview.totalWinningPaise)}</strong>
            </div>
          </div>
          <DataTable
            headers={[
              "User Name",
              "Market Name",
              "Number",
              "Amount",
              "Winning Amount",
              "Action",
              "Created At",
            ]}
            isEmpty={winnerPreview.winners.length === 0}
            emptyText="No winners found for the selected draw and panna."
          >
            {winnerPreview.winners.map((winner) => (
              <tr key={winner._id}>
                <td>
                  {winner.userName}
                  {winner.userPhone ? (
                    <small className="cellMeta">{winner.userPhone}</small>
                  ) : null}
                </td>
                <td>{winner.marketName}</td>
                <td>{winner.numberLabel ?? "—"}</td>
                <td>{rupees(winner.amountPaise ?? 0)}</td>
                <td className="positive">{rupees(winner.winningPaise)}</td>
                <td>
                  <Badge>Potential win</Badge>
                </td>
                <td>
                  {winner.createdAt
                    ? new Date(winner.createdAt).toLocaleString("en-IN")
                    : winner.date}
                </td>
              </tr>
            ))}
          </DataTable>
        </Panel>
      ) : null}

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
                {/* <Button
                  disabled={day.cancelled}
                  onClick={() => void cancel(day)}
                >
                  Cancel
                </Button> */}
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
