import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { api, subtractMinutes24, timeMinutes, type Market } from "../api";
import { Button } from "../components/atoms";
import { DataTable, Pager, Panel, paginateRows } from "../components/molecules";
import {
  MarketEditor,
  MarketFormFields,
  MarketRow,
  type MarketFormValues,
} from "../components/organisms";
import type { ActionProps } from "../navigation";

export function MarketsPage({
  markets,
  onChanged,
  onError,
}: ActionProps & { markets: Market[] }): ReactNode {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [openTime, setOpenTime] = useState("10:00");
  const [closeTime, setCloseTime] = useState("12:00");
  const [openBidLastTime, setOpenBidLastTime] = useState("09:50");
  const [closeBidLastTime, setCloseBidLastTime] = useState("11:50");
  const [saturdayOpen, setSaturdayOpen] = useState(true);
  const [sundayOpen, setSundayOpen] = useState(true);
  const [openBidCustom, setOpenBidCustom] = useState(false);
  const [closeBidCustom, setCloseBidCustom] = useState(false);
  const [editingMarket, setEditingMarket] = useState<Market | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [page, setPage] = useState(1);
  const editSectionRef = useRef<HTMLDivElement | null>(null);

  const editMarket = (selected: Market): void => {
    setEditingMarket(selected);
    window.requestAnimationFrame(() => {
      editSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  };

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    try {
      await api("/admin/markets", {
        method: "POST",
        body: JSON.stringify({
          name,
          slug,
          openTime,
          closeTime,
          openBidLastTime,
          closeBidLastTime,
          saturdayOpen,
          sundayOpen,
        }),
      });
      setName("");
      setSlug("");
      setSaturdayOpen(true);
      setSundayOpen(true);
      setOpenBidCustom(false);
      setCloseBidCustom(false);
      onChanged("Market created.");
    } catch (cause) {
      onError(cause);
    }
  }

  async function toggle(market: Market): Promise<void> {
    try {
      await api(`/admin/markets/${market._id}`, {
        method: "PATCH",
        body: JSON.stringify({ active: !market.active }),
      });
      onChanged("Market updated.");
    } catch (cause) {
      onError(cause);
    }
  }

  async function deleteMarket(market: Market): Promise<void> {
    if (
      isDeleting ||
      !window.confirm(
        `Delete "${market.name}"? Pending bets will be refunded; settled results will be preserved.`
      )
    ) {
      return;
    }
    setIsDeleting(true);
    try {
      await api<void>(`/admin/markets/${market._id}`, { method: "DELETE" });
      setEditingMarket((current) => current?._id === market._id ? null : current);
      onChanged("Market deleted.");
    } catch (cause) {
      onError(cause);
    } finally {
      setIsDeleting(false);
    }
  }

  async function updateMarket(
    marketId: string,
    changes: MarketFormValues
  ): Promise<void> {
    try {
      await api(`/admin/markets/${marketId}`, {
        method: "PATCH",
        body: JSON.stringify(changes),
      });
      setEditingMarket(null);
      onChanged("Market updated.");
    } catch (cause) {
      onError(cause);
    }
  }

  const sortedMarkets = [...markets].sort(
    (a, b) => timeMinutes(a.openTime) - timeMinutes(b.openTime)
  );
  const pagedMarkets = paginateRows(sortedMarkets, page);

  return (
    <>
      <Panel title="Add market">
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
            onNameChange={(nextName) => {
              setName(nextName);
              setSlug(
                nextName
                  .toLowerCase()
                  .trim()
                  .replace(/[^a-z0-9]+/g, "-")
              );
            }}
            onSlugChange={setSlug}
            onOpenTimeChange={(next) => {
              setOpenTime(next);
              if (!openBidCustom) setOpenBidLastTime(subtractMinutes24(next, 10));
            }}
            onOpenBidLastTimeChange={(next) => {
              setOpenBidCustom(true);
              setOpenBidLastTime(next);
            }}
            onCloseTimeChange={(next) => {
              setCloseTime(next);
              if (!closeBidCustom) setCloseBidLastTime(subtractMinutes24(next, 10));
            }}
            onCloseBidLastTimeChange={(next) => {
              setCloseBidCustom(true);
              setCloseBidLastTime(next);
            }}
            onSaturdayOpenChange={setSaturdayOpen}
            onSundayOpenChange={setSundayOpen}
          />
          <Button type="submit" className="primary">
            Create market
          </Button>
        </form>
      </Panel>
      {editingMarket && (
        <div ref={editSectionRef} className="editSection">
          <MarketEditor
            market={editingMarket}
            onCancel={() => setEditingMarket(null)}
            onSave={updateMarket}
          />
        </div>
      )}
      <Panel title="Configured markets">
        <DataTable
          headers={[
            "Market",
            "Open",
            "Open Bid Last",
            "Close",
            "Close Bid Last",
            "Saturday",
            "Sunday",
            "Status",
            "Actions",
          ]}
        >
          {pagedMarkets.items.map((market) => (
            <MarketRow
              key={market._id}
              market={market}
              onToggle={toggle}
              onEdit={editMarket}
              onDelete={deleteMarket}
              deleteDisabled={isDeleting}
            />
          ))}
        </DataTable>
        <Pager
          page={pagedMarkets.safePage}
          totalPages={pagedMarkets.totalPages}
          hasNext={pagedMarkets.hasNext}
          onPage={setPage}
        />
      </Panel>
    </>
  );
}
