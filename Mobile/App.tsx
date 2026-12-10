import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  BackHandler,
  Linking,
  Share,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import { ActivityIndicator, Button, Dialog, PaperProvider, Portal, Text } from 'react-native-paper';
import FlashMessage from 'react-native-flash-message';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { HomeHeader } from './src/components/molecules/HomeHeader';
import { ScreenHeader } from './src/components/molecules/ScreenHeader';
import { AppDrawerModal } from './src/components/organisms/AppDrawerModal';
import { AppUpdateModal } from './src/components/organisms/AppUpdateModal';
import { BottomTabBar } from './src/components/organisms/BottomTabBar';
import { MaintenanceView } from './src/components/organisms/MaintenanceView';
import { MarketChartModal } from './src/components/organisms/MarketChartModal';
import {
  APP_SHARE_MESSAGE,
  APP_SHARE_URL,
  resolveSupportLinks,
  type SupportLinks,
} from './src/constants/support';
import {
  DEFAULT_FUND_LIMITS,
  DEFAULT_NOTICE_TICKER,
  WITHDRAW_TERMS,
  parseWithdrawTerms,
  resolveFundLimits,
  type FundLimits,
} from './src/constants/funds';
import { INITIAL_MARKETS, INITIAL_TRANSACTIONS } from './src/data/mockData';
import { BidHistoryScreen } from './src/screens/BidHistoryScreen';
import { FundsScreen } from './src/screens/FundsScreen';
import { GameRatesScreen } from './src/screens/GameRatesScreen';
import { GameResultScreen } from './src/screens/GameResultScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { MarketGamesScreen } from './src/screens/MarketGamesScreen';
import { MyBidsScreen } from './src/screens/MyBidsScreen';
import { PassbookScreen } from './src/screens/PassbookScreen';
import {
  PlayGameScreen,
  type SubmittedBidItem,
} from './src/screens/PlayGameScreen';
import { ChangePasswordScreen } from './src/screens/SidebarScreens/ChangePasswordScreen';
import {
  GameChartScreen,
  type SelectedChart,
} from './src/screens/SidebarScreens/GameChartScreen';
import { GameTimingScreen } from './src/screens/SidebarScreens/GameTimingScreen';
import { NoticeScreen } from './src/screens/SidebarScreens/NoticeScreen';
import { ProfileScreen } from './src/screens/SidebarScreens/ProfileScreen';
import { APP_COLORS, royalMatkaTheme } from './src/theme/paperTheme';
import type { PromoBanner } from './src/types/banner';
import type {
  BankDetails,
  BidRecord,
  FundsSubView,
  MarketGameOption,
  MarketItem,
  MyBidsSubView,
  SidebarScreenKey,
  TabKey,
  UserProfile,
  WalletTransaction,
} from './src/types/matka';
import {
  formatRupees,
  resolveLiveMarketStatus,
  marketSessionDate,
  sortMarketsByOpenTime,
} from './src/utils/matkaHelpers';
import {
  createPay0Payment,
  fetchAppSettings,
  fetchBanners,
  fetchMyBetsPage,
  getPay0PaymentStatus,
  loadAccount,
  refreshAccessToken,
  saveBankDetailsApi,
  saveProfile,
  setSessionAuthHandlers,
  submitBets,
  submitWithdrawalRequest,
} from './src/services/api';
import { changePassword } from './src/services/api';
import { toBetRequest } from './src/services/bets';
import {
  getAuthToken,
  getRefreshToken,
  removeAuthToken,
  setAuthToken,
} from './src/services/storage';
import { LoginScreen } from './src/screens/LoginScreen';
import { notifyError, notifySuccess, notifyWarning } from './src/services/flashMessage';
import {
  initPushNotifications,
  unregisterPushNotifications,
} from './src/services/pushNotification';
import {
  checkForAppUpdate,
  type AppReleaseInfo,
  type InstalledAppVersion,
} from './src/services/appUpdater';

const SIDEBAR_TITLES: Record<SidebarScreenKey, string> = {
  profile: 'Profile',
  notice: 'Notice Board/ Rules & Regulations',
  gameRates: 'Game Rate',
  gameTiming: 'Game Timing',
  gameChart: 'Game Chart',
  changePassword: 'Change Password',
};

const BIDS_TITLES: Record<MyBidsSubView, string> = {
  menu: 'My Bids',
  bidHistory: 'Bid History',
  gameResults: 'Bid Result History',
};

const FUNDS_TITLES: Record<FundsSubView, string> = {
  menu: 'Funds',
  addFund: 'Add Fund',
  withdraw: 'Withdraw Fund',
  bank: 'Add Bank Details',
  upi: 'Add UPI Details',
  depositHistory: 'Fund Deposit History',
  withdrawHistory: 'Fund Withdraw History',
};

interface MobileSession { token: string }

interface AppFeatureFlags {
  withdrawEnabled: boolean;
  upiWithdrawEnabled: boolean;
  whatsappEnabled: boolean;
  telegramEnabled: boolean;
  maintenanceMode: boolean;
}

