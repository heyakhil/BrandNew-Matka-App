import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  api,
  rupees,
  type Transaction,
  type TransactionListResponse,
} from "../../api";
import type { ActionProps } from "../../navigation";
import { Badge, Button } from "../atoms";
import {
  DataTable,
  Pager,
  Panel,
  SummaryStrip,
  type DataTableHeader,
} from "../molecules";

type TxSortKey =
  | "userName"
  | "previousAmountPaise"
  | "amountPaise"
  | "balanceAfterPaise"
  | "typeLabel"
  | "details"
  | "referenceId"
  | "createdAt";

function formatPlainAmount(paise: number): string {
  return (paise / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function TransactionHistoryView({
  type,
  onError,
}: ActionProps & { type: "all" | "deposit" | "withdrawal" }): ReactNode {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [todayTotal, setTodayTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [loading, setLoading] = useState(false);

  const [sortBy, setSortBy] = useState<TxSortKey>("createdAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  useEffect(() => {
    setPage(1);
  }, [type]);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        type,
        page: String(page),
      });
      if (appliedSearch.trim()) params.set("search", appliedSearch.trim());
      const res = await api<TransactionListResponse>(
        `/admin/transactions?${params.toString()}`
      );
      setTransactions(res.rows);
      setTotal(res.total);
      setPageSize(res.pageSize);
      setTodayTotal(res.todayTotalPaise);
    } catch (cause) {
      onError(cause);
    } finally {
      setLoading(false);
    }
  }, [type, page, appliedSearch, onError]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSearch = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput);
  };

  const toggleSort = (key: TxSortKey): void => {
    if (sortBy === key) {
      setSortDir((current) => (current === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(key);
      setSortDir("desc");
    }
  };

  const sortedRows = useMemo(() => {
    const copy = [...transactions];
    copy.sort((a, b) => {
      let cmp = 0;
      switch (sortBy) {
        case "previousAmountPaise":
          cmp = a.previousAmountPaise - b.previousAmountPaise;
          break;
        case "amountPaise":
          cmp = a.amountPaise - b.amountPaise;
          break;
        case "balanceAfterPaise":
          cmp = a.balanceAfterPaise - b.balanceAfterPaise;
          break;
        case "createdAt":
          cmp = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
          break;
        default:
          cmp = String(a[sortBy] ?? "").localeCompare(String(b[sortBy] ?? ""));
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
    return copy;
  }, [transactions, sortBy, sortDir]);

  const sortHeader = (key: TxSortKey, label: string): DataTableHeader => {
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

  const title =
    type === "deposit"
      ? "Deposit history"
      : type === "withdrawal"
      ? "Withdrawal history"
      : "Transaction history";

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <Panel title={title}>
      <SummaryStrip
        label={`Today's ${type === "all" ? "volume" : "total"}`}
        value={rupees(todayTotal)}
      />
      <form className="inlineSearchBar" onSubmit={handleSearch}>
        <input
          type="search"
          placeholder="Search player, phone, type, details, reference..."
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
        />
        <Button type="submit" disabled={loading}>
          {loading ? "…" : "🔍 Search"}
        </Button>
      </form>
      <DataTable
        headers={[
          sortHeader("userName", "Player"),
          sortHeader("previousAmountPaise", "Previous amount"),
          sortHeader("amountPaise", "Transaction amount"),
          sortHeader("balanceAfterPaise", "Current amount"),
          sortHeader("typeLabel", "Type"),
          sortHeader("details", "Details"),
          sortHeader("referenceId", "Reference"),
          sortHeader("createdAt", "Date"),
        ]}
        isEmpty={!loading && sortedRows.length === 0}
        emptyText="No transactions found."
      >
        {sortedRows.map((row) => (
          <tr key={row._id}>
            <td>
              {row.userName}
              <small className="cellMeta">{row.phone ?? ""}</small>
            </td>
            <td>{formatPlainAmount(row.previousAmountPaise)}</td>
            <td className={row.amountPaise < 0 ? "negative" : "positive"}>
              {formatPlainAmount(Math.abs(row.amountPaise))}
            </td>
            <td>{formatPlainAmount(row.balanceAfterPaise)}</td>
            <td>
              <Badge tone={row.amountPaise < 0 ? "off" : "active"}>
                {row.typeLabel}
              </Badge>
            </td>
            <td>{row.details}</td>
            <td>{row.referenceId}</td>
            <td>{new Date(row.createdAt).toLocaleString("en-IN")}</td>
          </tr>
        ))}
      </DataTable>
      <Pager
        page={page}
        totalPages={totalPages}
        hasNext={page < totalPages}
        onPage={setPage}
      />
    </Panel>
  );
}
