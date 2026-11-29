import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Icon, PaperProvider, Text } from 'react-native-paper';
import { BidHistoryScreen } from '../src/screens/BidHistoryScreen';
import { APP_COLORS, royalMatkaTheme } from '../src/theme/paperTheme';
import type { BidRecord } from '../src/types/matka';

jest.mock('react-native-linear-gradient', () => 'LinearGradient');

const SAMPLE_BIDS: BidRecord[] = [
  {
    id: 'bid-1234567890',
    marketId: 'kalyan',
    marketName: 'KALYAN',
    gameCode: 'SP',
    gameName: 'Single Panna',
    side: 'open',
    number: '128',
    stakeRupees: 50,
    potentialWinRupees: 7000,
    dateLabel: '2026-11-27',
    timeLabel: '04:10 PM',
    status: 'Refunded',
  },
  {
    id: 'bid-9876543210',
    marketId: 'milan-day',
    marketName: 'MILAN DAY',
    gameCode: 'SD',
    gameName: 'Single Digit',
    side: 'open',
    number: '5',
    stakeRupees: 20,
    potentialWinRupees: 190,
    dateLabel: '2026-11-27',
    timeLabel: '04:15 PM',
    status: 'Pending',
  },
  {
    id: 'bid-5555555555',
    marketId: 'sridevi',
    marketName: 'SRIDEVI',
    gameCode: 'SD',
    gameName: 'Single Digit',
    side: 'close',
    number: '7',
    stakeRupees: 10,
    potentialWinRupees: 95,
    dateLabel: '2026-11-27',
    timeLabel: '12:35 PM',
    status: 'Won',
  },
];

describe('BidHistoryScreen', () => {
  test('renders date with time, Best Of Luck with green check icon, Win message, and refunded status', () => {
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <PaperProvider theme={royalMatkaTheme}>
          <BidHistoryScreen bids={SAMPLE_BIDS} />
        </PaperProvider>,
      );
    });

    const texts = renderer.root
      .findAllByType(Text)
      .map(n => {
        const children = n.props.children;
        return Array.isArray(children) ? children.join('') : children;
      })
      .filter((c): c is string => typeof c === 'string');

    expect(texts).toContain('Bid Date & Time');
    expect(texts).toContain('2026-11-27 • 04:10 PM');
    expect(texts).toContain('2026-11-27 • 04:15 PM');
    expect(texts).toContain('Stake refunded');
    expect(texts).toContain('Best Of Luck');
    expect(texts).toContain('Congratulation. You Won (95.00)');
    expect(texts).not.toContain('Result pending');
    expect(texts.some(t => t.includes('Transaction Time :'))).toBe(false);

    const checkIcon = renderer.root
      .findAllByType(Icon)
      .find(node => node.props.source === 'check-circle');
    expect(checkIcon).toBeDefined();
    expect(checkIcon?.props.color).toBe(APP_COLORS.success);

    ReactTestRenderer.act(() => renderer.unmount());
  });
});
