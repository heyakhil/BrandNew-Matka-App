import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { api } from "../api";
import { Button, Input, Textarea } from "../components/atoms";
import { Panel } from "../components/molecules";
import type { ActionProps } from "../navigation";

export function NotificationsPage({ onChanged, onError }: ActionProps): ReactNode {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [firebaseConfigured, setFirebaseConfigured] = useState<boolean | null>(null);

  const load = useCallback(async (): Promise<void> => {
    try {
      const status = await api<{ firebaseConfigured: boolean }>(
        "/admin/notifications/status"
      ).catch(() => ({ firebaseConfigured: false }));
      setFirebaseConfigured(status.firebaseConfigured);
    } catch (cause) {
      onError(cause);
    }
  }, [onError]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    try {
      const res = await api<{ firebaseLive?: boolean }>("/admin/notifications", {
        method: "POST",
        body: JSON.stringify({ title, description, topic: "all" }),
      });
      setTitle("");
      setDescription("");
      if (res?.firebaseLive) {
        onChanged("Push notification broadcasted to all subscribed users.");
      } else {
        onChanged(
          "Push notification dispatched (FCM in mock mode — not saved to database)."
        );
      }
    } catch (cause) {
      onError(cause);
    }
  };

  return (
    <Panel title="Publish Push Notification">
      {firebaseConfigured === false && (
        <div
          style={{
            padding: "12px 16px",
            marginBottom: 16,
            borderRadius: 8,
            background: "#fef3c7",
            border: "1px solid #f59e0b",
            color: "#92400e",
            fontSize: 13,
            lineHeight: 1.5,
          }}
        >
          <strong>⚠️ Firebase Service Account Not Configured:</strong>
          <div>
            Push notifications are currently in <strong>Mock Mode</strong>.
            Sending a real push notification to mobile devices requires adding{" "}
            <code>FIREBASE_SERVICE_ACCOUNT_KEY</code> to <code>Server/.env</code>{" "}
            and placing your real <code>google-services.json</code> in{" "}
            <code>Mobile/android/app/</code>.
          </div>
        </div>
      )}
      {firebaseConfigured === true && (
        <div
          style={{
            padding: "8px 12px",
            marginBottom: 16,
            borderRadius: 6,
            background: "#dcfce7",
            border: "1px solid #22c55e",
            color: "#166534",
            fontSize: 13,
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <span>🟢</span>
          <strong>Firebase Cloud Messaging (FCM) is Connected & Live</strong>
        </div>
      )}
      <form className="notificationForm" onSubmit={(event) => void submit(event)}>
        <Input
          label="Title"
          required
          maxLength={160}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
        <Textarea
          label="Description"
          required
          maxLength={2000}
          rows={6}
          placeholder="Write a clear message for app users…"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
        <div className="notificationFormFooter">
          <small>{description.length} / 2000 characters</small>
          <Button className="primary" type="submit">
            Send push notification
          </Button>
        </div>
      </form>
    </Panel>
  );
}
