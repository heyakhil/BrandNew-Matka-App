import type { ReactNode } from "react";
import { TransactionHistoryView } from "../components/organisms";
import type { ActionProps } from "../navigation";

export function DepositsPage(props: ActionProps): ReactNode {
  return <TransactionHistoryView type="deposit" {...props} />;
}
