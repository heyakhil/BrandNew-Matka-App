import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Button, PaperProvider, TouchableRipple } from 'react-native-paper';
import { MarketGamesScreen } from '../src/screens/MarketGamesScreen';
import { PlayGameScreen, type SubmittedBidItem } from '../src/screens/PlayGameScreen';
import { MARKET_GAME_OPTIONS } from '../src/data/mockData';
import { FormInput } from '../src/components/molecules/FormInput';
import { toBetRequest, stakeForItem } from '../src/services/bets';
import { royalMatkaTheme } from '../src/theme/paperTheme';
import * as flashMessage from '../src/services/flashMessage';
import type { MarketItem } from '../src/types/matka';

jest.mock('react-native-flash-message', () => ({
  __esModule: true,
  default: 'FlashMessage',
  showMessage: jest.fn(),
}));
import {
  ALL_RED_JODIS,
  getCyclePattiPannas,
  getDpMotorPannas,
  getJodiFamilyMembers,
  getPannaFamilyMembers,
  getPannasForAnk,
  getSdDpTpPannas,
  getSpMotorPannas,
} from '../src/utils/matkaHelpers';

const TEST_MARKET: MarketItem = {
  id: 'sridevi-night',
  name: 'SRIDEVI NIGHT',
  resultLine: '***-**-***',
  openTime: '07:05 PM',
  closeTime: '08:05 PM',
  status: 'open_running',
  category: 'main',
  recentChart: [],
};

