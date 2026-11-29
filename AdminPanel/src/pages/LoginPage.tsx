import { useState, type FormEvent, type ReactNode } from "react";
import { api } from "../api";
import { BrandLogo, Button, Input, StatusMessage } from "../components/atoms";

export function LoginPage({
  onSuccess,
}: {
  onSuccess: (email: string) => void;
}): ReactNode {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const session = await api<{ email: string }>("/admin/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      onSuccess(session.email);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Login failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="loginPage">
      <form className="loginCard" onSubmit={(event) => void submit(event)}>
        <BrandLogo className="brand loginBrand" />
        <h1>Welcome back</h1>
        <p>Sign in to manage markets and results.</p>
        <StatusMessage tone="error" message={error} />
        <Input
          label="Email address"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <Input
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <Button type="submit" className="primary" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </div>
  );
}
