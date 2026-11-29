import type { ReactNode } from "react";
import { formatTime12h, subtractMinutes24, timeMinutes, type Market } from "../../api";
import { Badge, Button } from "../atoms";

export function MarketRow({
  market,
  onToggle,
  onEdit,
  onDelete,
  deleteDisabled,
}: {
  market: Market;
  onToggle: (market: Market) => void;
  onEdit: (market: Market) => void;
  onDelete: (market: Market) => Promise<void>;
  deleteDisabled: boolean;
}): ReactNode {
  const openBid =
    market.openBidLastTime ??
    subtractMinutes24(market.openTime, market.cutoffMinutes ?? 10);
  const closeBid =
    market.closeBidLastTime ??
    subtractMinutes24(market.closeTime, market.cutoffMinutes ?? 10);
  const closesNextDay = timeMinutes(market.closeTime) <= timeMinutes(market.openTime);
  const closeBidNextDay = closesNextDay && timeMinutes(closeBid) <= timeMinutes(market.closeTime);

  return (
    <tr>
      <td>
        <strong>{market.name}</strong>
      </td>
      <td>{formatTime12h(market.openTime)}</td>
      <td>{formatTime12h(openBid)}</td>
      <td>{formatTime12h(market.closeTime)}{closesNextDay ? " (+1 day)" : ""}</td>
      <td>{formatTime12h(closeBid)}{closeBidNextDay ? " (+1 day)" : ""}</td>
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
        <Button disabled={deleteDisabled} onClick={() => void onDelete(market)}>
          Delete
        </Button>
      </td>
    </tr>
  );
}
