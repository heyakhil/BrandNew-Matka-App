import type { ReactNode } from "react";

export function StatusMessage({
  tone,
  message,
}: {
  tone: "error" | "success";
  message: string;
}): ReactNode {
  if (!message) return null;
  return (
    <p
      className={tone === "error" ? "message error" : "message success"}
      role={tone === "error" ? "alert" : "status"}
    >
      {message}
    </p>
  );
}
