import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { subtractMinutes24, type Market } from "../../api";
import { Button } from "../atoms";
import { Panel } from "../molecules";
import { MarketFormFields, type MarketFormValues } from "./MarketFormFields";

const defaultOpenBid = (market: Market): string =>
  market.openBidLastTime ??
  subtractMinutes24(market.openTime, market.cutoffMinutes ?? 10);

const defaultCloseBid = (market: Market): string =>
  market.closeBidLastTime ??
  subtractMinutes24(market.closeTime, market.cutoffMinutes ?? 10);

export function MarketEditor({
  market,
  onCancel,
  onSave,
}: {
  market: Market;
  onCancel: () => void;
  onSave: (marketId: string, changes: MarketFormValues) => Promise<void>;
}): ReactNode {
  const [name, setName] = useState(market.name);
  const [slug, setSlug] = useState(market.slug);
  const [openTime, setOpenTime] = useState(market.openTime);
  const [closeTime, setCloseTime] = useState(market.closeTime);
  const [openBidLastTime, setOpenBidLastTime] = useState(() => defaultOpenBid(market));
  const [closeBidLastTime, setCloseBidLastTime] = useState(() => defaultCloseBid(market));
  const [saturdayOpen, setSaturdayOpen] = useState(market.saturdayOpen !== false);
  const [sundayOpen, setSundayOpen] = useState(market.sundayOpen !== false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setName(market.name);
    setSlug(market.slug);
    setOpenTime(market.openTime);
    setCloseTime(market.closeTime);
    setOpenBidLastTime(defaultOpenBid(market));
    setCloseBidLastTime(defaultCloseBid(market));
    setSaturdayOpen(market.saturdayOpen !== false);
    setSundayOpen(market.sundayOpen !== false);
  }, [market]);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setSaving(true);
    try {
      await onSave(market._id, {
        name,
        slug,
        openTime,
        closeTime,
        openBidLastTime,
        closeBidLastTime,
        saturdayOpen,
        sundayOpen,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Panel title={`Edit ${market.name}`}>
      <form className="formGrid" onSubmit={(event) => void submit(event)}>
        <MarketFormFields
          values={{
            name,
            slug,
            openTime,
            closeTime,
            openBidLastTime,
            closeBidLastTime,
            saturdayOpen,
            sundayOpen,
          }}
          onNameChange={setName}
          onSlugChange={setSlug}
          onOpenTimeChange={setOpenTime}
          onOpenBidLastTimeChange={setOpenBidLastTime}
          onCloseTimeChange={setCloseTime}
          onCloseBidLastTimeChange={setCloseBidLastTime}
          onSaturdayOpenChange={setSaturdayOpen}
          onSundayOpenChange={setSundayOpen}
        />
        <div className="actions">
          <Button type="submit" className="primary" disabled={saving}>
            {saving ? "Saving…" : "Save market"}
          </Button>
          <Button onClick={onCancel}>Cancel</Button>
        </div>
      </form>
    </Panel>
  );
}