const DEFAULT_FEATURES: AppFeatureFlags = {
  withdrawEnabled: true,
  upiWithdrawEnabled: true,
  whatsappEnabled: true,
  telegramEnabled: true,
  maintenanceMode: false,
};

export function AppShell({
  session = null,
  onLogout,
  onTokenChange,
  features: externalFeatures,
  onFeaturesChange,
  fundLimits: externalFundLimits,
  onFundLimitsChange,
}: {
  session?: MobileSession | null;
  onLogout?: () => void;
  onTokenChange?: (token: string) => void;
  features?: AppFeatureFlags;
  onFeaturesChange?: (next: AppFeatureFlags) => void;
  fundLimits?: FundLimits;
  onFundLimitsChange?: (next: FundLimits) => void;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const live = session !== null;

  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [sidebarScreen, setSidebarScreen] = useState<SidebarScreenKey | null>(
    null,
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  const [fundsSubView, setFundsSubView] = useState<FundsSubView>('menu');
  const [bidsSubView, setBidsSubView] = useState<MyBidsSubView>('menu');
  const [selectedChart, setSelectedChart] = useState<SelectedChart | null>(null);
  const [chartOpenedFromModal, setChartOpenedFromModal] = useState<boolean>(false);

  const [profile, setProfile] = useState<UserProfile>({
    name: 'Royal Club Member',
    phone: '',
    email: '',
  });
  const [balanceRupees, setBalanceRupees] = useState(live ? 0 : 1000);
  const [markets, setMarkets] = useState<MarketItem[]>(
    live ? [] : sortMarketsByOpenTime(INITIAL_MARKETS),
  );
  const [bids, setBids] = useState<BidRecord[]>([]);
  const [bidsPage, setBidsPage] = useState(1);
  const [bidsHasMore, setBidsHasMore] = useState(false);
  const [bidsLoadingMore, setBidsLoadingMore] = useState(false);
  const [banners, setBanners] = useState<PromoBanner[]>([]);
  const [bannersLoading, setBannersLoading] = useState<boolean>(live);
  const [transactions, setTransactions] =
    useState<WalletTransaction[]>(live ? [] : INITIAL_TRANSACTIONS);
  const [bankDetails, setBankDetails] = useState<BankDetails>({
    accountHolder: '',
    bankName: '',
    accountNumber: '',
    ifscCode: '',
    upiId: '',
    upiName: '',
  });

  const [selectedMarket, setSelectedMarket] = useState<MarketItem | null>(null);
  const [selectedGame, setSelectedGame] = useState<MarketGameOption | null>(
    null,
  );
  const [chartMarket, setChartMarket] = useState<MarketItem | null>(null);
  const [pendingPaymentOrderId, setPendingPaymentOrderId] = useState<string | null>(
    null,
  );
  const [clockTick, setClockTick] = useState(() => Date.now());
  const [supportLinks, setSupportLinks] = useState<SupportLinks>(() =>
    resolveSupportLinks(),
  );
  const [noticeTickerText, setNoticeTickerText] = useState<string>(
    DEFAULT_NOTICE_TICKER,
  );
  const [noticeBoardHtml, setNoticeBoardHtml] = useState<string>('');
  const [withdrawTerms, setWithdrawTerms] = useState<string[]>(WITHDRAW_TERMS);
  const [localFeatures, setLocalFeatures] = useState<AppFeatureFlags>(DEFAULT_FEATURES);
  const features = externalFeatures ?? localFeatures;
  const [localFundLimits, setLocalFundLimits] = useState<FundLimits>(DEFAULT_FUND_LIMITS);
  const fundLimits = externalFundLimits ?? localFundLimits;

  const applyFeatureFlags = useCallback(
    (next: AppFeatureFlags): void => {
      setLocalFeatures(next);
      onFeaturesChange?.(next);
    },
    [onFeaturesChange],
  );

  const applyFundLimits = useCallback(
    (next: FundLimits): void => {
      setLocalFundLimits(next);
      onFundLimitsChange?.(next);
    },
    [onFundLimitsChange],
  );

  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => setClockTick(Date.now()), 30_000);
    const handle: unknown = timer;
    if (
      handle &&
      typeof handle === 'object' &&
      'unref' in handle &&
      typeof (handle as { unref?: unknown }).unref === 'function'
    ) {
      (handle as { unref: () => void }).unref();
    }
    return () => clearInterval(timer);
  }, [live]);

  const effectiveMarkets = useMemo(() => {
    if (!live) return markets;
    const now = new Date(clockTick);
    return markets.map(market => {
      const nextStatus = resolveLiveMarketStatus(market, now);
      const date = marketSessionDate(market, now);
      if (market.date && date > market.date) {
        return { ...market, date, status: nextStatus, resultLine: '***-**-***' };
      }
      return nextStatus === market.status ? market : { ...market, status: nextStatus };
    });
  }, [live, markets, clockTick]);

  const activeSelectedMarket = useMemo(
    () =>
      selectedMarket
        ? effectiveMarkets.find(m => m.id === selectedMarket.id) ?? selectedMarket
        : null,
    [effectiveMarkets, selectedMarket],
  );

  const refreshAccount = useCallback(async (): Promise<void> => {
    if (!session) return;
    try {
      const account = await loadAccount(session.token);
      setMarkets(sortMarketsByOpenTime(account.markets));
      if (account.banners) setBanners(account.banners);
      setBids(account.bids);
      setBidsPage(account.bidsPage ?? 1);
      setBidsHasMore(Boolean(account.bidsHasMore));
      setTransactions(account.transactions);
      setBalanceRupees(account.balanceRupees);
      setProfile(account.profile);
      setBankDetails(account.bankDetails);
      setSupportLinks(
        resolveSupportLinks(
          account.support.whatsappNumber,
          account.support.telegramLink,
        ),
      );
      if (account.appCopy?.noticeTickerText?.trim()) {
        setNoticeTickerText(account.appCopy.noticeTickerText.trim());
      }
      if (account.appCopy?.noticeBoardHtml?.trim()) {
        setNoticeBoardHtml(account.appCopy.noticeBoardHtml.trim());
      }
      if (account.appCopy?.withdrawTerms?.trim()) {
        setWithdrawTerms(parseWithdrawTerms(account.appCopy.withdrawTerms));
      }
      if (account.features) {
        applyFeatureFlags(account.features);
      }
      if (account.limits) {
        applyFundLimits(account.limits);
      }
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Unable to refresh account.');
      if (
        error instanceof Error &&
        (error.message.toLowerCase().includes('unauthorized') ||
          error.message.toLowerCase().includes('invalid token') ||
          error.message.toLowerCase().includes('jwt') ||
          error.message.toLowerCase().includes('token expired') ||
          error.message.toLowerCase().includes('session expired') ||
          error.message.toLowerCase().includes('invalid or expired session'))
      ) {
        onLogout?.();
      }
    } finally {
      setBannersLoading(false);
    }
  }, [session, onLogout, applyFeatureFlags, applyFundLimits]);

  useEffect(() => {
    if (!live) return;
    let active = true;
    const loadInitialBanners = async (): Promise<void> => {
      try {
        const rows = await fetchBanners();
        if (active) {
          setBanners(rows);
          setBannersLoading(false);
        }
      } catch {
        // Wait for refreshAccount to finish or clear loading state.
      }
    };
    void loadInitialBanners();
    return () => {
      active = false;
    };
  }, [live]);

  useEffect(() => { void refreshAccount(); }, [refreshAccount]);

  const lastSessionRefreshTick = useRef<number | null>(null);
  useEffect(() => {
    if (live && lastSessionRefreshTick.current !== clockTick && markets.some(market => market.date &&
        marketSessionDate(market, new Date(clockTick)) > market.date)) {
      lastSessionRefreshTick.current = clockTick;
      void refreshAccount();
    }
  }, [live, markets, clockTick, refreshAccount]);

  const syncAppSettings = useCallback(async (): Promise<void> => {
    try {
      const settings = await fetchAppSettings();
      setSupportLinks(
        resolveSupportLinks(settings.whatsappNumber, settings.telegramLink),
      );
      if (settings.noticeTickerText?.trim()) {
        setNoticeTickerText(settings.noticeTickerText.trim());
      }
      if (settings.noticeBoardHtml?.trim()) {
        setNoticeBoardHtml(settings.noticeBoardHtml.trim());
      }
      if (settings.withdrawTerms?.trim()) {
        setWithdrawTerms(parseWithdrawTerms(settings.withdrawTerms));
      }
      applyFeatureFlags({
        withdrawEnabled: settings.withdrawEnabled !== false,
        upiWithdrawEnabled: settings.upiWithdrawEnabled !== false,
        whatsappEnabled: settings.whatsappEnabled !== false,
        telegramEnabled: settings.telegramEnabled !== false,
        maintenanceMode: Boolean(settings.maintenanceMode),
      });
      applyFundLimits(resolveFundLimits(settings));
    } catch {
      // Keep default support links and limits when offline or unreachable.
    }
  }, [applyFeatureFlags, applyFundLimits]);

  useEffect(() => {
    void syncAppSettings();
  }, [syncAppSettings]);

  const reconcilePayment = useCallback(
    async (orderId: string, showError: boolean = false): Promise<void> => {
      if (!session) return;
      try {
        const payment = await getPay0PaymentStatus(session.token, orderId);
        if (payment.status === 'processing') return;
        setPendingPaymentOrderId(null);
        if (payment.status === 'paid') {
          await refreshAccount();
          setFundsSubView('menu');
          notifySuccess(
            `₹${payment.amountPaise / 100} added to your wallet.`,
          );
        } else {
          notifyWarning('Payment failed or expired. Please try again.');
        }
      } catch (error) {
        console.warn('Unable to verify payment status.', error);
        if (showError)
          notifyError(
            error instanceof Error
              ? error.message
              : 'Unable to verify payment status.',
          );
      }
    },
    [refreshAccount, session],
  );

  useEffect(() => {
    if (!pendingPaymentOrderId) return;
    const interval = setInterval(() => {
      void reconcilePayment(pendingPaymentOrderId);
    }, 3000);
    void reconcilePayment(pendingPaymentOrderId);
    return () => clearInterval(interval);
  }, [pendingPaymentOrderId, reconcilePayment]);

  useEffect(() => {
    const handleUrl = (url: string): void => {
      if (!url.startsWith('royalclubmatka://payment/')) return;
      const match = url.match(/[?&]order_id=([^&]+)/i);
      if (!match?.[1]) return;
      try {
        const orderId = decodeURIComponent(match[1]);
        setPendingPaymentOrderId(orderId);
        void reconcilePayment(orderId, true);
      } catch (error) {
        console.warn('Invalid payment redirect URL.', error);
      }
    };
    const subscription = Linking.addEventListener('url', event =>
      handleUrl(event.url),
    );
    const loadInitialUrl = async (): Promise<void> => {
      try {
        const url = await Linking.getInitialURL();
        if (url) handleUrl(url);
      } catch (error) {
        console.warn('Unable to read payment redirect URL.', error);
      }
    };
    void loadInitialUrl();
    const appStateSubscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        setClockTick(Date.now());
        if (live) void refreshAccount();
        if (pendingPaymentOrderId) void reconcilePayment(pendingPaymentOrderId);
      }
    });
    return () => {
      subscription.remove();
      appStateSubscription.remove();
    };
  }, [live, pendingPaymentOrderId, reconcilePayment, refreshAccount]);

  const handleBack = useCallback((): boolean => {
    if (logoutDialogOpen) {
      setLogoutDialogOpen(false);
    } else if (drawerOpen) {
      setDrawerOpen(false);
    } else if (chartMarket) {
      setChartMarket(null);
    } else if (sidebarScreen === 'gameChart' && selectedChart) {
      setSelectedChart(null);
      if (chartOpenedFromModal) {
        setSidebarScreen(null);
        setChartOpenedFromModal(false);
      }
    } else if (sidebarScreen) {
      setSidebarScreen(null);
      setChartOpenedFromModal(false);
    } else if (activeTab === 'wallet' && fundsSubView !== 'menu') {
      setFundsSubView('menu');
    } else if (activeTab === 'allBids' && bidsSubView !== 'menu') {
      setBidsSubView('menu');
    } else if (selectedGame) {
      setSelectedGame(null);
    } else if (selectedMarket) {
      setSelectedMarket(null);
    } else if (activeTab !== 'home') {
      setActiveTab('home');
    } else {
      return false;
    }
    return true;
  }, [
    logoutDialogOpen,
    drawerOpen,
    chartMarket,
    selectedChart,
    sidebarScreen,
    fundsSubView,
    bidsSubView,
    selectedGame,
    selectedMarket,
    activeTab,
    chartOpenedFromModal,
  ]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      handleBack,
    );
    return () => subscription.remove();
  }, [handleBack]);

  const currentTitle = useMemo(() => {
    if (sidebarScreen) {
      return SIDEBAR_TITLES[sidebarScreen];
    }
    if (selectedMarket) {
      return selectedMarket.name;
    }
    if (activeTab === 'allBids') {
      return BIDS_TITLES[bidsSubView];
    }
    if (activeTab === 'wallet') {
      return FUNDS_TITLES[fundsSubView];
    }
    return 'Passbook';
  }, [activeTab, bidsSubView, fundsSubView, selectedMarket, sidebarScreen]);

  const resetNavigation = (): void => {
    setSidebarScreen(null);
    setSelectedGame(null);
    setSelectedMarket(null);
    setSelectedChart(null);
    setChartOpenedFromModal(false);
    setFundsSubView('menu');
    setBidsSubView('menu');
  };

  const handleFundsSubViewChange = (nextView: FundsSubView): void => {
    setFundsSubView(nextView);
    if (live && (nextView === 'addFund' || nextView === 'withdraw')) {
      void syncAppSettings();
    }
  };

  const openFunds = (view: FundsSubView): void => {
    if (view === 'withdraw' && !features.withdrawEnabled) {
      notifyWarning('Withdrawals are currently disabled.');
      return;
    }
    resetNavigation();
    setFundsSubView(view);
    setActiveTab('wallet');
    if (live && (view === 'addFund' || view === 'withdraw' || view === 'menu')) {
      void syncAppSettings();
    }
  };

  const openUrl = async (url: string, fallbackUrl: string | null, errorMessage: string): Promise<void> => {
    try {
      await Linking.openURL(url);
    } catch {
      try {
        if (!fallbackUrl) {
          throw new Error('No fallback URL');
        }
        await Linking.openURL(fallbackUrl);
      } catch {
        notifyError(errorMessage);
      }
    }
  };

  const handleOpenWhatsApp = (): Promise<void> => {
    if (!features.whatsappEnabled) {
      notifyWarning('WhatsApp support is currently disabled.');
      return Promise.resolve();
    }
    return openUrl(
      supportLinks.whatsappAppUrl,
      supportLinks.whatsappWebUrl,
      'Unable to open WhatsApp on this device.',
    );
  };

  const handleJoinTelegram = (): Promise<void> => {
    if (!features.telegramEnabled) {
      notifyWarning('Telegram support is currently disabled.');
      return Promise.resolve();
    }
    return openUrl(
      supportLinks.telegramUrl,
      null,
      'Unable to open Telegram right now.',
    );
  };

  const handleShareApp = async (): Promise<void> => {
    try {
      await Share.share({
        message: APP_SHARE_MESSAGE,
        url: APP_SHARE_URL,
      });
    } catch {
      notifyError('Unable to open share sheet.');
    }
  };

  const handleTabPress = (key: TabKey): void => {
    if (key === 'chat') {
      handleOpenWhatsApp();
      return;
    }
    setSelectedGame(null);
    setSelectedMarket(null);
    setSelectedChart(null);
    if (key !== activeTab || sidebarScreen || selectedMarket) {
      setFundsSubView('menu');
      setBidsSubView('menu');
    }
    setSidebarScreen(null);
    setActiveTab(key);
  };

  const handlePlaceBets = async (items: SubmittedBidItem[], requestId: string): Promise<void> => {
    if (!selectedMarket || items.length === 0) {
      return;
    }
    if (session) {
      try {
        const requests = items.map(toBetRequest);
        await submitBets(session.token, selectedMarket.id, requests, requestId);
        await refreshAccount();
        setSelectedGame(null);
        notifySuccess(`${items.length} bid${items.length === 1 ? '' : 's'} placed.`);
      } catch (error) {
        notifyError(error instanceof Error ? error.message : 'Unable to place bets.');
      }
      return;
    }
    const totalStake = items.reduce((sum, item) => sum + item.stakeRupees, 0);
    const timeLabel = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    const newBids: BidRecord[] = items.map((item, idx) => ({
      id: `bid-${Date.now()}-${idx}`,
      marketId: selectedMarket.id,
      marketName: selectedMarket.name,
      gameCode: item.gameCode,
      gameName: item.gameName,
      side: item.side,
      number: item.number,
      stakeRupees: item.stakeRupees,
      potentialWinRupees: item.potentialWinRupees,
      dateLabel: 'Today',
      timeLabel,
      status: 'Pending',
    }));

    const newTx: WalletTransaction = {
      id: `tx-${Date.now()}`,
      type: 'bet',
      title: `${selectedMarket.name} (${items.length} bid${
        items.length > 1 ? 's' : ''
      })`,
      amountRupees: totalStake,
      beforeBalance: balanceRupees,
      afterBalance: balanceRupees - totalStake,
      status: 'Completed',
      timestamp: 'Just now',
    };

    setBalanceRupees(prev => prev - totalStake);
    setBids(prev => [...newBids, ...prev]);
    setTransactions(prev => [newTx, ...prev]);
    setSelectedGame(null);
    notifySuccess(
      `${items.length} bid${items.length > 1 ? 's' : ''} placed (${formatRupees(
        totalStake,
      )})`,
    );
  };

  const handleAddFund = async (amount: number): Promise<void> => {
    if (live) {
      if (!session) throw new Error('Please log in before adding funds.');
      const payment = await createPay0Payment(session.token, amount);
      setPendingPaymentOrderId(payment.orderId);
      await Linking.openURL(payment.paymentUrl);
      notifySuccess('Complete the payment in the opened secure gateway.');
      return;
    }
    setBalanceRupees(prev => prev + amount);
    setTransactions(prev => [
      {
        id: `tx-${Date.now()}`,
        type: 'deposit',
        title: 'Wallet Deposit',
        amountRupees: amount,
        beforeBalance: balanceRupees,
        afterBalance: balanceRupees + amount,
        status: 'Completed',
        timestamp: 'Just now',
      },
      ...prev,
    ]);
    notifySuccess(`Added ${formatRupees(amount)} to wallet.`);
  };

  const handleWithdrawFund = async (
    amount: number,
    method: 'bank' | 'upi',
  ): Promise<void> => {
    if (live) {
      if (!session) throw new Error('Please log in before requesting a withdrawal.');
      const result = await submitWithdrawalRequest(session.token, amount, method);
      if (typeof result.balancePaise === 'number') {
        setBalanceRupees(result.balancePaise / 100);
      }
      await refreshAccount();
      notifySuccess(`Withdrawal request of ${formatRupees(amount)} sent to admin.`);
      return;
    }
    setBalanceRupees(prev => prev - amount);
    setTransactions(prev => [
      {
        id: `tx-${Date.now()}`,
        type: 'withdraw',
        title: `Withdrawal Request (${method.toUpperCase()})`,
        amountRupees: amount,
        beforeBalance: balanceRupees,
        afterBalance: balanceRupees - amount,
        status: 'Pending',
        timestamp: 'Just now',
      },
      ...prev,
    ]);
    notifySuccess(`Withdrawal of ${formatRupees(amount)} requested.`);
  };

  const handleSaveBankDetails = async (details: BankDetails): Promise<void> => {
    if (live && session) {
      const saved = await saveBankDetailsApi(session.token, details);
      setBankDetails(saved);
      notifySuccess('Payment details saved.');
      return;
    }
    setBankDetails(details);
    notifySuccess('Payment details saved.');
  };

  const hasOwnHeader =
    (!sidebarScreen && Boolean(selectedMarket && selectedGame)) ||
    (sidebarScreen === 'gameChart' && selectedChart !== null) ||
    (!sidebarScreen && !selectedMarket && activeTab === 'allBids' && bidsSubView === 'bidHistory');
  const isHome = !sidebarScreen && !selectedMarket && activeTab === 'home';

  const renderSidebarScreen = (): React.ReactNode => {
    switch (sidebarScreen) {
      case 'profile':
        return (
          <ProfileScreen
            profile={profile}
            emailReadOnly={live}
            onUpdateProfile={async next => {
              try {
                setProfile(session ? await saveProfile(session.token, next) : next);
                notifySuccess('Profile updated successfully.');
              } catch (error) { throw error; }
            }}
          />
        );
      case 'notice':
        return <NoticeScreen noticeBoardHtml={noticeBoardHtml} />;
      case 'gameRates':
        return <GameRatesScreen />;
      case 'gameTiming':
        return <GameTimingScreen markets={effectiveMarkets} />;
      case 'gameChart':
        return (
          <GameChartScreen
            markets={effectiveMarkets}
            selectedChart={selectedChart}
            onSelectChart={chart => {
              setSelectedChart(chart);
              if (!chart && chartOpenedFromModal) {
                setSidebarScreen(null);
                setChartOpenedFromModal(false);
              }
            }}
          />
        );
      case 'changePassword':
        return (
          <ChangePasswordScreen
            onSubmit={session ? async (current, next) => {
              try { onTokenChange?.(await changePassword(session.token, current, next)); }
              catch (error) { throw error; }
            } : undefined}
            onSuccess={() => {
              setSidebarScreen(null);
              notifySuccess('Password changed successfully.');
            }}
          />
        );
      default:
        return null;
    }
  };

  const loadMoreBids = useCallback(async (): Promise<void> => {
    if (!session || !bidsHasMore || bidsLoadingMore) return;
    setBidsLoadingMore(true);
    try {
      const nextPage = bidsPage + 1;
      const marketNames = new Map(markets.map(m => [m.id, m.name]));
      const result = await fetchMyBetsPage(session.token, nextPage, 50, marketNames);
      setBids(prev => {
        const seen = new Set(prev.map(b => b.id));
        const uniqueNew = result.bids.filter(b => !seen.has(b.id));
        return [...prev, ...uniqueNew];
      });
      setBidsPage(result.page);
      setBidsHasMore(result.hasMore);
    } catch {
      // Keep already loaded bids visible if loading the next page fails.
    } finally {
      setBidsLoadingMore(false);
    }
  }, [session, bidsHasMore, bidsLoadingMore, bidsPage, markets]);

  const renderBidsScreen = (): React.ReactNode => {
    switch (bidsSubView) {
      case 'bidHistory':
        return (
          <BidHistoryScreen
            bids={bids}
            hasMore={bidsHasMore}
            loadingMore={bidsLoadingMore}
            onLoadMore={loadMoreBids}
            onBack={() => setBidsSubView('menu')}
          />
        );
      case 'gameResults':
        return (
          <GameResultScreen
            markets={effectiveMarkets}
            onSelectMarket={market => setChartMarket(market)}
          />
        );
      default:
        return (
          <MyBidsScreen
            onSelect={setBidsSubView}
            onUnavailable={title => notifyWarning(`${title} is coming soon.`)}
          />
        );
    }
  };

  const renderScreen = (): React.ReactNode => {
    if (sidebarScreen) {
      return renderSidebarScreen();
    }
    if (activeSelectedMarket && selectedGame) {
      return (
        <PlayGameScreen
          market={activeSelectedMarket}
          game={selectedGame}
          balanceRupees={balanceRupees}
          onBack={() => setSelectedGame(null)}
          onPlaceBets={handlePlaceBets}
        />
      );
    }
    if (activeSelectedMarket) {
      return (
        <MarketGamesScreen
          market={activeSelectedMarket}
          onSelectGame={game => setSelectedGame(game)}
        />
      );
    }
    switch (activeTab) {
      case 'home':
        return (
          <HomeScreen
            markets={effectiveMarkets}
            banners={banners}
            bannersLoading={bannersLoading}
            noticeMessage={noticeTickerText}
            onPlaceBet={market => setSelectedMarket(market)}
            onOpenChart={market => setChartMarket(market)}
            onOpenRates={() => setSidebarScreen('gameRates')}
            onAddFunds={() => openFunds('addFund')}
            onWithdraw={() => openFunds('withdraw')}
            onInvite={() => {
              handleShareApp();
            }}
            onWhatsAppPress={() => {
              handleOpenWhatsApp();
            }}
            onTelegramPress={() => {
              handleJoinTelegram();
            }}
            whatsappDisplay={supportLinks.whatsappDisplay}
            telegramDisplay={supportLinks.telegramDisplay}
            withdrawEnabled={features.withdrawEnabled}
            whatsappEnabled={features.whatsappEnabled}
            telegramEnabled={features.telegramEnabled}
          />
        );
      case 'history':
        return <PassbookScreen transactions={transactions} />;
      case 'allBids':
        return renderBidsScreen();
      default:
        return (
          <FundsScreen
            profile={profile}
            balanceRupees={balanceRupees}
            transactions={transactions}
            bankDetails={bankDetails}
            subView={fundsSubView}
            withdrawTerms={withdrawTerms}
            minDepositRupees={fundLimits.minDepositRupees}
            minWithdrawRupees={fundLimits.minWithdrawRupees}
            maxWithdrawRupees={fundLimits.maxWithdrawRupees}
            onSubViewChange={handleFundsSubViewChange}
            onAddFund={handleAddFund}
            onWithdrawFund={handleWithdrawFund}
            onSaveBankDetails={handleSaveBankDetails}
            onSupportPress={() => {
              handleOpenWhatsApp();
            }}
            supportPhoneDisplay={supportLinks.whatsappDisplay}
            live={live}
            withdrawEnabled={features.withdrawEnabled}
            upiWithdrawEnabled={features.upiWithdrawEnabled}
            whatsappEnabled={features.whatsappEnabled}
          />
        );
    }
  };

  return (
    <View
      style={[
        styles.root,
        { paddingTop: insets.top },
      ]}>
      {!hasOwnHeader &&
        (isHome ? (
          <HomeHeader
            balanceRupees={balanceRupees}
            onMenuPress={() => setDrawerOpen(true)}
            onWalletPress={() => openFunds('menu')}
            onRefreshPress={() => { void refreshAccount(); }}
          />
        ) : (
          <ScreenHeader
            title={currentTitle}
            balanceRupees={balanceRupees}
            onBackPress={() => {
              handleBack();
            }}
            onWalletPress={() => openFunds('menu')}
          />
        ))}

      <View style={styles.screenArea}>{renderScreen()}</View>

      {!sidebarScreen && !selectedGame && (
        <BottomTabBar
          activeTab={activeTab}
          onTabPress={handleTabPress}
          bottomInset={insets.bottom}
          whatsappEnabled={features.whatsappEnabled}
        />
      )}

      <AppDrawerModal
        visible={drawerOpen}
        onDismiss={() => setDrawerOpen(false)}
        profile={profile}
        onOpenScreen={screen => {
          resetNavigation();
          setSidebarScreen(screen);
        }}
        onTabPress={handleTabPress}
        onShareApp={() => {
          handleShareApp();
        }}
        onLogoutPress={() => setLogoutDialogOpen(true)}
        whatsappEnabled={features.whatsappEnabled}
      />

      <MarketChartModal
        visible={Boolean(chartMarket)}
        market={chartMarket}
        onDismiss={() => setChartMarket(null)}
        onSelectChart={(market, mode) => {
          setChartMarket(null);
          setChartOpenedFromModal(true);
          setSelectedChart({ market, mode });
          setSidebarScreen('gameChart');
        }}
      />

      <Portal>
        <Dialog
          visible={logoutDialogOpen}
          onDismiss={() => setLogoutDialogOpen(false)}
          style={styles.dialog}>
          <Dialog.Title style={styles.dialogTitle}>Logout</Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyMedium" style={styles.dialogBody}>
              Are you sure you want to logout from RoyalClubMatka?
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button
              textColor={APP_COLORS.textSecondary}
              onPress={() => setLogoutDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              mode="contained"
              buttonColor={APP_COLORS.danger}
              textColor={APP_COLORS.white}
              onPress={() => {
                setLogoutDialogOpen(false);
                resetNavigation();
                setActiveTab('home');
                onLogout?.();
                notifySuccess('Logged out successfully.');
              }}>
              Logout
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>

    </View>
  );
}

