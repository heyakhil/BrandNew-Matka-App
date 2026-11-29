import type { ReactNode } from "react";
import { formatTime12h, subtractMinutes24, type Market } from "../../api";
import { Badge, Button } from "../atoms";

export function MarketRow({
  market,
  onToggle,
  onEdit,
}: {
  market: Market;
  onToggle: (market: Market) => void;
  onEdit: (market: Market) => void;
}): ReactNode {
  const openBid =
    market.openBidLastTime ??
    subtractMinutes24(market.openTime, market.cutoffMinutes ?? 10);
  const closeBid =
    market.closeBidLastTime ??
    subtractMinutes24(market.closeTime, market.cutoffMinutes ?? 10);

  return (
    <tr>
      <td>
        <strong>{market.name}</strong>
      </td>
      <td>{formatTime12h(market.openTime)}</td>
      <td>{formatTime12h(openBid)}</td>
      <td>{formatTime12h(market.closeTime)}</td>
      <td>{formatTime12h(closeBid)}</td>
      <td>
        <Badge tone={market.saturdayOpen === false ? "off" : "active"}>
          {market.saturdayOpen === false ? "Off" : "On"}
        </Badge>
      </td>
      <td>
        <Badge tone={market.sundayOpen === false ? "off" : "active"}>
          {market.sundayOpen === false ? "Off" : "On"}
        </Badge>
      </td>
      <td>
        <Badge tone={market.active ? "active" : "off"}>
          {market.active ? "On" : "Off"}
        </Badge>
      </td>
      <td className="actions">
        <Button onClick={() => onEdit(market)}>Edit</Button>
        <Button onClick={() => void onToggle(market)}>
          {market.active ? "Turn off" : "Turn on"}
        </Button>
      </td>
    </tr>
  );
}
