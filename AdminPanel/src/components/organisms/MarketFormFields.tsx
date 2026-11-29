import type { ReactNode } from "react";
import { timeMinutes, type Market } from "../../api";
import { AmPmTimeInput, Input, Select } from "../atoms";

export type MarketFormValues = Pick<
  Market,
  | "name"
  | "slug"
  | "openTime"
  | "closeTime"
  | "openBidLastTime"
  | "closeBidLastTime"
  | "saturdayOpen"
  | "sundayOpen"
>;

export function MarketFormFields({
  values,
  onNameChange,
  onSlugChange,
  onOpenTimeChange,
  onOpenBidLastTimeChange,
  onCloseTimeChange,
  onCloseBidLastTimeChange,
  onSaturdayOpenChange,
  onSundayOpenChange,
}: {
  values: MarketFormValues;
  onNameChange: (value: string) => void;
  onSlugChange: (value: string) => void;
  onOpenTimeChange: (value: string) => void;
  onOpenBidLastTimeChange: (value: string) => void;
  onCloseTimeChange: (value: string) => void;
  onCloseBidLastTimeChange: (value: string) => void;
  onSaturdayOpenChange: (value: boolean) => void;
  onSundayOpenChange: (value: boolean) => void;
}): ReactNode {
  const closesNextDay = timeMinutes(values.closeTime) <= timeMinutes(values.openTime);
  const closeBidNextDay = closesNextDay &&
    timeMinutes(values.closeBidLastTime ?? values.closeTime) <= timeMinutes(values.closeTime);

  return (
    <>
      <Input
        label="Market name"
        required
        value={values.name}
        onChange={(event) => onNameChange(event.target.value)}
      />
      <Input
        label="Slug"
        required
        value={values.slug}
        onChange={(event) => onSlugChange(event.target.value)}
      />
      <AmPmTimeInput
        label="Open time"
        value={values.openTime}
        onChange={onOpenTimeChange}
      />
      <AmPmTimeInput
        label="Open bid last time"
        value={values.openBidLastTime ?? values.openTime}
        onChange={onOpenBidLastTimeChange}
      />
      <AmPmTimeInput
        label={closesNextDay ? "Close time (next day)" : "Close time"}
        value={values.closeTime}
        onChange={onCloseTimeChange}
      />
      <AmPmTimeInput
        label={closeBidNextDay ? "Close bid last time (next day)" : "Close bid last time"}
        value={values.closeBidLastTime ?? values.closeTime}
        onChange={onCloseBidLastTimeChange}
      />
      <Select
        label="Saturday"
        value={values.saturdayOpen === false ? "off" : "on"}
        onChange={(event) => onSaturdayOpenChange(event.target.value === "on")}
      >
        <option value="on">On</option>
        <option value="off">Off</option>
      </Select>
      <Select
        label="Sunday"
        value={values.sundayOpen === false ? "off" : "on"}
        onChange={(event) => onSundayOpenChange(event.target.value === "on")}
      >
        <option value="on">On</option>
        <option value="off">Off</option>
      </Select>
    </>
  );
}
