import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, rupees, type WithdrawalRequestItem } from "../api";
import { Badge, Button } from "../components/atoms";
import { DataTable, Pager, Panel, SummaryStrip, paginateRows } from "../components/molecules";
import type { ActionProps } from "../navigation";

export function WithdrawalRequestsPage({
  canApprove = true,
  onChanged,
  onError,
}: ActionProps & { canApprove?: boolean }): ReactNode {
  const [requests, setRequests] = useState<WithdrawalRequestItem[]>([]);
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    try {
      setRequests(await api<WithdrawalRequestItem[]>("/admin/withdrawals"));
    } catch (cause) {
      onError(cause);
    }
  }, [onError]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAction = async (
    item: WithdrawalRequestItem,
    action: "accept" | "reject"
  ): Promise<void> => {
    const promptLabel =
      action === "accept"
        ? `Approve withdrawal of ${rupees(item.amountPaise)} for ${item.userName}?`
        : `Reject withdrawal of ${rupees(item.amountPaise)} for ${item.userName}? Any held amount will be refunded to their wallet.`;
    if (!window.confirm(promptLabel)) return;
    const note =
      action === "reject"
        ? window.prompt("Optional rejection reason (shown in notification):", "") ?? ""
        : "";
    setBusyId(item._id);
    try {
      await api(`/admin/withdrawals/${item._id}/${action}`, {
        method: "POST",
        body: JSON.stringify(note.trim() ? { note: note.trim() } : {}),
      });
      onChanged(
        action === "accept"
          ? `Withdrawal of ${rupees(item.amountPaise)} approved and debited.`
          : `Withdrawal of ${rupees(item.amountPaise)} rejected.`
      );
      await load();
    } catch (cause) {
      onError(cause);
    } finally {
      setBusyId(null);
    }
  };

  const pendingCount = useMemo(
    () => requests.filter((row) => row.status === "pending").length,
    [requests]
  );
  const pagedRequests = paginateRows(requests, page);

  return (
    <Panel title="Withdrawal requests">
      <SummaryStrip label="Pending requests" value={pendingCount} />
      <DataTable
        headers={[
          "Player",
          "Amount",
          "Method",
          "Account Holder",
          "Bank / IFSC",
          "Account No. / UPI ID",
          "Status",
          "Requested At",
          "Actions",
        ]}
        isEmpty={requests.length === 0}
        emptyText="No withdrawal requests found."
      >
        {pagedRequests.items.map((row) => (
          <tr key={row._id}>
            <td>
              <strong>{row.userName}</strong>
              <small className="cellMeta">
                {row.userPhone || row.userEmail || "—"} • Bal:{" "}
                {rupees(row.userBalancePaise)}
              </small>
            </td>
            <td className="negative">{rupees(row.amountPaise)}</td>
            <td>
              <Badge>{row.method.toUpperCase()}</Badge>
            </td>
            <td>
              {row.method === "bank"
                ? row.paymentDetails.accountHolder || "—"
                : row.paymentDetails.upiName || "—"}
            </td>
            <td>
              {row.method === "bank" ? (
                <>
                  {row.paymentDetails.bankName || "Bank"}
                  <small className="cellMeta">
                    IFSC: {row.paymentDetails.ifscCode || "—"}
                  </small>
                </>
              ) : (
                "—"
              )}
            </td>
            <td>
              {row.method === "bank"
                ? row.paymentDetails.accountNumber || "—"
                : row.paymentDetails.upiId || "—"}
            </td>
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
                {row.status}
              </Badge>
              {row.adminNote ? (
                <small className="cellMeta">{row.adminNote}</small>
              ) : null}
            </td>
            <td>{new Date(row.createdAt).toLocaleString("en-IN")}</td>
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
                <small className="cellMeta">
                  {row.status === "pending"
                    ? "View only"
                    : row.reviewedAt
                    ? new Date(row.reviewedAt).toLocaleString("en-IN")
                    : "Processed"}
                </small>
              )}
            </td>
          </tr>
        ))}
      </DataTable>
      <Pager
        page={pagedRequests.safePage}
        totalPages={pagedRequests.totalPages}
        hasNext={pagedRequests.hasNext}
        onPage={setPage}
      />
    </Panel>
  );
}
