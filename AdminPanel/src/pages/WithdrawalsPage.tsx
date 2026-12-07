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
  type WithdrawHistoryItem,
  type WithdrawHistoryResponse,
} from "../api";
import { Badge, Button } from "../components/atoms";
import {
  DataTable,
  Pager,
  Panel,
  SummaryStrip,
  type DataTableHeader,
} from "../components/molecules";
import type { ActionProps } from "../navigation";

type WithdrawSortKey =
  | "displayId"
  | "userName"
  | "userPhone"
  | "amountPaise"
  | "payableAmountPaise"
  | "requestType"
  | "method"
  | "upiName"
  | "upiId"
  | "bankName"
  | "bankNumber"
  | "bankIfsc"
  | "statusLabel"
  | "failedReason"
  | "createdAt";

function formatAmount(paise: number): string {
  const value = paise / 100;
  return value.toLocaleString("en-IN", {
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

export function WithdrawalsPage({
  canApprove = true,
  onChanged,
  onError,
}: ActionProps & { canApprove?: boolean }): ReactNode {
  const [rows, setRows] = useState<WithdrawHistoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [todayTotal, setTodayTotal] = useState(0);
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [sortBy, setSortBy] = useState<WithdrawSortKey>("createdAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (appliedSearch.trim()) params.set("search", appliedSearch.trim());
      const res = await api<WithdrawHistoryResponse>(
        `/admin/withdrawals/history?${params.toString()}`
      );
      setRows(res.rows);
      setTotal(res.total);
      setPageSize(res.pageSize);
      setTodayTotal(res.todayTotalPaise);
    } catch (cause) {
      onError(cause);
    } finally {
      setLoading(false);
    }
  }, [page, appliedSearch, onError]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSearch = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput);
  };

  const handleAction = async (
    item: WithdrawHistoryItem,
    action: "accept" | "reject"
  ): Promise<void> => {
    const promptLabel =
      action === "accept"
        ? `Approve withdrawal of ${rupees(item.amountPaise)} for ${item.userName}?`
        : `Reject withdrawal of ${rupees(item.amountPaise)} for ${item.userName}? Any held amount will be refunded to their wallet.`;
    if (!window.confirm(promptLabel)) return;
    const note =
      action === "reject"
        ? window.prompt("Optional failed/rejection reason:", "") ?? ""
        : "";
    setBusyId(item._id);
    try {
      await api(`/admin/withdrawals/${item._id}/${action}`, {
        method: "POST",
        body: JSON.stringify(note.trim() ? { note: note.trim() } : {}),
      });
      onChanged(
        action === "accept"
          ? `Withdrawal of ${rupees(item.amountPaise)} approved.`
          : `Withdrawal of ${rupees(item.amountPaise)} rejected.`
      );
      await load();
    } catch (cause) {
      onError(cause);
    } finally {
      setBusyId(null);
    }
  };

  const toggleSort = (key: WithdrawSortKey): void => {
    if (sortBy === key) {
      setSortDir((current) => (current === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(key);
      setSortDir("desc");
    }
  };

  const sortedRows = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => {
      let cmp = 0;
      switch (sortBy) {
        case "amountPaise":
        case "payableAmountPaise":
          cmp = a[sortBy] - b[sortBy];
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
  }, [rows, sortBy, sortDir]);

  const sortHeader = (key: WithdrawSortKey, label: string): DataTableHeader => {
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

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <Panel title="Withdrawal history">
      <SummaryStrip label="Today's approved withdrawals" value={rupees(todayTotal)} />
      <form className="inlineSearchBar" onSubmit={handleSearch}>
        <input
          type="search"
          placeholder="Search ID, name, phone, mode, UPI, bank, status..."
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
        />
        <Button type="submit" disabled={loading}>
          {loading ? "…" : "🔍 Search"}
        </Button>
      </form>
      <DataTable
        headers={[
          sortHeader("displayId", "ID"),
          sortHeader("userName", "Name"),
          sortHeader("userPhone", "Phone"),
          sortHeader("amountPaise", "Amount"),
          sortHeader("payableAmountPaise", "Payable Amount"),
          sortHeader("requestType", "Request Type"),
          sortHeader("method", "Withdraw Mode"),
          sortHeader("upiName", "UPI Name"),
          sortHeader("upiId", "UPI ID"),
          sortHeader("bankName", "Bank Name"),
          sortHeader("bankNumber", "Bank Number"),
          sortHeader("bankIfsc", "Bank IFSC"),
          sortHeader("statusLabel", "Status"),
          sortHeader("failedReason", "Failed Reason"),
          "Action",
          sortHeader("createdAt", "Created At"),
        ]}
        isEmpty={!loading && sortedRows.length === 0}
        emptyText="No withdrawal records found."
      >
        {sortedRows.map((row) => (
          <tr key={row._id}>
            <td>{row.displayId}</td>
            <td>{row.userName}</td>
            <td>
              {row.userPhone ? (
                <a className="phoneLink" href={`tel:${row.userPhone}`}>
                  {row.userPhone}
                </a>
              ) : (
                "—"
              )}
            </td>
            <td>{formatAmount(row.amountPaise)}</td>
            <td>{formatAmount(row.payableAmountPaise)}</td>
            <td>{row.requestType}</td>
            <td>{row.method}</td>
            <td>{row.upiName || ""}</td>
            <td>{row.upiId || ""}</td>
            <td>{row.bankName || ""}</td>
            <td>{row.bankNumber || ""}</td>
            <td>{row.bankIfsc || ""}</td>
            <td>
              <Badge
                tone={
                  row.status === "pending"
                    ? "pending"
                    : row.status === "rejected"
                    ? "off"
                    : "active"
                }
              >
                {row.statusLabel}
              </Badge>
            </td>
            <td>{row.failedReason || ""}</td>
            <td className="actions">
              {row.status === "pending" && canApprove ? (
                <>
                  <Button
                    className="btnAccept"
                    disabled={busyId === row._id}
                    onClick={() => void handleAction(row, "accept")}
                  >
                    Accept
                  </Button>
                  <Button
                    className="btnReject"
                    disabled={busyId === row._id}
                    onClick={() => void handleAction(row, "reject")}
                  >
                    Reject
                  </Button>
                </>
              ) : (
                <span className="cellMetaInline">
                  {row.status === "pending" ? "View only" : "No Action"}
                </span>
              )}
            </td>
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
