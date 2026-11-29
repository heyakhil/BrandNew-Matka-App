import { useState, type FormEvent, type ReactNode } from "react";
import { api, rupees, type User } from "../../api";
import { Button, Input, Select } from "../atoms";
import { ModalDialog } from "../molecules";
import { Spacer } from "../atoms/Spacer";

export interface WalletActionState {
  user: User;
  mode: "add" | "deduct";
}

export function WalletAdjustmentModal({
  action,
  onChangeMode,
  onClose,
  onChanged,
  onError,
}: {
  action: WalletActionState;
  onChangeMode: (mode: "add" | "deduct") => void;
  onClose: () => void;
  onChanged: (message: string) => void;
  onError: (cause: unknown) => void;
}): ReactNode {
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const rupeesAmount = Number(amount);
    if (!Number.isSafeInteger(rupeesAmount) || rupeesAmount <= 0) {
      onError(new Error("Enter a positive whole rupee amount."));
      return;
    }
    const referenceId = reference.trim();
    if (!referenceId) {
      onError(new Error("Enter a payment or adjustment reference."));
      return;
    }
    const signedPaise =
      action.mode === "add" ? rupeesAmount * 100 : -rupeesAmount * 100;
    setSaving(true);
    try {
      await api(`/admin/users/${action.user._id}/wallet`, {
        method: "POST",
        body: JSON.stringify({ amountPaise: signedPaise, referenceId }),
      });
      const verb = action.mode === "add" ? "added to" : "deducted from";
      onClose();
      onChanged(`₹${rupeesAmount} ${verb} wallet and recorded.`);
    } catch (cause) {
      onError(cause);
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalDialog
      title={
        action.mode === "add"
          ? "Add money to wallet"
          : "Deduct money from wallet"
      }
      onClose={onClose}
      closeDisabled={saving}
    >
      <p>
        <strong>{action.user.name ?? action.user.email ?? "Player"}</strong> (
        {action.user.phone ?? "—"}) • Current balance:{" "}
        {rupees(action.user.balancePaise)}
      </p>
      <form className="stack" onSubmit={(event) => void submit(event)}>
        <Select
          label="Action"
          value={action.mode}
          onChange={(event) =>
            onChangeMode(event.target.value as "add" | "deduct")
          }
        >
          <option value="add">Add Money (+)</option>
          <option value="deduct">Deduct Money (-)</option>
        </Select>
        <Spacer size={10} />
        <Input
          label="Amount (₹)"
          type="number"
          min={1}
          step={1}
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          placeholder="Enter whole rupee amount"
          required
        />
        <Spacer size={10} />
        <Input
          label="Reference / Reason"
          value={reference}
          onChange={(event) => setReference(event.target.value)}
          placeholder="e.g. Manual deposit / Correction"
          required
        />
        <Spacer size={12} />
        <div className="actions">
          <Button type="submit" disabled={saving}>
            {saving
              ? "Saving..."
              : action.mode === "add"
              ? "Add Money"
              : "Deduct Money"}
          </Button>
          <Button onClick={onClose} disabled={saving}>
            Cancel
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}