function App({
  demo = false,
  initialSession = null,
}: {
  demo?: boolean;
  initialSession?: MobileSession | null;
}): React.JSX.Element {
  const [session, setSession] = useState<MobileSession | null>(initialSession);
  const [loading, setLoading] = useState<boolean>(!demo && !initialSession);
  const [availableRelease, setAvailableRelease] = useState<AppReleaseInfo | null>(null);
  const [installedVersion, setInstalledVersion] = useState<InstalledAppVersion | null>(null);
  const [updateModalVisible, setUpdateModalVisible] = useState(false);
  const [features, setFeatures] = useState<AppFeatureFlags>(DEFAULT_FEATURES);
  const [fundLimits, setFundLimits] = useState<FundLimits>(DEFAULT_FUND_LIMITS);
  const [checkingMaintenance, setCheckingMaintenance] = useState(false);

  const syncSettingsFlags = useCallback(async (): Promise<void> => {
    if (demo) return;
    setCheckingMaintenance(true);
    try {
      const settings = await fetchAppSettings();
      setFeatures({
        withdrawEnabled: settings.withdrawEnabled !== false,
        upiWithdrawEnabled: settings.upiWithdrawEnabled !== false,
        whatsappEnabled: settings.whatsappEnabled !== false,
        telegramEnabled: settings.telegramEnabled !== false,
        maintenanceMode: Boolean(settings.maintenanceMode),
      });
      setFundLimits(resolveFundLimits(settings));
    } catch {
      // Keep last known flags if offline or unreachable.
    } finally {
      setCheckingMaintenance(false);
    }
  }, [demo]);

  const runUpdateCheck = useCallback(async (): Promise<void> => {
    try {
      const result = await checkForAppUpdate();
      if (result.updateAvailable && result.release) {
        setInstalledVersion(result.installed);
        setAvailableRelease(result.release);
        setUpdateModalVisible(true);
      } else {
        setUpdateModalVisible(false);
        setAvailableRelease(null);
      }
    } catch {
      // Ignore update check failures when offline.
    }
  }, []);

  useEffect(() => {
    void runUpdateCheck();
    void syncSettingsFlags();
    let previousState = AppState.currentState;
    const subscription = AppState.addEventListener('change', nextState => {
      if (
        (previousState === 'background' || previousState === 'inactive') &&
        nextState === 'active'
      ) {
        void runUpdateCheck();
        void syncSettingsFlags();
      }
      previousState = nextState;
    });
    return () => {
      subscription.remove();
    };
  }, [runUpdateCheck, syncSettingsFlags]);

  useEffect(() => {
    if (demo || initialSession) {
      setLoading(false);
      return;
    }
    let active = true;
    const restoreSession = async (): Promise<void> => {
      try {
        const storedToken = await getAuthToken();
        if (storedToken && active) {
          setSession({ token: storedToken });
          return;
        }
        const storedRefreshToken = await getRefreshToken();
        if (storedRefreshToken && active) {
          const freshToken = await refreshAccessToken();
          if (active) {
            setSession({ token: freshToken });
          }
        }
      } catch {
        // Fallback to login
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };
    void restoreSession();
    return () => {
      active = false;
    };
  }, [demo, initialSession]);

  useEffect(() => {
    void initPushNotifications(session?.token, () => {
      void runUpdateCheck();
    });
  }, [session?.token, runUpdateCheck]);

  const handleAuthenticated = async (token: string): Promise<void> => {
    try {
      await setAuthToken(token);
    } catch {
      // Ignored
    }
    setSession({ token });
  };

  const handleTokenChange = useCallback(async (token: string): Promise<void> => {
    try {
      await setAuthToken(token);
    } catch {
      // Ignored
    }
    setSession(previous => (previous ? { ...previous, token } : { token }));
  }, []);

  const handleLogout = useCallback(async (): Promise<void> => {
    try {
      await unregisterPushNotifications();
      await removeAuthToken();
    } catch {
      // Ignored
    }
    setSession(null);
  }, []);

  useEffect(() => {
    if (demo) return;
    setSessionAuthHandlers({
      onTokenRefreshed: (nextToken: string) => {
        void handleTokenChange(nextToken);
      },
      onSessionExpired: () => {
        void handleLogout();
      },
    });
    return () => {
      setSessionAuthHandlers(null);
    };
  }, [demo, handleLogout, handleTokenChange]);

  return (
    <SafeAreaProvider>
      <PaperProvider theme={royalMatkaTheme}>
        <StatusBar barStyle="dark-content" />
        {loading ? (
          <View style={styles.splash}>
            <ActivityIndicator size="large" color={APP_COLORS.gradientStart} />
          </View>
        ) : features.maintenanceMode ? (
          <MaintenanceView
            checking={checkingMaintenance}
            onRetry={() => {
              void syncSettingsFlags();
            }}
          />
        ) : session || demo ? (
          <AppShell
            session={session}
            onLogout={handleLogout}
            onTokenChange={handleTokenChange}
            features={features}
            onFeaturesChange={setFeatures}
            fundLimits={fundLimits}
            onFundLimitsChange={setFundLimits}
          />
        ) : (
          <LoginScreen onAuthenticated={handleAuthenticated} />
        )}
        <AppUpdateModal
          visible={updateModalVisible}
          release={availableRelease}
          installedVersion={installedVersion}
          onDismiss={() => setUpdateModalVisible(false)}
        />
        <FlashMessage position="top" />
      </PaperProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: APP_COLORS.primaryBackground,
  },
  splash: {
    flex: 1,
    backgroundColor: APP_COLORS.primaryBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  screenArea: {
    flex: 1,
  },
  dialog: {
    backgroundColor: APP_COLORS.secondary,
    borderRadius: 16,
  },
  dialogTitle: {
    color: APP_COLORS.textPrimary,
    fontWeight: '800',
  },
  dialogBody: {
    color: APP_COLORS.textSecondary,
  },
});

export default App;
