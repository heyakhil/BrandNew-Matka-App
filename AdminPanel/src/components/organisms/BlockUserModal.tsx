import { useState, type FormEvent, type ReactNode } from "react";
import { api, type User } from "../../api";
import { Button, Textarea } from "../atoms";
import { ModalDialog } from "../molecules";
import { Spacer } from "../atoms/Spacer";

export function BlockUserModal({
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
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  const nextDisabled = !user.disabled;
  const actionLabel = nextDisabled ? "Block" : "Unblock";

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < 3) {
      onError(new Error("Enter a reason (at least 3 characters)."));
      return;
    }
    setSaving(true);
    try {
      await api(`/admin/users/${user._id}`, {
        method: "PATCH",
        body: JSON.stringify({ disabled: nextDisabled, reason: trimmed }),
      });
      onClose();
      onChanged(
        nextDisabled
          ? `Account blocked and active sessions revoked.`
          : `Account unblocked.`
      );
    } catch (cause) {
      onError(cause);
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalDialog
      title={`${actionLabel} Player Account`}
      onClose={onClose}
      closeDisabled={saving}
    >
      <p>
        <strong>{user.name ?? user.email ?? "Player"}</strong> ({user.phone ?? "—"})
      </p>
      {nextDisabled ? (
        <p className="auditNotice">
          Blocking invalidates existing active sessions immediately (tokens stay
          revoked even if unblocked later). Pending withdrawal requests remain
          open for manual review.
        </p>
      ) : (
        <p className="auditNotice">
          Unblocking allows the player to sign in again with a fresh session.
        </p>
      )}
      <form className="stack" onSubmit={(event) => void submit(event)}>
        <Textarea
          label={`${actionLabel} reason (required)`}
          rows={3}
          minLength={3}
          maxLength={500}
          required
          placeholder={`Enter reason to ${actionLabel.toLowerCase()} this account…`}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
        <Spacer size={12} />
        <div className="actions">
          <Button
            type="submit"
            className={nextDisabled ? "btnReject" : "btnAccept"}
            disabled={saving}
          >
            {saving ? "Saving…" : `${actionLabel} Account`}
          </Button>
          <Button onClick={onClose} disabled={saving}>
            Cancel
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}
