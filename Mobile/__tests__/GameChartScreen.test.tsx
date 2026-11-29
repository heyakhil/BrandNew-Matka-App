import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { PaperProvider } from 'react-native-paper';
import {
  buildChartWeeks,
  GameChartScreen,
} from '../src/screens/SidebarScreens/GameChartScreen';
import * as api from '../src/services/api';
import { royalMatkaTheme } from '../src/theme/paperTheme';
import type { MarketItem } from '../src/types/matka';

const MARKET_WITH_RESULTS: MarketItem = {
  id: 'madhur-day',
  name: 'MADHUR DAY',
  resultLine: '***-**-***',
  openTime: '01:30 PM',
  closeTime: '02:30 PM',
  status: 'open_running',
  category: 'main',
  recentChart: [
    { date: '2026-11-23', result: '458-74-239' }, // Monday
    { date: '2026-11-25', result: '479-02-499' }, // Wednesday
    { date: '2026-11-27', result: '128-1' }, // Friday open-only
  ],
};

const EMPTY_MARKET: MarketItem = {
  id: 'new-market',
  name: 'NEW MARKET',
  resultLine: '***-**-***',
  openTime: '10:00 AM',
  closeTime: '11:00 AM',
  status: 'open_running',
  category: 'main',
  recentChart: [],
};

describe('GameChartScreen dynamic charts', () => {
  test('buildChartWeeks groups YYYY-MM-DD entries into Monday-Sunday weeks for Jodi and Panel', () => {
    const jodiWeeks = buildChartWeeks(MARKET_WITH_RESULTS.recentChart, 'Jodi');
    expect(jodiWeeks).toHaveLength(1);
    expect(jodiWeeks[0].range).toBe('2026-11-23\nTo\n2026-11-29');
    expect(jodiWeeks[0].days).toEqual(['74', 'XX', '02', 'XX', '1X', 'XX', 'XX']);

    const panelWeeks = buildChartWeeks(MARKET_WITH_RESULTS.recentChart, 'Panel');
    expect(panelWeeks).toHaveLength(1);
    expect(panelWeeks[0].days[0]).toBe('458\n74\n239');
    expect(panelWeeks[0].days[1]).toBe('***');
    expect(panelWeeks[0].days[2]).toBe('479\n02\n499');
    expect(panelWeeks[0].days[4]).toBe('128\n1X\n***');
  });

  test('renders dynamic market chart from API without static sample data', async () => {
    const fetchSpy = jest
      .spyOn(api, 'fetchMarketChart')
      .mockResolvedValue([
        { date: '2026-11-24', result: '135-94-158' },
      ]);
    let renderer!: ReactTestRenderer.ReactTestRenderer;

    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <PaperProvider theme={royalMatkaTheme}>
          <GameChartScreen
            markets={[MARKET_WITH_RESULTS]}
            selectedChart={{ market: MARKET_WITH_RESULTS, mode: 'Jodi' }}
            onSelectChart={jest.fn()}
          />
        </PaperProvider>,
      );
    });

    const texts = renderer.root
      .findAllByType(require('react-native-paper').Text)
      .map(node => node.props.children)
      .flat()
      .filter((item): item is string => typeof item === 'string');

    expect(fetchSpy).toHaveBeenCalledWith('madhur-day');
    expect(texts).toContain('74');
    expect(texts).toContain('94');
    expect(texts).toContain('02');
    expect(texts).not.toContain('2026-06-01\nTo\n2026-06-07');

    await ReactTestRenderer.act(async () => renderer.unmount());
    fetchSpy.mockRestore();
  });

  test('shows empty state when a market has no declared results', async () => {
    const fetchSpy = jest.spyOn(api, 'fetchMarketChart').mockResolvedValue([]);
    let renderer!: ReactTestRenderer.ReactTestRenderer;

    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <PaperProvider theme={royalMatkaTheme}>
          <GameChartScreen
            markets={[EMPTY_MARKET]}
            selectedChart={{ market: EMPTY_MARKET, mode: 'Panel' }}
            onSelectChart={jest.fn()}
          />
        </PaperProvider>,
      );
    });

    const texts = renderer.root
      .findAllByType(require('react-native-paper').Text)
      .map(node =>
        Array.isArray(node.props.children)
          ? node.props.children.join('')
          : node.props.children,
      )
      .filter((item): item is string => typeof item === 'string');

    expect(texts).toContain('No chart results declared yet for NEW MARKET.');

    await ReactTestRenderer.act(async () => renderer.unmount());
    fetchSpy.mockRestore();
  });
});