describe('MarketGamesScreen & PlayGameScreen video parity', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  test('renders exact 18 game options for main market', () => {
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <PaperProvider theme={royalMatkaTheme}>
          <MarketGamesScreen market={TEST_MARKET} onSelectGame={jest.fn()} />
        </PaperProvider>,
      );
    });

    const texts = renderer.root
      .findAllByType(require('react-native-paper').Text)
      .map(n => n.props.children)
      .filter((c): c is string => typeof c === 'string');

    expect(texts).toContain('Single Digit');
    expect(texts).toContain('Jodi');
    expect(texts).toContain('Jodi Bulk');
    expect(texts).toContain('Single Panna');
    expect(texts).toContain('Single Panna Bulk');
    expect(texts).toContain('Double Panna');
    expect(texts).toContain('Double Panna Bulk');
    expect(texts).toContain('Triple Panna');
    expect(texts).toContain('SP DP TP');
    expect(texts).toContain('SP Motor');
    expect(texts).toContain('DP Motor');
    expect(texts).toContain('Red Jodi');
    expect(texts).toContain('Panna Family');
    expect(texts).toContain('Cycle Patti');
    expect(texts).toContain('Jodi Family');
    expect(texts).toContain('Half Sangam');
    expect(texts).toContain('Full Sangam');
    expect(texts).not.toContain('Odd Even');

    const titleNodes = renderer.root
      .findAllByType(require('react-native-paper').Text)
      .filter(n => n.props.children === 'Jodi Bulk' || n.props.children === 'Jodi Family');
    expect(titleNodes).toHaveLength(2);
    for (const node of titleNodes) {
      expect(node.props.variant).toBeUndefined();
      expect(node.props.numberOfLines).toBeUndefined();
    }
    ReactTestRenderer.act(() => renderer.unmount());
  });

  test('getPannasForAnk returns valid SP and DP pannas for ank 1', () => {
    const sp = getPannasForAnk(1, 'SP');
    const dp = getPannasForAnk(1, 'DP');
    expect(sp.length).toBe(12);
    expect(dp.length).toBe(9);
    expect(sp).toContain('128');
    expect(dp).toContain('119');
  });

  test('PlayGameScreen renders bulk keypad for SDB and 00-99 grid for JDB', () => {
    const sdbGame = MARKET_GAME_OPTIONS.find(g => g.id === 'SDB')!;
    const jdbGame = MARKET_GAME_OPTIONS.find(g => g.id === 'JDB')!;

    let sdbRenderer!: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      sdbRenderer = ReactTestRenderer.create(
        <PaperProvider theme={royalMatkaTheme}>
          <PlayGameScreen
            market={TEST_MARKET}
            game={sdbGame}
            balanceRupees={1000}
            onBack={jest.fn()}
            onPlaceBets={jest.fn()}
          />
        </PaperProvider>,
      );
    });
    const sdbTexts = sdbRenderer.root
      .findAllByType(require('react-native-paper').Text)
      .map(n => n.props.children);
    expect(sdbTexts).toContain('0');
    expect(sdbTexts).toContain('9');
    expect(sdbTexts).toContain('Reset');

    let jdbRenderer!: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      jdbRenderer = ReactTestRenderer.create(
        <PaperProvider theme={royalMatkaTheme}>
          <PlayGameScreen
            market={TEST_MARKET}
            game={jdbGame}
            balanceRupees={1000}
            onBack={jest.fn()}
            onPlaceBets={jest.fn()}
          />
        </PaperProvider>,
      );
    });
    const jdbTexts = jdbRenderer.root
      .findAllByType(require('react-native-paper').Text)
      .map(n => n.props.children);
    expect(jdbTexts).toContain('00');
    expect(jdbTexts).toContain('99');
    ReactTestRenderer.act(() => {
      sdbRenderer.unmount();
      jdbRenderer.unmount();
    });
  });

  test('all expansion helpers match Matka game rules', () => {
    expect(getSpMotorPannas('1234')).toEqual(['123', '124', '134', '234']);
    expect(getDpMotorPannas('49')).toEqual(['449', '499']);
    expect(getSdDpTpPannas(1)).toHaveLength(22);
    expect(getSdDpTpPannas(1).find(item => item.kind === 'TP')?.panna).toBe('777');
    expect(getPannaFamilyMembers('111').map(m => m.panna)).toEqual(['111', '116', '166', '666']);
    expect(getCyclePattiPannas(4, 9)).toHaveLength(10);
    expect(getJodiFamilyMembers('02')).toEqual(['02', '07', '20', '25', '52', '57', '70', '75']);
    expect(ALL_RED_JODIS).toHaveLength(20);
  });

  test('SP Motor expands 1234 at ₹10 into 4 concrete SP slips in UI and submits 4 SP bets', async () => {
    const spmGame = MARKET_GAME_OPTIONS.find(g => g.id === 'SPM')!;
    const onPlaceBets = jest.fn(async (_items: SubmittedBidItem[], _id: string) => {});
    let renderer!: ReactTestRenderer.ReactTestRenderer;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <PaperProvider theme={royalMatkaTheme}>
          <PlayGameScreen
            market={TEST_MARKET}
            game={spmGame}
            balanceRupees={1000}
            onBack={jest.fn()}
            onPlaceBets={onPlaceBets}
          />
        </PaperProvider>,
      );
    });

    const inputs = renderer.root.findAllByType(FormInput);
    ReactTestRenderer.act(() => {
      inputs[0].props.onChangeText('1234');
      inputs[1].props.onChangeText('10');
    });

    const addBidBtn = renderer.root
      .findAllByType(Button)
      .find(btn => btn.props.children === 'Add Bid')!;
    ReactTestRenderer.act(() => {
      addBidBtn.props.onPress();
    });

    const allTexts = renderer.root
      .findAllByType(require('react-native-paper').Text)
      .map(n => {
        const children = n.props.children;
        return Array.isArray(children) ? children.join('') : children;
      })
      .filter((c): c is string => typeof c === 'string');

    expect(allTexts).toContain('Digit');
    expect(allTexts).toContain('Amount');
    expect(allTexts).toContain('Game Type');
    expect(allTexts).toContain('Action');
    expect(allTexts).toContain('123');
    expect(allTexts).toContain('124');
    expect(allTexts).toContain('134');
    expect(allTexts).toContain('234');
    expect(allTexts).toContain('SP Motor (OPEN)');
    expect(allTexts.some(t => t === '₹10')).toBe(true);

    const placeBetBtn = renderer.root
      .findAllByType(Button)
      .find(btn => btn.props.children === 'Place Bet')!;
    await ReactTestRenderer.act(async () => {
      placeBetBtn.props.onPress();
    });

    expect(onPlaceBets).toHaveBeenCalledTimes(1);
    const submitted = onPlaceBets.mock.calls[0][0];
    expect(submitted).toHaveLength(4);
    expect(submitted.map(s => s.number).sort()).toEqual(['123', '124', '134', '234']);
    expect(submitted.every(s => stakeForItem(s) === 10)).toBe(true);
    expect(submitted.map(toBetRequest)).toEqual([
      { game: 'sp', side: 'open', panna: '123', stakePaise: 1000 },
      { game: 'sp', side: 'open', panna: '124', stakePaise: 1000 },
      { game: 'sp', side: 'open', panna: '134', stakePaise: 1000 },
      { game: 'sp', side: 'open', panna: '234', stakePaise: 1000 },
    ]);
    ReactTestRenderer.act(() => renderer.unmount());
  });

  test('Panna Family, Cycle Patti, Jodi Family, and SDT expand into concrete slips on Add Bid', () => {
    const cases: Array<{ id: 'CP' | 'TDP' | 'GJ' | 'SDT'; input: string; expectedCount: number }> = [
      { id: 'CP', input: '111', expectedCount: 4 },
      { id: 'TDP', input: '49', expectedCount: 10 },
      { id: 'GJ', input: '02', expectedCount: 8 },
      { id: 'SDT', input: '1', expectedCount: 12 },
    ];

    for (const testCase of cases) {
      const game = MARKET_GAME_OPTIONS.find(g => g.id === testCase.id)!;
      const onPlaceBets = jest.fn(async (_items: SubmittedBidItem[], _id: string) => {});
      let renderer!: ReactTestRenderer.ReactTestRenderer;

      ReactTestRenderer.act(() => {
        renderer = ReactTestRenderer.create(
          <PaperProvider theme={royalMatkaTheme}>
            <PlayGameScreen
              market={TEST_MARKET}
              game={game}
              balanceRupees={5000}
              onBack={jest.fn()}
              onPlaceBets={onPlaceBets}
            />
          </PaperProvider>,
        );
      });

      const inputs = renderer.root.findAllByType(FormInput);
      ReactTestRenderer.act(() => {
        inputs[0].props.onChangeText(testCase.input);
      });
      const addBidBtn = renderer.root
        .findAllByType(Button)
        .find(btn => btn.props.children === 'Add Bid')!;
      ReactTestRenderer.act(() => {
        addBidBtn.props.onPress();
      });

      const placeBetBtn = renderer.root
        .findAllByType(Button)
        .find(btn => btn.props.children === 'Place Bet')!;
      expect(placeBetBtn.props.disabled).toBe(false);

      ReactTestRenderer.act(() => {
        placeBetBtn.props.onPress();
      });
      expect(onPlaceBets).toHaveBeenCalledTimes(1);
      expect(onPlaceBets.mock.calls[0][0]).toHaveLength(testCase.expectedCount);
      ReactTestRenderer.act(() => renderer.unmount());
    }
  });

  test('shows flash message on validation and balance errors in PlayGameScreen', () => {
    const errorSpy = jest.spyOn(flashMessage, 'notifyError').mockImplementation(() => {});
    const warnSpy = jest.spyOn(flashMessage, 'notifyWarning').mockImplementation(() => {});
    const spmGame = MARKET_GAME_OPTIONS.find(g => g.id === 'SPM')!;
    let renderer!: ReactTestRenderer.ReactTestRenderer;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <PaperProvider theme={royalMatkaTheme}>
          <PlayGameScreen
            market={TEST_MARKET}
            game={spmGame}
            balanceRupees={15}
            onBack={jest.fn()}
            onPlaceBets={jest.fn()}
          />
        </PaperProvider>,
      );
    });

    const inputs = renderer.root.findAllByType(FormInput);
    expect(inputs[0].props.leftIcon).toBe(spmGame.icon);
    expect(inputs[1].props.leftIcon).toBe('currency-inr');
    const addBidBtn = renderer.root
      .findAllByType(Button)
      .find(btn => btn.props.children === 'Add Bid')!;

    // Invalid stake range -> notifyWarning
    ReactTestRenderer.act(() => {
      inputs[1].props.onChangeText('1');
    });
    ReactTestRenderer.act(() => {
      addBidBtn.props.onPress();
    });
    expect(warnSpy).toHaveBeenCalledWith('Amount must be between ₹10 and ₹10000.');

    // Invalid SP Motor digits -> notifyError
    ReactTestRenderer.act(() => {
      inputs[1].props.onChangeText('10');
      inputs[0].props.onChangeText('112');
    });
    ReactTestRenderer.act(() => {
      addBidBtn.props.onPress();
    });
    expect(errorSpy).toHaveBeenCalledWith(
      'Enter 3 to 10 distinct digits with no repeats (e.g. 1234).',
    );

    // Insufficient balance -> notifyError
    ReactTestRenderer.act(() => {
      inputs[0].props.onChangeText('1234');
    });
    ReactTestRenderer.act(() => {
      addBidBtn.props.onPress();
    });
    const placeBetBtn = renderer.root
      .findAllByType(Button)
      .find(btn => btn.props.children === 'Place Bet')!;
    ReactTestRenderer.act(() => {
      placeBetBtn.props.onPress();
    });
    expect(errorSpy).toHaveBeenCalledWith('Insufficient wallet balance.');

    errorSpy.mockRestore();
    warnSpy.mockRestore();
    ReactTestRenderer.act(() => renderer.unmount());
  });

  test('SDT allows only one type (SP, DP, or TP) selected at a time', () => {
    const sdtGame = MARKET_GAME_OPTIONS.find(g => g.id === 'SDT')!;
    const onPlaceBets = jest.fn(async (_items: SubmittedBidItem[], _id: string) => {});
    let renderer!: ReactTestRenderer.ReactTestRenderer;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <PaperProvider theme={royalMatkaTheme}>
          <PlayGameScreen
            market={TEST_MARKET}
            game={sdtGame}
            balanceRupees={5000}
            onBack={jest.fn()}
            onPlaceBets={onPlaceBets}
          />
        </PaperProvider>,
      );
    });

    const getRadios = () =>
      renderer.root
        .findAllByType(TouchableRipple)
        .filter(node => node.props.accessibilityRole === 'radio');
    expect(getRadios().map(r => r.props.accessibilityState.selected)).toEqual([
      true,
      false,
      false,
    ]);

    ReactTestRenderer.act(() => {
      getRadios()[1].props.onPress();
    });
    expect(getRadios().map(r => r.props.accessibilityState.selected)).toEqual([
      false,
      true,
      false,
    ]);

    const inputs = renderer.root.findAllByType(FormInput);
    expect(inputs[0].props.leftIcon).toBe(sdtGame.icon);
    expect(inputs[1].props.leftIcon).toBe('currency-inr');
    const addBidBtn = renderer.root
      .findAllByType(Button)
      .find(btn => btn.props.children === 'Add Bid')!;
    ReactTestRenderer.act(() => {
      inputs[0].props.onChangeText('1');
    });
    ReactTestRenderer.act(() => {
      addBidBtn.props.onPress();
    });

    const placeBetBtn = renderer.root
      .findAllByType(Button)
      .find(btn => btn.props.children === 'Place Bet')!;
    ReactTestRenderer.act(() => {
      placeBetBtn.props.onPress();
    });

    expect(onPlaceBets).toHaveBeenCalledTimes(1);
    expect(onPlaceBets.mock.calls[0][0]).toHaveLength(9);
    expect(onPlaceBets.mock.calls[0][0].every(b => b.slipKind === 'dp')).toBe(true);
    ReactTestRenderer.act(() => renderer.unmount());
  });

  test('displays date with time and renders bid table empty state and row deletion', () => {
    const spGame = MARKET_GAME_OPTIONS.find(g => g.id === 'SP')!;
    let renderer!: ReactTestRenderer.ReactTestRenderer;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <PaperProvider theme={royalMatkaTheme}>
          <PlayGameScreen
            market={TEST_MARKET}
            game={spGame}
            balanceRupees={1000}
            onBack={jest.fn()}
            onPlaceBets={jest.fn()}
          />
        </PaperProvider>,
      );
    });

    const getTexts = () =>
      renderer.root
        .findAllByType(require('react-native-paper').Text)
        .map(n => {
          const children = n.props.children;
          return Array.isArray(children) ? children.join('') : children;
        })
        .filter((c): c is string => typeof c === 'string');

    const initialTexts = getTexts();
    expect(
      initialTexts.some(t => /^\d{2}\/\d{2}\/\d{4} • \d{2}:\d{2} (AM|PM)$/.test(t)),
    ).toBe(true);
    expect(initialTexts).toContain('Digit');
    expect(initialTexts).toContain('Amount');
    expect(initialTexts).toContain('Game Type');
    expect(initialTexts).toContain('Action');
    expect(initialTexts).toContain('No bids added yet');

    const inputs = renderer.root.findAllByType(FormInput);
    expect(inputs[0].props.leftIcon).toBe(spGame.icon);
    expect(inputs[1].props.leftIcon).toBe('currency-inr');
    const addBidBtn = renderer.root
      .findAllByType(Button)
      .find(btn => btn.props.children === 'Add Bid')!;

    ReactTestRenderer.act(() => {
      inputs[0].props.onChangeText('128');
      inputs[1].props.onChangeText('25');
    });
    ReactTestRenderer.act(() => {
      addBidBtn.props.onPress();
    });

    const populatedTexts = getTexts();
    expect(populatedTexts).not.toContain('No bids added yet');
    expect(populatedTexts).toContain('128');
    expect(populatedTexts).toContain('₹25');
    expect(populatedTexts).toContain('Single Panna (OPEN)');

    const deleteBtn = renderer.root
      .findAllByType(require('react-native-paper').IconButton)
      .find(btn => btn.props.accessibilityLabel === 'Remove bid 128')!;
    ReactTestRenderer.act(() => {
      deleteBtn.props.onPress();
    });

    expect(getTexts()).toContain('No bids added yet');
    ReactTestRenderer.act(() => renderer.unmount());
  });
});
