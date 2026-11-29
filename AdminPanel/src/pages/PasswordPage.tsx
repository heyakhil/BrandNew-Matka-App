import { useState, type FormEvent, type ReactNode } from "react";
import { api } from "../api";
import { Button, Input } from "../components/atoms";
import { Panel } from "../components/molecules";
import type { ActionProps } from "../navigation";

export function PasswordPage({
  onChanged,
  onError,
  onSignedOut,
}: ActionProps & { onSignedOut: () => void }): ReactNode {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (newPassword !== confirm) {
      onError(new Error("New passwords do not match."));
      return;
    }
    try {
      await api("/admin/password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      onChanged("Password changed. Please sign in again.");
      onSignedOut();
    } catch (cause) {
      onError(cause);
    }
  };

  return (
    <Panel title="Change admin password">
      <form className="formGrid" onSubmit={(event) => void submit(event)}>
        <Input
          label="Current password"
          type="password"
          required
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
        />
        <Input
          label="New password"
          type="password"
          minLength={12}
          required
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
        />
        <Input
          label="Confirm new password"
          type="password"
          minLength={12}
          required
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
        />
        <Button className="primary" type="submit">
          Change password
        </Button>
      </form>
    </Panel>
  );
}
