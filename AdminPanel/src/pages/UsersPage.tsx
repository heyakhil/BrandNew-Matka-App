import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  api,
  rupees,
  type User,
  type UserListResponse,
  type WithdrawDetailsResponse,
  type WithdrawDetailsRow,
} from "../api";
import {
  Badge,
  Button,
  Input,
  Select,
  WhatsAppIcon,
} from "../components/atoms";
import {
  DataTable,
  Pager,
  Panel,
  type DataTableHeader,
} from "../components/molecules";
import {
  BlockUserModal,
  DeleteUserModal,
  UserProfileView,
  WalletAdjustmentModal,
  WithdrawDetailsSection,
  type WalletActionState,
} from "../components/organisms";
import type { ActionProps } from "../navigation";

function whatsappUrlForPhone(phone?: string): string | null {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length === 10) return `https://wa.me/91${digits}`;
  if (digits.length >= 11) return `https://wa.me/${digits}`;
  return null;
}

type StatusFilter = "all" | "active" | "blocked";
type SortField =
  | "createdAt"
  | "balance"
  | "totalGameAmount"
  | "totalWon"
  | "totalWithdraw"
  | "totalBonus";
type SortDir = "asc" | "desc";

export function UsersPage({
  refreshKey,
  canManage = true,
  canAdjustWallet = true,
  onChanged,
  onError,
}: ActionProps & {
  refreshKey: number;
  canManage?: boolean;
  canAdjustWallet?: boolean;
}): ReactNode {
  const [searchInput, setSearchInput] = useState("");
  const [statusInput, setStatusInput] = useState<StatusFilter>("all");
  const [registeredDateInput, setRegisteredDateInput] = useState("");

  const [appliedFilters, setAppliedFilters] = useState<{
    search: string;
    status: StatusFilter;
    registeredDate: string;
  }>({ search: "", status: "all", registeredDate: "" });

  const [sortBy, setSortBy] = useState<SortField>("createdAt");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const [users, setUsers] = useState<User[]>([]);
  const [usersTotal, setUsersTotal] = useState(0);
  const [usersPage, setUsersPage] = useState(1);
  const [usersPageSize, setUsersPageSize] = useState(25);

  const [withdrawRows, setWithdrawRows] = useState<WithdrawDetailsRow[]>([]);
  const [withdrawTotal, setWithdrawTotal] = useState(0);
  const [withdrawPage, setWithdrawPage] = useState(1);
  const [withdrawPageSize, setWithdrawPageSize] = useState(25);

  const [loading, setLoading] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [blockTarget, setBlockTarget] = useState<User | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [walletAction, setWalletAction] = useState<WalletActionState | null>(null);

  const buildBaseQuery = useCallback(
    (pageNumber: number): URLSearchParams => {
      const params = new URLSearchParams({
        page: String(pageNumber),
        status: appliedFilters.status,
      });
      if (appliedFilters.search.trim()) {
        params.set("search", appliedFilters.search.trim());
      }
      if (appliedFilters.registeredDate) {
        params.set("registeredDate", appliedFilters.registeredDate);
      }
      return params;
    },
    [appliedFilters]
  );

  const loadUsers = useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const params = buildBaseQuery(usersPage);
      params.set("sortBy", sortBy);
      params.set("sortDir", sortDir);
      const data = await api<UserListResponse>(`/admin/users?${params.toString()}`);
      setUsers(data.users);
      setUsersTotal(data.total);
      setUsersPageSize(data.pageSize);
    } catch (cause) {
      onError(cause);
    } finally {
      setLoading(false);
    }
  }, [buildBaseQuery, usersPage, sortBy, sortDir, onError]);

  const loadWithdrawDetails = useCallback(async (): Promise<void> => {
    try {
      const params = buildBaseQuery(withdrawPage);
      const data = await api<WithdrawDetailsResponse>(
        `/admin/users/withdraw-details?${params.toString()}`
      );
      setWithdrawRows(data.rows);
      setWithdrawTotal(data.total);
      setWithdrawPageSize(data.pageSize);
    } catch (cause) {
      onError(cause);
    }
  }, [buildBaseQuery, withdrawPage, onError]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers, refreshKey]);

  useEffect(() => {
    void loadWithdrawDetails();
  }, [loadWithdrawDetails, refreshKey]);

  const applySearch = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    setUsersPage(1);
    setWithdrawPage(1);
    setAppliedFilters({
      search: searchInput,
      status: statusInput,
      registeredDate: registeredDateInput,
    });
  };

  const clearFilters = (): void => {
    setSearchInput("");
    setStatusInput("all");
    setRegisteredDateInput("");
    setUsersPage(1);
    setWithdrawPage(1);
    setAppliedFilters({ search: "", status: "all", registeredDate: "" });
  };

  const toggleSort = (field: SortField): void => {
    setUsersPage(1);
    if (sortBy === field) {
      setSortDir((current) => (current === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(field);
      setSortDir("desc");
    }
  };

  const sortHeader = (field: SortField, label: string): DataTableHeader => {
    const active = sortBy === field;
    const indicator = !active ? "↕" : sortDir === "asc" ? "▲" : "▼";
    return {
      key: field,
      content: (
        <button
          type="button"
          className={active ? "sortHeaderBtn active" : "sortHeaderBtn"}
          onClick={() => toggleSort(field)}
        >
          <span>{label}</span>
          <span className="sortIndicator" aria-hidden="true">
            {indicator}
          </span>
        </button>
      ),
    };
  };

  const tableHeaders: DataTableHeader[] = [
    "Player",
    "Phone",
    sortHeader("balance", "Balance"),
    sortHeader("totalGameAmount", "Total Game Amount"),
    sortHeader("totalWon", "Total Won"),
    sortHeader("totalWithdraw", "Total Withdraw"),
    sortHeader("totalBonus", "Total Bonus"),
    "Joined",
    "Status",
    "Actions",
  ];

  const hasActiveFilters =
    Boolean(appliedFilters.search.trim()) ||
    appliedFilters.status !== "all" ||
    Boolean(appliedFilters.registeredDate);

  return (
    <>
      {selectedUserId ? (
        <UserProfileView
          userId={selectedUserId}
          refreshKey={refreshKey}
          canManage={canManage}
          canAdjustWallet={canAdjustWallet}
          onBack={() => setSelectedUserId(null)}
          onOpenUser={setSelectedUserId}
          onBlockToggle={setBlockTarget}
          onWalletAdjust={(user, mode) => setWalletAction({ user, mode })}
          onError={onError}
        />
      ) : (
        <>
          <Panel title={`Players (${usersTotal})`}>
            <form className="userFilterBar" onSubmit={applySearch}>
              <Input
                label="Search"
                placeholder="User ID, name, or phone"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
              />
              <Select
                label="Status"
                value={statusInput}
                onChange={(event) =>
                  setStatusInput(event.target.value as StatusFilter)
                }
              >
                <option value="all">All</option>
                <option value="active">Active</option>
                <option value="blocked">Blocked</option>
              </Select>
              <Input
                label="Registration Date"
                type="date"
                value={registeredDateInput}
                onChange={(event) => setRegisteredDateInput(event.target.value)}
              />
              <div className="userFilterActions">
                <Button type="submit" className="primary" disabled={loading}>
                  {loading ? "Searching…" : "Filter"}
                </Button>
                {hasActiveFilters && (
                  <Button onClick={clearFilters}>Clear</Button>
                )}
              </div>
            </form>

            <DataTable
              headers={tableHeaders}
              isEmpty={users.length === 0}
              emptyText="No players match your filters."
            >
              {users.map((user) => (
                <tr key={user._id}>
                  <td>
                    <button
                      type="button"
                      className="linkButton"
                      onClick={() => setSelectedUserId(user._id)}
                    >
                      {user.name || user.email || user.phone || user._id}
                    </button>
                    <small className="cellMeta">
                      ID: {user._id}
                      {user.email ? ` • ${user.email}` : ""}
                    </small>
                  </td>
                  <td>
                    {user.phone ?? "—"}
                    {user.dob ? <small className="cellMeta">DOB: {user.dob}</small> : null}
                  </td>
                  <td>{rupees(user.balancePaise)}</td>
                  <td>{rupees(user.totalGameAmountPaise ?? 0)}</td>
                  <td className={(user.totalWonPaise ?? 0) > 0 ? "positive" : ""}>
                    {rupees(user.totalWonPaise ?? 0)}
                  </td>
                  <td>{rupees(user.totalWithdrawPaise ?? 0)}</td>
                  <td>{rupees(user.totalBonusPaise ?? 0)}</td>
                  <td>{new Date(user.createdAt).toLocaleDateString("en-IN")}</td>
                  <td>
                    <Badge tone={user.disabled ? "off" : "active"}>
                      {user.disabled ? "Blocked" : "Active"}
                    </Badge>
                  </td>
                  <td className="actions">
                    <Button onClick={() => setSelectedUserId(user._id)}>
                      View profile
                    </Button>
                    {(() => {
                      const waUrl = whatsappUrlForPhone(user.phone);
                      return waUrl ? (
                        <a
                          className="btnLink btnWhatsapp btnIconOnly"
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`WhatsApp ${user.phone}`}
                          title={`WhatsApp ${user.phone}`}
                        >
                          <WhatsAppIcon />
                        </a>
                      ) : (
                        <Button
                          className="btnWhatsapp btnIconOnly"
                          disabled
                          aria-label="WhatsApp unavailable"
                          title="No valid phone number"
                        >
                          <WhatsAppIcon />
                        </Button>
                      );
                    })()}
                    {canManage && (
                      <>
                        <Button
                          className={user.disabled ? "btnAccept" : "btnReject"}
                          onClick={() => setBlockTarget(user)}
                        >
                          {user.disabled ? "Unblock" : "Block"}
                        </Button>
                        <Button
                          className="btnReject"
                          onClick={() => setDeleteTarget(user)}
                        >
                          Delete
                        </Button>
                      </>
                    )}
                    {canAdjustWallet && (
                      <>
                        <Button onClick={() => setWalletAction({ user, mode: "add" })}>
                          Add money
                        </Button>
                        <Button onClick={() => setWalletAction({ user, mode: "deduct" })}>
                          Deduct money
                        </Button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </DataTable>
            <Pager
              page={usersPage}
              hasNext={usersPage * usersPageSize < usersTotal}
              onPage={setUsersPage}
            />
          </Panel>

          <WithdrawDetailsSection
            rows={withdrawRows}
            total={withdrawTotal}
            page={withdrawPage}
            pageSize={withdrawPageSize}
            onPage={setWithdrawPage}
            onSelectUser={setSelectedUserId}
          />
        </>
      )}

      {blockTarget && (
        <BlockUserModal
          user={blockTarget}
          onClose={() => setBlockTarget(null)}
          onChanged={onChanged}
          onError={onError}
        />
      )}

      {deleteTarget && (
        <DeleteUserModal
          user={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onChanged={onChanged}
          onError={onError}
        />
      )}

      {walletAction && (
        <WalletAdjustmentModal
          action={walletAction}
          onChangeMode={(mode) =>
            setWalletAction((current) => (current ? { ...current, mode } : null))
          }
          onClose={() => setWalletAction(null)}
          onChanged={onChanged}
          onError={onError}
        />
      )}
    </>
  );
}
