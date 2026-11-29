import React from 'react';
import { Linking, Share } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';
import { QuickActionGrid } from '../src/components/organisms/QuickActionGrid';
import { MaintenanceView } from '../src/components/organisms/MaintenanceView';
import { BottomTabBar } from '../src/components/organisms/BottomTabBar';
import { ContactLinksRow } from '../src/components/molecules/ContactLinksRow';
import { RadioOption } from '../src/components/atoms/RadioOption';
import {
  APP_SHARE_MESSAGE,
  APP_SHARE_URL,
  resolveSupportLinks,
  SUPPORT_PHONE_DISPLAY,
  TELEGRAM_URL,
} from '../src/constants/support';
import { FundsScreen } from '../src/screens/FundsScreen';
import { HomeScreen } from '../src/screens/HomeScreen';
import * as api from '../src/services/api';
import {
  formatDisplayTime,
  resolveLiveMarketStatus,
  sortMarketsByOpenTime,
} from '../src/utils/matkaHelpers';

jest.mock('react-native-linear-gradient', () => 'LinearGradient');
jest.mock('react-native-flash-message', () => ({
  __esModule: true,
  default: 'FlashMessage',
  showMessage: jest.fn(),
}));

describe('Market timing formatting, sorting, and Withdrawal navigation', () => {
  test('formatDisplayTime converts 24-hour and 12-hour strings to AM/PM', () => {
    expect(formatDisplayTime('00:15')).toBe('12:15 AM');
    expect(formatDisplayTime('11:35')).toBe('11:35 AM');
    expect(formatDisplayTime('12:00')).toBe('12:00 PM');
    expect(formatDisplayTime('13:30')).toBe('01:30 PM');
    expect(formatDisplayTime('06:40 pm')).toBe('06:40 PM');
  });

  test('sortMarketsByOpenTime orders earliest market first and updates on time change', () => {
    const initial = [
      { id: 'c', name: 'NIGHT', openTime: '22:00', closeTime: '23:00' },
      { id: 'a', name: 'MORNING', openTime: '09:30 AM', closeTime: '10:30 AM' },
      { id: 'b', name: 'AFTERNOON', openTime: '13:15', closeTime: '14:15' },
    ];
    expect(sortMarketsByOpenTime(initial).map(m => m.id)).toEqual(['a', 'b', 'c']);

    const updated = initial.map(m =>
      m.id === 'c' ? { ...m, openTime: '08:00 AM' } : m,
    );
    expect(sortMarketsByOpenTime(updated).map(m => m.id)).toEqual(['c', 'a', 'b']);
  });

  test('HomeScreen Withdrawal button opens Withdraw Fund screen instead of WhatsApp for live sessions', async () => {
    const openUrlSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    let renderer!: ReactTestRenderer.ReactTestRenderer;

    await ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <App initialSession={{ token: 'live-test-token' }} />,
      );
    });

    await ReactTestRenderer.act(() => {
      renderer.root.findByType(QuickActionGrid).props.onWithdraw();
    });

    expect(openUrlSpy).not.toHaveBeenCalled();
    const funds = renderer.root.findByType(FundsScreen);
    expect(funds.props.subView).toBe('withdraw');

    await ReactTestRenderer.act(() => renderer.unmount());
    openUrlSpy.mockRestore();
  });

  test('resolveLiveMarketStatus enforces admin-configured openBidLastTime and closeBidLastTime', () => {
    const market = {
      openTime: '13:00',
      closeTime: '15:00',
      openBidLastTime: '12:40',
      closeBidLastTime: '14:45',
      status: 'open_running' as const,
    };
    // 12:35 IST -> 07:05 UTC -> before openBidLastTime (12:40)
    expect(resolveLiveMarketStatus(market, new Date('2026-11-27T07:05:00.000Z'))).toBe('open_running');
    // 12:40 IST -> 07:10 UTC -> openBidLastTime reached -> close_running
    expect(resolveLiveMarketStatus(market, new Date('2026-11-27T07:10:00.000Z'))).toBe('close_running');
    // 14:45 IST -> 09:15 UTC -> closeBidLastTime reached -> closed
    expect(resolveLiveMarketStatus(market, new Date('2026-11-27T09:15:00.000Z'))).toBe('closed');
  });

  test('resolveSupportLinks formats custom WhatsApp number and Telegram links with safe fallback', () => {
    const custom = resolveSupportLinks('9876543210', '@RoyalSupportTeam');
    expect(custom.whatsappDisplay).toBe('+91 9876543210');
    expect(custom.whatsappAppUrl).toContain('phone=919876543210');
    expect(custom.whatsappWebUrl).toContain('https://wa.me/919876543210');
    expect(custom.telegramUrl).toBe('https://t.me/RoyalSupportTeam');
    expect(custom.telegramDisplay).toBe('t.me/RoyalSupportTeam');

    const fallback = resolveSupportLinks('', '');
    expect(fallback.whatsappDisplay).toBe(SUPPORT_PHONE_DISPLAY);
    expect(fallback.telegramUrl).toBe(TELEGRAM_URL);
  });

  test('App opens dynamic WhatsApp number and Telegram link loaded from settings', async () => {
    const settingsSpy = jest.spyOn(api, 'fetchAppSettings').mockResolvedValue({
      whatsappNumber: '919811223344',
      telegramLink: 'https://t.me/DynamicRoyalGroup',
      noticeTickerText: 'Custom Admin Ticker Message',
      withdrawTerms: 'Custom Term One\nCustom Term Two',
    });
    const loadSpy = jest.spyOn(api, 'loadAccount').mockResolvedValue({
      markets: [],
      bids: [],
      transactions: [],
      balanceRupees: 500,
      profile: { name: 'Player', phone: '9876543210', email: '' },
      bankDetails: { accountHolder: '', bankName: '', accountNumber: '', ifscCode: '', upiId: '' },
      referralCode: 'REF123',
      support: {
        whatsappNumber: '919811223344',
        telegramLink: 'https://t.me/DynamicRoyalGroup',
      },
      appCopy: {
        noticeTickerText: 'Custom Admin Ticker Message',
        withdrawTerms: 'Custom Term One\nCustom Term Two',
      },
    });
    const openUrlSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    let renderer!: ReactTestRenderer.ReactTestRenderer;

    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <App initialSession={{ token: 'live-test-token' }} />,
      );
    });

    const home = renderer.root.findByType(HomeScreen);
    expect(home.props.whatsappDisplay).toBe('+91 9811223344');
    expect(home.props.telegramDisplay).toBe('t.me/DynamicRoyalGroup');
    expect(home.props.noticeMessage).toBe('Custom Admin Ticker Message');

    await ReactTestRenderer.act(async () => {
      home.props.onWhatsAppPress();
    });
    expect(openUrlSpy).toHaveBeenCalledWith(
      expect.stringContaining('whatsapp://send?phone=919811223344'),
    );

    await ReactTestRenderer.act(async () => {
      home.props.onTelegramPress();
    });
    expect(openUrlSpy).toHaveBeenCalledWith('https://t.me/DynamicRoyalGroup');

    await ReactTestRenderer.act(async () => {
      home.props.onWithdraw();
    });
    const funds = renderer.root.findByType(FundsScreen);
    expect(funds.props.withdrawTerms).toEqual(['Custom Term One', 'Custom Term Two']);

    await ReactTestRenderer.act(() => renderer.unmount());
    settingsSpy.mockRestore();
    loadSpy.mockRestore();
    openUrlSpy.mockRestore();
  });

  test('Invite & Earn shares only the app link with message and no referral code', async () => {
    const shareSpy = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
    let renderer!: ReactTestRenderer.ReactTestRenderer;

    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <App initialSession={{ token: 'live-test-token' }} />,
      );
    });

    await ReactTestRenderer.act(async () => {
      renderer.root.findByType(QuickActionGrid).props.onInvite();
    });

    expect(shareSpy).toHaveBeenCalledWith({
      message: APP_SHARE_MESSAGE,
      url: APP_SHARE_URL,
    });
    const sharedPayload = shareSpy.mock.calls[0]?.[0];
    const sharedMessage = sharedPayload?.message ?? '';
    expect(sharedMessage).toContain(APP_SHARE_URL);
    expect(sharedMessage.toLowerCase()).not.toContain('code');

    await ReactTestRenderer.act(() => renderer.unmount());
    shareSpy.mockRestore();
  });

  test('App reflects disabled withdraw, UPI withdraw, WhatsApp, Telegram, and maintenance mode settings', async () => {
    const settingsSpy = jest.spyOn(api, 'fetchAppSettings').mockResolvedValue({
      whatsappNumber: '919811223344',
      telegramLink: 'https://t.me/DynamicRoyalGroup',
      withdrawEnabled: false,
      upiWithdrawEnabled: false,
      whatsappEnabled: false,
      telegramEnabled: false,
      maintenanceMode: true,
    });
    let renderer!: ReactTestRenderer.ReactTestRenderer;

    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <App initialSession={{ token: 'live-test-token' }} />,
      );
    });

    expect(renderer.root.findAllByType(MaintenanceView)).toHaveLength(1);
    await ReactTestRenderer.act(() => renderer.unmount());

    settingsSpy.mockResolvedValue({
      whatsappNumber: '919811223344',
      telegramLink: 'https://t.me/DynamicRoyalGroup',
      withdrawEnabled: true,
      upiWithdrawEnabled: false,
      whatsappEnabled: false,
      telegramEnabled: false,
      maintenanceMode: false,
    });
    const loadSpy = jest.spyOn(api, 'loadAccount').mockResolvedValue({
      markets: [],
      bids: [],
      transactions: [],
      balanceRupees: 1500,
      profile: { name: 'Player', phone: '9876543210', email: '' },
      bankDetails: { accountHolder: '', bankName: '', accountNumber: '', ifscCode: '', upiId: '' },
      referralCode: 'REF123',
      support: { whatsappNumber: '919811223344', telegramLink: 'https://t.me/DynamicRoyalGroup' },
      features: {
        withdrawEnabled: true,
        upiWithdrawEnabled: false,
        whatsappEnabled: false,
        telegramEnabled: false,
        maintenanceMode: false,
      },
    });

    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <App initialSession={{ token: 'live-test-token' }} />,
      );
    });

    expect(renderer.root.findAllByType(MaintenanceView)).toHaveLength(0);
    const contactRow = renderer.root.findByType(ContactLinksRow);
    expect(contactRow.props.whatsappEnabled).toBe(false);
    expect(contactRow.props.telegramEnabled).toBe(false);
    const tabBar = renderer.root.findByType(BottomTabBar);
    expect(tabBar.props.whatsappEnabled).toBe(false);

    await ReactTestRenderer.act(async () => {
      renderer.root.findByType(QuickActionGrid).props.onWithdraw();
    });
    const radioLabels = renderer.root
      .findAllByType(RadioOption)
      .map(node => node.props.label);
    expect(radioLabels).toEqual(['Bank']);

    await ReactTestRenderer.act(() => renderer.unmount());
    loadSpy.mockRestore();
    settingsSpy.mockRestore();
  });
});
