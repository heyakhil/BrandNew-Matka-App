import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { SnackbarInjectedProps } from "react-snackbar-alert";
import {
  api,
  type AdminPermission,
  type Dashboard,
  type Market,
  type ResultDay,
  type SidebarBadges,
} from "./api";
import { AdminLayout } from "./components/templates";
import {
  firstPermittedTab,
  isTabPermitted,
  tabFromLocation,
  type Tab,
} from "./navigation";
import {
  AppUpdatePage,
  BannersPage,
  DashboardPage,
  DeclareResultPage,
  DepositsPage,
  FaqsPage,
  LoginPage,
  MarketChartPage,
  MarketDataPage,
  MarketProfitReportPage,
  MarketRatesPage,
  MarketRecordsPage,
  MarketsPage,
  NotificationsPage,
  PasswordPage,
  ProfitPage,
  SettingsPage,
  StaffPage,
  TransactionsPage,
  UsersPage,
  WinHistoryPage,
  WithdrawalRequestsPage,
  WithdrawalsPage,
} from "./pages";

export function App({ createSnackbar }: SnackbarInjectedProps): ReactNode {
  const [email, setEmail] = useState<string | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [tab, setTab] = useState<Tab>(tabFromLocation);
  const [markets, setMarkets] = useState<Market[]>([]);
  const [history, setHistory] = useState<ResultDay[]>([]);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [historyPage, setHistoryPage] = useState(1);
  const [permissions, setPermissions] = useState<AdminPermission[]>([]);
  const [sidebarBadges, setSidebarBadges] = useState<SidebarBadges>({
    users: 0,
    deposits: 0,
    withdrawals: 0,
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const activeTabRef = useRef<Tab>(tab);

  const changed = useCallback(
    (message: string): void => {
      createSnackbar({ message, theme: "success" });
      setRefresh((value) => value + 1);
    },
    [createSnackbar]
  );

  const failed = useCallback(
    (cause: unknown): void => {
      createSnackbar({
        message: cause instanceof Error ? cause.message : "Request failed.",
        theme: "error",
      });
    },
    [createSnackbar]
  );

  useEffect(() => {
    activeTabRef.current = tab;
  }, [tab]);

  const markBadgeSeen = useCallback(async (targetTab: Tab): Promise<void> => {
    if (
      targetTab !== "users" &&
      targetTab !== "deposits" &&
      targetTab !== "withdrawals"
    ) {
      return;
    }
    setSidebarBadges((prev) =>
      prev[targetTab] === 0 ? prev : { ...prev, [targetTab]: 0 }
    );
    try {
      await api<void>("/admin/sidebar-badges/seen", {
        method: "POST",
        body: JSON.stringify({ tab: targetTab }),
      });
    } catch {
      // Ignore transient badge sync errors
    }
  }, []);

  const load = useCallback(async (): Promise<void> => {
    try {
      const session = await api<{
        email: string;
        permissions: AdminPermission[];
      }>("/admin/session");
      setEmail(session.email);
      setPermissions(session.permissions);
      const [marketRows, resultRows, stats, badgeCounts] = await Promise.all([
        session.permissions.includes("markets") ||
        session.permissions.includes("results")
          ? api<Market[]>("/admin/markets")
          : Promise.resolve([]),
        session.permissions.includes("results")
          ? api<ResultDay[]>(`/admin/results/history?page=${historyPage}`)
          : Promise.resolve([]),
        session.permissions.includes("dashboard")
          ? api<Dashboard>("/admin/dashboard")
          : Promise.resolve(null),
        api<SidebarBadges>("/admin/sidebar-badges").catch(() => ({
          users: 0,
          deposits: 0,
          withdrawals: 0,
        })),
      ]);
      setMarkets(marketRows);
      setHistory(resultRows);
      setDashboard(stats);
      const currentTab = isTabPermitted(activeTabRef.current, session.permissions)
        ? activeTabRef.current
        : firstPermittedTab(session.permissions);
      setSidebarBadges({
        users: currentTab === "users" ? 0 : badgeCounts.users,
        deposits: currentTab === "deposits" ? 0 : badgeCounts.deposits,
        withdrawals: currentTab === "withdrawals" ? 0 : badgeCounts.withdrawals,
      });
      setTab((current) =>
        isTabPermitted(current, session.permissions)
          ? current
          : firstPermittedTab(session.permissions)
      );
    } catch (cause) {
      if (
        cause instanceof Error &&
        (cause.message === "Authentication required." ||
          cause.message === "Invalid or expired session.")
      ) {
        setEmail(null);
      } else {
        failed(
          cause instanceof Error ? cause : new Error("Unable to load data.")
        );
      }
    } finally {
      setCheckingSession(false);
    }
  }, [failed, historyPage]);

  useEffect(() => {
    void load();
  }, [load, refresh]);

  useEffect(() => {
    if (!email) return;
    if (isTabPermitted(tab, permissions)) {
      void markBadgeSeen(tab);
    }
  }, [email, tab, permissions, markBadgeSeen]);

  useEffect(() => {
    if (!email) return;
    const interval = window.setInterval(async () => {
      try {
        const badgeCounts = await api<SidebarBadges>("/admin/sidebar-badges");
        const active = activeTabRef.current;
        setSidebarBadges({
          users: active === "users" ? 0 : badgeCounts.users,
          deposits: active === "deposits" ? 0 : badgeCounts.deposits,
          withdrawals: active === "withdrawals" ? 0 : badgeCounts.withdrawals,
        });
      } catch {
        // Ignore background poll error
      }
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [email]);

  useEffect(() => {
    const onHashChange = (): void => {
      setTab(tabFromLocation());
    };
    window.addEventListener("hashchange", onHashChange);
    if (!window.location.hash) {
      window.history.replaceState(null, "", "#/dashboard");
    }
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    document.body.classList.toggle("menuOpen", mobileMenuOpen);
    return () => document.body.classList.remove("menuOpen");
  }, [mobileMenuOpen]);

  async function logout(): Promise<void> {
    try {
      await api<void>("/admin/logout", { method: "POST" });
      setEmail(null);
      setCheckingSession(false);
    } catch (cause) {
      failed(cause);
    }
  }

  if (checkingSession && email === null) {
    return (
      <div className="loginPage">
        <div className="sessionLoader" role="status" aria-label="Loading session">
          Loading…
        </div>
      </div>
    );
  }

  if (email === null) {
    return (
      <LoginPage
        onError={failed}
        onSuccess={(address) => {
          setEmail(address);
          setCheckingSession(false);
          setRefresh((value) => value + 1);
        }}
      />
    );
  }

  const renderPage = (): ReactNode => {
    switch (tab) {
      case "dashboard":
        return <DashboardPage data={dashboard} onError={failed} />;
      case "users":
        return (
          <UsersPage
            refreshKey={refresh}
            canManage={permissions.includes("users.manage")}
            canAdjustWallet={permissions.includes("users.wallet")}
            onChanged={changed}
            onError={failed}
          />
        );
      case "markets":
        return (
          <MarketsPage markets={markets} onChanged={changed} onError={failed} />
        );
      case "marketRates":
        return (
          <MarketRatesPage
            markets={markets}
            onChanged={changed}
            onError={failed}
          />
        );
      case "marketChart":
        return <MarketChartPage onChanged={changed} onError={failed} />;
      case "marketRecords":
        return <MarketRecordsPage onChanged={changed} onError={failed} />;
      case "declare":
        return (
          <DeclareResultPage
            markets={markets}
            days={history}
            page={historyPage}
            onPage={setHistoryPage}
            onChanged={changed}
            onError={failed}
          />
        );
      case "winners":
        return <WinHistoryPage onChanged={changed} onError={failed} />;
      case "marketData":
        return <MarketDataPage onChanged={changed} onError={failed} />;
      case "profit":
        return <ProfitPage onChanged={changed} onError={failed} />;
      case "marketProfit":
        return <MarketProfitReportPage onChanged={changed} onError={failed} />;
      case "withdrawalRequests":
        return (
          <WithdrawalRequestsPage
            canApprove={permissions.includes("withdrawals.approve")}
            onChanged={changed}
            onError={failed}
          />
        );
      case "transactions":
        return <TransactionsPage onChanged={changed} onError={failed} />;
      case "deposits":
        return <DepositsPage onChanged={changed} onError={failed} />;
      case "withdrawals":
        return (
          <WithdrawalsPage
            canApprove={permissions.includes("withdrawals.approve")}
            onChanged={changed}
            onError={failed}
          />
        );
      case "banners":
        return <BannersPage onChanged={changed} onError={failed} />;
      case "faqs":
        return <FaqsPage onChanged={changed} onError={failed} />;
      case "notifications":
        return <NotificationsPage onChanged={changed} onError={failed} />;
      case "appUpdate":
        return <AppUpdatePage onChanged={changed} onError={failed} />;
      case "settings":
        return <SettingsPage onChanged={changed} onError={failed} />;
      case "staff":
        return (
          <StaffPage
            actorEmail={email}
            actorPermissions={permissions}
            onChanged={changed}
            onError={failed}
          />
        );
      case "password":
        return (
          <PasswordPage
            onChanged={changed}
            onError={failed}
            onSignedOut={() => setEmail(null)}
          />
        );
    }
  };

  return (
    <AdminLayout
      email={email}
      tab={tab}
      permissions={permissions}
      badges={sidebarBadges}
      mobileMenuOpen={mobileMenuOpen}
      onSelectTab={(nextTab) => {
        setTab(nextTab);
        setMobileMenuOpen(false);
      }}
      onOpenMobileMenu={() => setMobileMenuOpen(true)}
      onCloseMobileMenu={() => setMobileMenuOpen(false)}
      onLogout={() => void logout()}
    >
      {renderPage()}
    </AdminLayout>
  );
}
