import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, rupees, type User, type UserProfileData } from "../../api";
import { BackIcon, Badge, Button } from "../atoms";
import { DataTable, Pager, Panel, StatCard, paginateRows } from "../molecules";

type ProfileTab = "withdrawals" | "bids" | "transactions";
type TransactionFilter = "all" | "credit" | "debit";

export function UserProfileView({
  userId,
  refreshKey,
  canManage = true,
  canAdjustWallet = true,
  onBack,
  onOpenUser,
  onBlockToggle,
  onWalletAdjust,
  onError,
}: {
  userId: string;
  refreshKey: number;
  canManage?: boolean;
  canAdjustWallet?: boolean;
  onBack: () => void;
  onOpenUser: (userId: string) => void;
  onBlockToggle: (user: User) => void;
  onWalletAdjust: (user: User, mode: "add" | "deduct") => void;
  onError: (cause: unknown) => void;
}): ReactNode {
  const [profile, setProfile] = useState<UserProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ProfileTab>("withdrawals");
  const [txFilter, setTxFilter] = useState<TransactionFilter>("all");
  const [auditPage, setAuditPage] = useState(1);
  const [withdrawPage, setWithdrawPage] = useState(1);
  const [bidPage, setBidPage] = useState(1);
  const [txPage, setTxPage] = useState(1);
  const [ordersPage, setOrdersPage] = useState(1);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const data = await api<UserProfileData>(`/admin/users/${userId}/profile`);
      setProfile(data);
    } catch (cause) {
      onError(cause);
    } finally {
      setLoading(false);
    }
  }, [userId, onError]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const filteredTransactions = useMemo(() => {
    if (!profile) return [];
    if (txFilter === "all") return profile.transactions;
    return profile.transactions.filter((tx) => tx.direction === txFilter);
  }, [profile, txFilter]);

  if (loading && !profile) {
    return (
      <Panel title="User Profile">
        <div className="profileHeaderBar">
          <Button className="buttonWithIcon" onClick={onBack}>
            <BackIcon />
            Back to players
          </Button>
        </div>
        <p>Loading profile…</p>
      </Panel>
    );
  }

  if (!profile) {
    return (
      <Panel title="User Profile">
        <div className="profileHeaderBar">
          <Button className="buttonWithIcon" onClick={onBack}>
            <BackIcon />
            Back to players
          </Button>
        </div>
        <p>Unable to load player profile.</p>
      </Panel>
    );
  }

  const { user, statusHistory, paymentInfo, referral, stats } = profile;
  const latestStatus = statusHistory[0];

  return (
    <div className="profileContainer">
      <Panel title={user.name || user.email || user.phone || "Player Profile"}>
        <div className="profileHeaderBar">
          <div className="profileIdentity">
            <Button
              className="buttonWithIcon"
              onClick={onBack}
              aria-label="Back to players"
            >
              <BackIcon />
            </Button>
            <Badge tone={user.disabled ? "off" : "active"}>
              {user.disabled ? "Blocked" : "Active"}
            </Badge>
            <small className="cellMetaInline">User ID: {user._id}</small>
          </div>
          <div className="actions">
            {canManage && (
              <Button
                className={user.disabled ? "btnAccept" : "btnReject"}
                onClick={() => onBlockToggle(user)}
              >
                {user.disabled ? "Unblock" : "Block"}
              </Button>
            )}
            {canAdjustWallet && (
              <>
                <Button onClick={() => onWalletAdjust(user, "add")}>
                  Add money
                </Button>
                <Button onClick={() => onWalletAdjust(user, "deduct")}>
                  Deduct money
                </Button>
              </>
            )}
          </div>
        </div>

        <div className={user.disabled ? "statusAuditBox blocked" : "statusAuditBox"}>
          <div>
            <strong>Account Status:</strong>{" "}
            {user.disabled ? "Blocked" : "Active"}
          </div>
          {latestStatus ? (
            <div className="statusAuditMeta">
              <span>
                Last action: <strong>{latestStatus.action.toUpperCase()}</strong>{" "}
                by <strong>{latestStatus.actorName}</strong> on{" "}
                {new Date(latestStatus.createdAt).toLocaleString("en-IN")}
              </span>
              <span>Reason: {latestStatus.reason}</span>
            </div>
          ) : (
            <div className="statusAuditMeta">
              <span>No block or unblock actions recorded yet.</span>
            </div>
          )}
        </div>
      </Panel>

      <div className="stats">
        <StatCard title="Wallet Balance" value={rupees(user.balancePaise)} />
        <StatCard title="Total Bids" value={rupees(stats.totalBidPaise)} />
        <StatCard title="Total Wins" value={rupees(stats.totalWinPaise)} />
        <StatCard title="Total Deposits" value={rupees(stats.depositsPaise)} />
      </div>

      <div className="profileInfoGrid">
        <Panel title="Registration Details">
          <div className="infoList">
            <div>
              <span>User ID</span>
              <strong>{user._id}</strong>
            </div>
            <div>
              <span>Name</span>
              <strong>{user.name ?? "—"}</strong>
            </div>
            <div>
              <span>Phone</span>
              <strong>{user.phone ?? "—"}</strong>
            </div>
            <div>
              <span>Email</span>
              <strong>{user.email ?? "—"}</strong>
            </div>
            <div>
              <span>Date of Birth</span>
              <strong>{user.dob ?? "—"}</strong>
            </div>
            <div>
              <span>Registered On</span>
              <strong>{new Date(user.createdAt).toLocaleString("en-IN")}</strong>
            </div>
          </div>
        </Panel>

        <Panel title="Payment Information (Masked)">
          <div className="infoList">
            <div>
              <span>Account Holder</span>
              <strong>{paymentInfo.savedDetails.accountHolder || "—"}</strong>
            </div>
            <div>
              <span>Bank Name</span>
              <strong>{paymentInfo.savedDetails.bankName || "—"}</strong>
            </div>
            <div>
              <span>Account Number</span>
              <strong>{paymentInfo.savedDetails.accountNumber || "—"}</strong>
            </div>
            <div>
              <span>IFSC Code</span>
              <strong>{paymentInfo.savedDetails.ifscCode || "—"}</strong>
            </div>
            <div>
              <span>UPI Name</span>
              <strong>{paymentInfo.savedDetails.upiName || "—"}</strong>
            </div>
            <div>
              <span>UPI ID</span>
              <strong>{paymentInfo.savedDetails.upiId || "—"}</strong>
            </div>
          </div>
        </Panel>

        <Panel title="Referral Information">
          <div className="infoList">
            <div>
              <span>Referral Code</span>
              <strong>{referral.referralCode ?? "—"}</strong>
            </div>
            <div>
              <span>Referred By</span>
              {referral.referredBy ? (
                <button
                  type="button"
                  className="linkButton"
                  onClick={() => onOpenUser(referral.referredBy!._id)}
                >
                  {referral.referredBy.name || referral.referredBy.phone || referral.referredBy._id}
                </button>
              ) : (
                <strong>—</strong>
              )}
            </div>
            <div>
              <span>Total Referrals</span>
              <strong>{referral.referredCount}</strong>
            </div>
          </div>
          {referral.referredUsers.length > 0 && (
            <div className="referredUsersList">
              <small className="cellMeta">Referred Players:</small>
              <ul>
                {referral.referredUsers.map((member) => (
                  <li key={member._id}>
                    <button
                      type="button"
                      className="linkButton"
                      onClick={() => onOpenUser(member._id)}
                    >
                      {member.name || member.phone || member._id}
                    </button>
                    <span>{member.phone ?? ""}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>
      </div>

      {statusHistory.length > 0 && (() => {
        const pagedAudit = paginateRows(statusHistory, auditPage);
        return (
          <Panel title="Block / Unblock Audit Log">
            <DataTable headers={["Action", "Reason", "Actor", "Time"]}>
              {pagedAudit.items.map((log) => (
                <tr key={log._id}>
                  <td>
                    <Badge tone={log.action === "block" ? "off" : "active"}>
                      {log.action.toUpperCase()}
                    </Badge>
                  </td>
                  <td>{log.reason}</td>
                  <td>{log.actorName}</td>
                  <td>{new Date(log.createdAt).toLocaleString("en-IN")}</td>
                </tr>
              ))}
            </DataTable>
            <Pager
              page={pagedAudit.safePage}
              totalPages={pagedAudit.totalPages}
              hasNext={pagedAudit.hasNext}
              onPage={setAuditPage}
            />
          </Panel>
        );
      })()}

      <Panel title="Account Activity & History">
        <div className="profileTabsRow" role="tablist">
          <Button
            className={activeTab === "withdrawals" ? "primary" : ""}
            onClick={() => setActiveTab("withdrawals")}
          >
            Withdrawal Requests ({profile.withdrawalRequests.length})
          </Button>
          <Button
            className={activeTab === "bids" ? "primary" : ""}
            onClick={() => setActiveTab("bids")}
          >
            Bid History ({profile.bids.length})
          </Button>
          <Button
            className={activeTab === "transactions" ? "primary" : ""}
            onClick={() => setActiveTab("transactions")}
          >
            Transactions ({profile.transactions.length})
          </Button>
        </div>

        {activeTab === "withdrawals" && (() => {
          const pagedWithdrawals = paginateRows(profile.withdrawalRequests, withdrawPage);
          return (
            <>
              <DataTable
                headers={[
                  "Amount",
                  "Method",
                  "Holder",
                  "Account / UPI (Masked)",
                  "Status",
                  "Requested At",
                ]}
                isEmpty={profile.withdrawalRequests.length === 0}
                emptyText="No withdrawal requests for this player."
              >
                {pagedWithdrawals.items.map((req) => (
                  <tr key={req._id}>
                    <td className="negative">{rupees(req.amountPaise)}</td>
                    <td>
                      <Badge>{req.method.toUpperCase()}</Badge>
                    </td>
                    <td>
                      {req.method === "bank"
                        ? req.paymentDetails.accountHolder || "—"
                        : req.paymentDetails.upiName || "—"}
                    </td>
                    <td>
                      {req.method === "bank"
                        ? `${req.paymentDetails.bankName || "Bank"} • ${req.paymentDetails.accountNumber || "—"}`
                        : req.paymentDetails.upiId || "—"}
                    </td>
                    <td>
                      <Badge
                        tone={
                          req.status === "pending"
                            ? "pending"
                            : req.status === "rejected"
                            ? "off"
                            : "active"
                        }
                      >
                        {req.status}
                      </Badge>
                      {req.adminNote ? (
                        <small className="cellMeta">{req.adminNote}</small>
                      ) : null}
                    </td>
                    <td>{new Date(req.createdAt).toLocaleString("en-IN")}</td>
                  </tr>
                ))}
              </DataTable>
              <Pager
                page={pagedWithdrawals.safePage}
                totalPages={pagedWithdrawals.totalPages}
                hasNext={pagedWithdrawals.hasNext}
                onPage={setWithdrawPage}
              />
            </>
          );
        })()}

        {activeTab === "bids" && (() => {
          const pagedBids = paginateRows(profile.bids, bidPage);
          return (
            <>
              <DataTable
                headers={["Date", "Market", "Game", "Slips", "Stake", "Winning", "Status", "Placed At"]}
                isEmpty={profile.bids.length === 0}
                emptyText="No bids placed by this player."
              >
                {pagedBids.items.map((bid) => (
                  <tr key={bid._id}>
                    <td>{bid.date}</td>
                    <td>{bid.marketName}</td>
                    <td>{bid.game}</td>
                    <td>{bid.slipsCount}</td>
                    <td>{rupees(bid.totalStakePaise)}</td>
                    <td className={bid.winningPaise > 0 ? "positive" : ""}>
                      {rupees(bid.winningPaise)}
                    </td>
                    <td>
                      <Badge
                        tone={
                          bid.status === "won"
                            ? "active"
                            : bid.status === "pending"
                            ? "pending"
                            : "off"
                        }
                      >
                        {bid.status}
                      </Badge>
                    </td>
                    <td>{new Date(bid.createdAt).toLocaleString("en-IN")}</td>
                  </tr>
                ))}
              </DataTable>
              <Pager
                page={pagedBids.safePage}
                totalPages={pagedBids.totalPages}
                hasNext={pagedBids.hasNext}
                onPage={setBidPage}
              />
            </>
          );
        })()}

        {activeTab === "transactions" && (() => {
          const pagedTransactions = paginateRows(filteredTransactions, txPage);
          return (
            <>
              <div className="subTabsRow">
                {(["all", "credit", "debit"] as const).map((filterKey) => (
                  <Button
                    key={filterKey}
                    className={txFilter === filterKey ? "primary" : ""}
                    onClick={() => {
                      setTxPage(1);
                      setTxFilter(filterKey);
                    }}
                  >
                    {filterKey === "all"
                      ? `All (${profile.transactions.length})`
                      : filterKey === "credit"
                      ? `Credit (${profile.transactions.filter((t) => t.direction === "credit").length})`
                      : `Debit (${profile.transactions.filter((t) => t.direction === "debit").length})`}
                  </Button>
                ))}
              </div>
              <DataTable
                headers={["Type", "Amount", "Balance After", "Reference", "Particulars", "Date"]}
                isEmpty={filteredTransactions.length === 0}
                emptyText="No transactions match this filter."
              >
                {pagedTransactions.items.map((tx) => (
                  <tr key={tx._id}>
                    <td>
                      <Badge tone={tx.direction === "credit" ? "active" : "off"}>
                        {tx.kind}
                      </Badge>
                    </td>
                    <td className={tx.amountPaise < 0 ? "negative" : "positive"}>
                      {tx.amountPaise >= 0 ? "+" : ""}
                      {rupees(tx.amountPaise)}
                    </td>
                    <td>{rupees(tx.balanceAfterPaise)}</td>
                    <td>{tx.referenceId}</td>
                    <td>{tx.particulars || "—"}</td>
                    <td>{new Date(tx.createdAt).toLocaleString("en-IN")}</td>
                  </tr>
                ))}
              </DataTable>
              <Pager
                page={pagedTransactions.safePage}
                totalPages={pagedTransactions.totalPages}
                hasNext={pagedTransactions.hasNext}
                onPage={setTxPage}
              />
            </>
          );
        })()}
      </Panel>

      {paymentInfo.paymentOrders.length > 0 && (() => {
        const pagedOrders = paginateRows(paymentInfo.paymentOrders, ordersPage);
        return (
          <Panel title="Online Payment Orders">
            <DataTable headers={["Order ID", "Amount", "Status", "Created At"]}>
              {pagedOrders.items.map((order) => (
                <tr key={order._id}>
                  <td>{order.providerOrderId}</td>
                  <td>{rupees(order.amountPaise)}</td>
                  <td>
                    <Badge
                      tone={
                        order.status === "paid"
                          ? "active"
                          : order.status === "processing"
                          ? "pending"
                          : "off"
                      }
                    >
                      {order.status}
                    </Badge>
                  </td>
                  <td>{new Date(order.createdAt).toLocaleString("en-IN")}</td>
                </tr>
              ))}
            </DataTable>
            <Pager
              page={pagedOrders.safePage}
              totalPages={pagedOrders.totalPages}
              hasNext={pagedOrders.hasNext}
              onPage={setOrdersPage}
            />
          </Panel>
        );
      })()}
    </div>
  );
}
