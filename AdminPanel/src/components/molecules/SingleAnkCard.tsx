import type { ReactNode } from "react";

function formatWholeOrDecimalRupees(paise: number): string {
  const value = paise / 100;
  return `₹${value.toLocaleString("en-IN", {
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function SingleAnkCard({
  ank,
  totalBids,
  amountPaise,
}: {
  ank: number;
  totalBids: number;
  amountPaise: number;
}): ReactNode {
  return (
    <article className="ankCard">
      <span className="ankCardBids">Total Bids {totalBids}</span>
      <strong className="ankCardAmount">
        {formatWholeOrDecimalRupees(amountPaise)}
      </strong>
      <span className="ankCardMeta">Total Bid Amount</span>
      <span className="ankCardLabel">Ank {ank}</span>
    </article>
  );
}
