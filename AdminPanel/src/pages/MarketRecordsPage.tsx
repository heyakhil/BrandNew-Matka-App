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
  type MarketRecordItem,
  type MarketRecordsResponse,
} from "../api";
import { Badge, Button, Input } from "../components/atoms";
import {
  DataTable,
  ModalDialog,
  Pager,
  Panel,
  type DataTableHeader,
} from "../components/molecules";
import type { ActionProps } from "../navigation";

type RecordSortKey =
  | "displayId"
  | "marketName"
  | "userName"
  | "userPhone"
  | "session"
  | "numberLabel"
  | "amountPaise"
  | "winningPaise"
  | "status"
  | "createdAt";

function formatPlainAmount(paise: number): string {
  const val = paise / 100;
  return val.toLocaleString("en-IN", {
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

export function MarketRecordsPage({
  onChanged,
  onError,
}: ActionProps): ReactNode {
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [total, setTotal] = useState(0);
  const [rows, setRows] = useState<MarketRecordItem[]>([]);
  const [loading, setLoading] = useState(false);

  const [sortBy, setSortBy] = useState<RecordSortKey>("createdAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const [editing, setEditing] = useState<MarketRecordItem | null>(null);
  const [editValue, setEditValue] = useState("");
  const [saving, setSaving] = useState(false);

  const loadRecords = useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (appliedSearch.trim()) params.set("search", appliedSearch.trim());
      const data = await api<MarketRecordsResponse>(
        `/admin/market/records?${params.toString()}`
      );
      setRows(data.rows);
      setTotal(data.total);
      setPageSize(data.pageSize);
    } catch (cause) {
      onError(cause);
    } finally {
      setLoading(false);
    }
  }, [page, appliedSearch, onError]);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  const handleSearch = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput);
  };

  const toggleSort = (key: RecordSortKey): void => {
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
          cmp = a.amountPaise - b.amountPaise;
          break;
        case "winningPaise":
          cmp = (a.winningPaise ?? -1) - (b.winningPaise ?? -1);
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

  const sortHeader = (key: RecordSortKey, label: string): DataTableHeader => {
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

  const openEdit = (row: MarketRecordItem): void => {
    setEditing(row);
    setEditValue(row.editValue);
  };

  const submitEdit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await api(
        `/admin/market/records/${editing.betId}/${editing.slipIndex}`,
        {
          method: "PATCH",
          body: JSON.stringify({ value: editValue.trim() }),
        }
      );
      setEditing(null);
      onChanged("Market record updated.");
      await loadRecords();
    } catch (cause) {
      onError(cause);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Panel title="General Markets Record">
      <form className="inlineSearchBar" onSubmit={handleSearch}>
        <input
          type="search"
          placeholder="Search by ID, market, user, phone, number..."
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
          sortHeader("marketName", "Market Name"),
          sortHeader("userName", "User Name"),
          sortHeader("userPhone", "User Phone"),
          sortHeader("session", "Session"),
          sortHeader("numberLabel", "Number"),
          sortHeader("amountPaise", "Amount"),
          sortHeader("winningPaise", "Win Amount"),
          sortHeader("status", "Status"),
          sortHeader("createdAt", "Created At"),
          "Actions",
        ]}
        isEmpty={sortedRows.length === 0}
        emptyText="No market records found."
      >
        {sortedRows.map((row) => (
          <tr key={`${row.betId}-${row.slipIndex}`}>
            <td>{row.displayId}</td>
            <td>{row.marketName}</td>
            <td>{row.userName}</td>
            <td>{row.userPhone}</td>
            <td>{row.session || ""}</td>
            <td>{row.numberLabel}</td>
            <td>{formatPlainAmount(row.amountPaise)}</td>
            <td>
              {row.winningPaise === null
                ? "NULL"
                : formatPlainAmount(row.winningPaise)}
            </td>
            <td>
              <Badge
                tone={
                  row.status === "WON"
                    ? "active"
                    : row.status === "PENDING"
                    ? "pending"
                    : "off"
                }
              >
                {row.status}
              </Badge>
            </td>
            <td>{new Date(row.createdAt).toLocaleString("en-IN")}</td>
            <td className="actions">
              <Button
                className="btnEditIcon"
                disabled={!row.editable}
                title={
                  row.editable
                    ? "Edit slip number"
                    : "Only pending slips can be edited"
                }
                onClick={() => openEdit(row)}
              >
                ✎
              </Button>
            </td>
          </tr>
        ))}
      </DataTable>

      <Pager
        page={page}
        hasNext={page * pageSize < total}
        onPage={setPage}
      />

      {editing && (
        <ModalDialog
          title={`Edit Record (${editing.displayId})`}
          onClose={() => setEditing(null)}
          closeDisabled={saving}
        >
          <p>
            <strong>{editing.marketName}</strong> • {editing.userName} (
            {editing.numberLabel})
          </p>
          {editing.editHint ? <p>{editing.editHint}</p> : null}
          <form className="stack" onSubmit={(event) => void submitEdit(event)}>
            <Input
              label="New Number / Digit / Panna"
              required
              inputMode="numeric"
              pattern={
                editing.slipType === "halfSangam"
                  ? "[0-9]{4}"
                  : editing.slipType === "fullSangam"
                  ? "[0-9]{6}"
                  : undefined
              }
              maxLength={
                editing.slipType === "halfSangam"
                  ? 4
                  : editing.slipType === "fullSangam"
                  ? 6
                  : undefined
              }
              value={editValue}
              onChange={(event) =>
                setEditValue(event.target.value.replace(/\D/g, ""))
              }
            />
            <div className="actions">
              <Button type="submit" className="primary" disabled={saving}>
                {saving ? "Saving…" : "Save"}
              </Button>
              <Button onClick={() => setEditing(null)} disabled={saving}>
                Cancel
              </Button>
            </div>
          </form>
        </ModalDialog>
      )}
    </Panel>
  );
}
