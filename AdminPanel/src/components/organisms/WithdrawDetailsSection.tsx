import type { ReactNode } from "react";
import type { WithdrawDetailsRow } from "../../api";
import { Badge } from "../atoms";
import { DataTable, Pager, Panel } from "../molecules";

export function WithdrawDetailsSection({
  rows,
  total,
  page,
  pageSize,
  onPage,
  onSelectUser,
}: {
  rows: WithdrawDetailsRow[];
  total: number;
  page: number;
  pageSize: number;
  onPage: (page: number) => void;
  onSelectUser: (userId: string) => void;
}): ReactNode {
  return (
    <Panel title={`Withdraw Details (${total})`}>
      <DataTable
        headers={[
          "Player",
          "Account Holder",
          "Bank / IFSC",
          "Account No.",
          "UPI Name",
          "UPI ID",
          "Status",
        ]}
        isEmpty={rows.length === 0}
        emptyText="No saved bank or UPI details match the current filter."
      >
        {rows.map((row) => (
          <tr key={row._id}>
            <td>
              <button
                type="button"
                className="linkButton"
                onClick={() => onSelectUser(row._id)}
              >
                {row.name || row.email || row.phone || row._id}
              </button>
              <small className="cellMeta">
                {row.phone ?? "—"} • ID: {row._id}
              </small>
            </td>
            <td>{row.bankDetails.accountHolder || "—"}</td>
            <td>
              {row.bankDetails.bankName || "—"}
              {row.bankDetails.ifscCode ? (
                <small className="cellMeta">IFSC: {row.bankDetails.ifscCode}</small>
              ) : null}
            </td>
            <td>{row.bankDetails.accountNumber || "—"}</td>
            <td>{row.bankDetails.upiName || "—"}</td>
            <td>{row.bankDetails.upiId || "—"}</td>
            <td>
              <Badge tone={row.disabled ? "off" : "active"}>
                {row.disabled ? "Blocked" : "Active"}
              </Badge>
            </td>
          </tr>
        ))}
      </DataTable>
      <Pager
        page={page}
        hasNext={page * pageSize < total}
        onPage={onPage}
      />
    </Panel>
  );
}
