import type { AdminPermission } from "./api";

export type Tab =
  | "dashboard"
  | "users"
  | "markets"
  | "marketRates"
  | "marketChart"
  | "marketRecords"
  | "declare"
  | "winners"
  | "marketData"
  | "profit"
  | "marketProfit"
  | "transactions"
  | "deposits"
  | "withdrawalRequests"
  | "withdrawals"
  | "banners"
  | "faqs"
  | "notifications"
  | "appUpdate"
  | "settings"
  | "staff"
  | "password";

export interface NavItem {
  id: Tab;
  label: string;
  permission?: AdminPermission;
  anyPermissions?: AdminPermission[];
}

export interface NavGroup {
  label: string;
  collapsible?: boolean;
  items: NavItem[];
}

export interface ActionProps {
  onChanged: (message: string) => void;
  onError: (cause: unknown) => void;
}

export const navGroups: NavGroup[] = [
  {
    label: "Overview",
    items: [{ id: "dashboard", label: "Dashboard", permission: "dashboard" }],
  },
  {
    label: "Users",
    items: [{ id: "users", label: "User Management", permission: "users" }],
  },
  {
    label: "Market",
    collapsible: true,
    items: [
      { id: "markets", label: "Markets", permission: "markets" },
      { id: "marketRates", label: "Market Rates", permission: "markets" },
      {
        id: "marketChart",
        label: "Chart",
        permission: "market.chart",
      },
      {
        id: "marketRecords",
        label: "Records",
        permission: "market.records",
      },
      { id: "declare", label: "Result", permission: "results" },
      { id: "winners", label: "Win History", permission: "market.winners" },
      {
        id: "marketData",
        label: "Data",
        permission: "market.data",
      },
    ],
  },
  {
    label: "Reports",
    items: [
      { id: "profit", label: "Profit", permission: "reports" },
      { id: "marketProfit", label: "Market-wise Reports", permission: "reports" },
    ],
  },
  {
    label: "Finance",
    items: [
      { id: "transactions", label: "Transactions", permission: "transactions" },
      { id: "deposits", label: "Deposit History", permission: "transactions" },
      {
        id: "withdrawalRequests",
        label: "Withdrawal Requests",
        permission: "transactions",
      },
      { id: "withdrawals", label: "Withdrawal History", permission: "transactions" },
    ],
  },
  {
    label: "Content",
    items: [
      {
        id: "banners",
        label: "Sliders & Banners",
        anyPermissions: ["banners", "content"],
      },
      {
        id: "faqs",
        label: "Landing FAQs",
        anyPermissions: ["banners", "content"],
      },
      {
        id: "notifications",
        label: "Notifications",
        anyPermissions: ["notifications", "content"],
      },
      // {
      //   id: "appUpdate",
      //   label: "App Update (APK)",
      //   anyPermissions: ["appUpdate", "content"],
      // },
    ],
  },
  {
    label: "Administration",
    items: [
      { id: "settings", label: "App, Bonus & Referral", permission: "settings" },
      { id: "staff", label: "Sub-admin Access", permission: "staff" },
      { id: "password", label: "Change Password" },
    ],
  },
];

export function firstPermittedTab(permissions: AdminPermission[]): Tab {
  for (const group of navGroups) {
    for (const item of group.items) {
      if (hasNavPermission(item, permissions)) return item.id;
    }
  }
  return "password";
}

export function isTabPermitted(
  tab: Tab,
  permissions: AdminPermission[]
): boolean {
  const item = navGroups.flatMap((group) => group.items).find((entry) => entry.id === tab);
  return item ? hasNavPermission(item, permissions) : false;
}

export function hasNavPermission(
  item: NavItem,
  permissions: AdminPermission[]
): boolean {
  if (item.anyPermissions) {
    return item.anyPermissions.some((perm) => permissions.includes(perm));
  }
  if (item.permission) {
    return permissions.includes(item.permission);
  }
  return true;
}

const validTabs = new Set<Tab>(
  navGroups.flatMap((group) => group.items.map((item) => item.id))
);

export function pageTitle(tab: Tab): string {
  return (
    navGroups.flatMap((group) => group.items).find((item) => item.id === tab)?.label ??
    "Dashboard"
  );
}

export function tabFromLocation(): Tab {
  const raw = window.location.hash.replace(/^#\/?/, "");
  const value =
    raw === "notification"
      ? "notifications"
      : raw === "history"
      ? "declare"
      : raw;
  return validTabs.has(value as Tab) ? (value as Tab) : "dashboard";
}

export function todayInIndia(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (name: string): string =>
    parts.find((part) => part.type === name)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}
