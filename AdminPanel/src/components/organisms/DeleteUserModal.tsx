import { useState, type ReactNode } from "react";
import { api, rupees, type User } from "../../api";
import { Button } from "../atoms";
import { ModalDialog } from "../molecules";

export function DeleteUserModal({
  user,
  onClose,
  onChanged,
  onError,
}: {
  user: User;
  onClose: () => void;
  onChanged: (message: string) => void;
  onError: (cause: unknown) => void;
}): ReactNode {
  const [deleting, setDeleting] = useState(false);

  async function confirmDelete(): Promise<void> {
    setDeleting(true);
    try {
      await api<void>(`/admin/users/${user._id}`, { method: "DELETE" });
      onClose();
      onChanged(
        `Player ${user.name || user.phone || user._id} deleted permanently.`
      );
    } catch (cause) {
      onError(cause);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <ModalDialog
      title="Delete Player Account"
      onClose={onClose}
      closeDisabled={deleting}
    >
      <p>
        Are you sure you want to permanently delete{" "}
        <strong>{user.name ?? user.email ?? "this player"}</strong> (
        {user.phone ?? "—"})?
      </p>
      <p className="auditNotice">
        Current wallet balance: <strong>{rupees(user.balancePaise)}</strong>.
        Deleting this account will permanently remove the user and all associated
        bets, transactions, and withdrawal records. This action cannot be undone.
      </p>
      <div className="actions">
        <Button
          className="btnReject"
          disabled={deleting}
          onClick={() => void confirmDelete()}
        >
          {deleting ? "Deleting…" : "Confirm Delete"}
        </Button>
        <Button onClick={onClose} disabled={deleting}>
          Cancel
        </Button>
      </div>
    </ModalDialog>
  );
}
