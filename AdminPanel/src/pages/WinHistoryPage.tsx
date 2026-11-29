import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { api, type Winner } from "../api";
import { Button, Input } from "../components/atoms";
import {
  DataTable,
  Pager,
  Panel,
  paginateRows,
  type DataTableHeader,
} from "../components/molecules";
import type { ActionProps } from "../navigation";

type WinnerSortKey =
  | "displayId"
  | "marketName"
  | "userName"
  | "session"
  | "amountPaise"
  | "numberLabel"
  | "winningPaise"
  | "createdAt";

function formatPlainAmount(paise: number): string {
  const value = paise / 100;
  return value.toLocaleString("en-IN", {
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

export function WinHistoryPage({ onError }: ActionProps): ReactNode {
  const [date, setDate] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [winners, setWinners] = useState<Winner[]>([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);

  const [sortBy, setSortBy] = useState<WinnerSortKey>("createdAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (date) params.set("date", date);
      if (appliedSearch.trim()) params.set("search", appliedSearch.trim());
      const query = params.toString();
      const rows = await api<Winner[]>(
        query ? `/admin/reports/winners?${query}` : "/admin/reports/winners"
      );
      setWinners(rows);
    } catch (cause) {
      onError(cause);
    } finally {
      setLoading(false);
    }
  }, [date, appliedSearch, onError]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSearch = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput);
  };

  const toggleSort = (key: WinnerSortKey): void => {
    if (sortBy === key) {
      setSortDir((current) => (current === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(key);
      setSortDir("desc");
    }
  };

  const sortedWinners = useMemo(() => {
    const copy = [...winners];
    copy.sort((a, b) => {
      let cmp = 0;
      switch (sortBy) {
        case "amountPaise":
          cmp = (a.amountPaise ?? 0) - (b.amountPaise ?? 0);
          break;
        case "winningPaise":
          cmp = a.winningPaise - b.winningPaise;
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
  }, [winners, sortBy, sortDir]);

  const sortHeader = (key: WinnerSortKey, label: string): DataTableHeader => {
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

  const pagedWinners = paginateRows(sortedWinners, page);

  return (
    <Panel title="General Markets Record (Win History)">
      <div className="toolbar">
        <Input
          label="Market date (all recent if blank)"
          type="date"
          value={date}
          onChange={(event) => {
            setPage(1);
            setDate(event.target.value);
          }}
        />
        <form className="inlineSearchBar" onSubmit={handleSearch}>
          <input
            type="search"
            placeholder="Search winner, market, number..."
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
          />
          <Button type="submit" disabled={loading}>
            {loading ? "…" : "🔍 Search"}
          </Button>
        </form>
      </div>

      <DataTable
        headers={[
          sortHeader("displayId", "ID"),
          sortHeader("marketName", "Market Name"),
          sortHeader("userName", "Winner Name"),
          sortHeader("session", "Session"),
          sortHeader("amountPaise", "Amount"),
          sortHeader("numberLabel", "Number"),
          sortHeader("winningPaise", "Win Amount"),
          sortHeader("createdAt", "Created At"),
        ]}
        isEmpty={!loading && sortedWinners.length === 0}
        emptyText="No winning records found."
      >
        {pagedWinners.items.map((row) => (
          <tr key={row._id}>
            <td>{row.displayId ?? row._id.slice(-6).toUpperCase()}</td>
            <td>{row.marketName}</td>
            <td>
              {row.userName}
              {row.userPhone ? (
                <small className="cellMeta">{row.userPhone}</small>
              ) : null}
            </td>
            <td>{row.session ?? "—"}</td>
            <td>{formatPlainAmount(row.amountPaise ?? 0)}</td>
            <td>{row.numberLabel ?? "—"}</td>
            <td className="positive">{formatPlainAmount(row.winningPaise)}</td>
            <td>
              {row.createdAt
                ? new Date(row.createdAt).toLocaleString("en-IN")
                : row.date}
            </td>
          </tr>
        ))}
      </DataTable>
      <Pager
        page={pagedWinners.safePage}
        totalPages={pagedWinners.totalPages}
        hasNext={pagedWinners.hasNext}
        onPage={setPage}
      />
    </Panel>
  );
}
