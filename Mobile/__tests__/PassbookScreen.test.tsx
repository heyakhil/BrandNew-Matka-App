import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text } from 'react-native-paper';
import { PassbookScreen } from '../src/screens/PassbookScreen';
import { loadAccount } from '../src/services/api';

jest.mock('react-native-linear-gradient', () => 'LinearGradient');

describe('PassbookScreen Particulars and loadAccount formatting', () => {
  test('renders full descriptive particulars for win and game entries', async () => {
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <PassbookScreen
          transactions={[
            {
              id: 'entry-1',
              type: 'win',
              title: 'Win ( 2026-11-18 22:46:41 : SUPREME NIGHT : Single Digit : close ) : 0',
              amountRupees: 90,
              beforeBalance: 987,
              afterBalance: 1077,
              status: 'Completed',
              timestamp: '18/11/2026, 10:46:41 pm',
            },
            {
              id: 'entry-2',
              type: 'bet',
              title: 'Game ( 2026-11-18 21:16:13 : SUPREME NIGHT : Single Digit : close ) : 0',
              amountRupees: 10,
              beforeBalance: 997,
              afterBalance: 987,
              status: 'Completed',
              timestamp: '18/11/2026, 09:16:13 pm',
            },
          ]}
        />,
      );
    });

    const texts = renderer.root
      .findAllByType(Text)
      .map(node => String(node.props.children));

    expect(
      texts.some(line =>
        line.includes('Win ( 2026-11-18 22:46:41 : SUPREME NIGHT : Single Digit : close ) : 0'),
      ),
    ).toBe(true);
    expect(
      texts.some(line =>
        line.includes('Game ( 2026-11-18 21:16:13 : SUPREME NIGHT : Single Digit : close ) : 0'),
      ),
    ).toBe(true);

    await ReactTestRenderer.act(() => renderer.unmount());
  });

  test('loadAccount uses server particulars when provided and descriptive fallback when omitted', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
      const path = String(url);
      const json = async (): Promise<unknown> => {
        if (path.endsWith('/markets')) return [];
        if (path.endsWith('/me/bets')) return [];
        if (path.endsWith('/me/withdrawals')) return [];
        if (path.endsWith('/settings')) {
          return { whatsappNumber: '919999999999', telegramLink: 'https://t.me/RoyalClubMatka' };
        }
        if (path.endsWith('/me')) {
          return {
            email: 'user@example.com',
            name: 'Tester',
            phone: '9876543210',
            referralCode: 'REF1',
            balancePaise: 50_000,
          };
        }
        if (path.endsWith('/me/passbook')) {
          return [
            {
              _id: 'e1',
              amountPaise: -1000,
              balanceAfterPaise: 49_000,
              kind: 'bet',
              particulars:
                'Game ( 2026-11-27 13:45:00 : MAIN BAZAR : Half Sangam A ) : 213-8',
              createdAt: '2026-11-27T08:15:00.000Z',
            },
            {
              _id: 'e2',
              amountPaise: 50_000,
              balanceAfterPaise: 50_000,
              kind: 'adjustment',
              createdAt: '2026-11-27T08:10:00.000Z',
            },
          ];
        }
        return {};
      };
      return { ok: true, status: 200, json } as Response;
    }) as typeof fetch;

    try {
      const account = await loadAccount('token-1');
      expect(account.transactions[0]?.title).toBe(
        'Game ( 2026-11-27 13:45:00 : MAIN BAZAR : Half Sangam A ) : 213-8',
      );
      expect(account.transactions[1]?.title).toContain('Deposit (');
      expect(account.transactions[1]?.title).toContain('Wallet Credited');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
