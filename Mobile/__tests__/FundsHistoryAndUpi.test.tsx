import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { PaperProvider, Text } from 'react-native-paper';
import { TextInput } from 'react-native';
import { GradientButton } from '../src/components/atoms/GradientButton';
import { FundsScreen } from '../src/screens/FundsScreen';
import { PassbookScreen } from '../src/screens/PassbookScreen';
import { royalMatkaTheme } from '../src/theme/paperTheme';
import type { BankDetails, WalletTransaction } from '../src/types/matka';

jest.mock('react-native-linear-gradient', () => 'LinearGradient');
jest.mock('react-native-flash-message', () => ({
  __esModule: true,
  default: 'FlashMessage',
  showMessage: jest.fn(),
}));

const BASE_BANK_DETAILS: BankDetails = {
  accountHolder: '',
  bankName: '',
  accountNumber: '',
  ifscCode: '',
  upiId: '',
  upiName: '',
};

const makeWithdrawals = (count: number): WalletTransaction[] =>
  Array.from({ length: count }, (_, idx) => ({
    id: `wd-tx-${idx + 1}`,
    type: 'withdraw',
    title: `Withdrawal Request ( 2026-11-27 : UPI Pending )`,
    amountRupees: 500 + idx,
    status: idx === 0 ? 'Completed' : 'Pending',
    timestamp: '11/27/2026 04:12 PM',
    transactionId: `fXwHfy9PeUn${idx + 1}`,
    mode: 'Upi',
  }));

describe('FundsScreen depositHistory, withdrawHistory, and UPI name', () => {
  test('withdrawHistory renders card list with pagination instead of PassbookScreen', () => {
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <PaperProvider theme={royalMatkaTheme}>
          <FundsScreen
            profile={{ name: 'Player', phone: '9876543210', email: '' }}
            balanceRupees={2000}
            transactions={makeWithdrawals(12)}
            bankDetails={BASE_BANK_DETAILS}
            subView="withdrawHistory"
            onSubViewChange={jest.fn()}
            onAddFund={jest.fn(async () => {})}
            onWithdrawFund={jest.fn()}
            onSaveBankDetails={jest.fn()}
            onSupportPress={jest.fn()}
          />
        </PaperProvider>,
      );
    });

    expect(renderer.root.findAllByType(PassbookScreen)).toHaveLength(0);

    const getTexts = () =>
      renderer.root
        .findAllByType(Text)
        .map(n => {
          const children = n.props.children;
          return Array.isArray(children) ? children.join('') : children;
        })
        .filter((c): c is string => typeof c === 'string');

    const page1Texts = getTexts();
    expect(page1Texts).toContain('(1/2)');
    expect(page1Texts).toContain('Success');
    expect(page1Texts).toContain('₹500');
    expect(page1Texts).toContain('fXwHfy9PeUn1');
    expect(page1Texts).toContain('Debit');
    expect(page1Texts).toContain('Upi');
    expect(page1Texts).not.toContain('₹510');

    const nextButton = renderer.root
      .findAllByType(GradientButton)
      .find(p => p.props.label === 'NEXT')!;
    ReactTestRenderer.act(() => {
      nextButton.props.onPress();
    });

    const page2Texts = getTexts();
    expect(page2Texts).toContain('(2/2)');
    expect(page2Texts).toContain('₹510');
    expect(page2Texts).toContain('₹511');

    ReactTestRenderer.act(() => renderer.unmount());
  });

  test('depositHistory renders Credit card with Deposit Mode instead of PassbookScreen', () => {
    const deposits: WalletTransaction[] = [
      {
        id: 'dep-1',
        type: 'deposit',
        title: 'Deposit ( 2026-11-27 : Pay0 ) : ORD123456',
        amountRupees: 1000,
        status: 'Completed',
        timestamp: '11/27/2026 04:00 PM',
        transactionId: 'ORD123456',
        mode: 'Online',
      },
    ];

    let renderer!: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <PaperProvider theme={royalMatkaTheme}>
          <FundsScreen
            profile={{ name: 'Player', phone: '9876543210', email: '' }}
            balanceRupees={2000}
            transactions={deposits}
            bankDetails={BASE_BANK_DETAILS}
            subView="depositHistory"
            onSubViewChange={jest.fn()}
            onAddFund={jest.fn(async () => {})}
            onWithdrawFund={jest.fn()}
            onSaveBankDetails={jest.fn()}
            onSupportPress={jest.fn()}
          />
        </PaperProvider>,
      );
    });

    expect(renderer.root.findAllByType(PassbookScreen)).toHaveLength(0);
    const texts = renderer.root
      .findAllByType(Text)
      .map(n => {
        const children = n.props.children;
        return Array.isArray(children) ? children.join('') : children;
      })
      .filter((c): c is string => typeof c === 'string');

    expect(texts).toContain('Credit');
    expect(texts).toContain('Deposit Mode');
    expect(texts).toContain('Online');
    expect(texts).toContain('ORD123456');
    expect(texts).toContain('(1/1)');

    ReactTestRenderer.act(() => renderer.unmount());
  });

  test('Add UPI Details accepts Name and UPI ID and saves both', async () => {
    const onSave = jest.fn(async () => {});
    let renderer!: ReactTestRenderer.ReactTestRenderer;

    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <PaperProvider theme={royalMatkaTheme}>
          <FundsScreen
            profile={{ name: 'Player', phone: '9876543210', email: '' }}
            balanceRupees={2000}
            transactions={[]}
            bankDetails={BASE_BANK_DETAILS}
            subView="upi"
            onSubViewChange={jest.fn()}
            onAddFund={jest.fn(async () => {})}
            onWithdrawFund={jest.fn()}
            onSaveBankDetails={onSave}
            onSupportPress={jest.fn()}
          />
        </PaperProvider>,
      );
    });

    const inputs = renderer.root.findAllByType(TextInput);
    expect(inputs).toHaveLength(2);
    expect(inputs[0].props.placeholder).toBe('Enter name');
    expect(inputs[1].props.placeholder).toBe('Enter UPI ID');

    ReactTestRenderer.act(() => {
      inputs[0].props.onChangeText('Akhil Sharma');
      inputs[1].props.onChangeText('akhil@okicici');
    });

    const saveBtn = renderer.root
      .findAllByType(GradientButton)
      .find(p => p.props.label === 'UPDATE UPI')!;
    await ReactTestRenderer.act(async () => {
      saveBtn.props.onPress();
    });

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        upiName: 'Akhil Sharma',
        upiId: 'akhil@okicici',
      }),
    );

    ReactTestRenderer.act(() => renderer.unmount());
  });
});
