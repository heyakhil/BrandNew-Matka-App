import React, { useMemo } from 'react';
import { ScrollView } from 'react-native';
import { MenuListItem } from '../../components/molecules/MenuListItem';
import type {
  BankDetails,
  FundsSubView,
  UserProfile,
  WalletTransaction,
} from '../../types/matka';
import { AddFundForm } from './AddFundForm';
import { FundHistoryView } from './FundHistoryView';
import { PaymentDetailsForm } from './PaymentDetailsForm';
import { styles } from './styles';
import { WithdrawForm, type WithdrawMethod } from './WithdrawForm';

interface FundsScreenProps {
  profile: UserProfile;
  balanceRupees: number;
  transactions: WalletTransaction[];
  bankDetails: BankDetails;
  subView: FundsSubView;
  withdrawTerms?: readonly string[];
  minDepositRupees?: number;
  minWithdrawRupees?: number;
  maxWithdrawRupees?: number;
  onSubViewChange: (view: FundsSubView) => void;
  onAddFund: (amount: number) => Promise<void>;
  onWithdrawFund: (amount: number, method: WithdrawMethod) => Promise<void> | void;
  onSaveBankDetails: (details: BankDetails) => Promise<void> | void;
  onSupportPress: () => void;
  supportPhoneDisplay?: string;
  live?: boolean;
  withdrawEnabled?: boolean;
  upiWithdrawEnabled?: boolean;
  whatsappEnabled?: boolean;
}

interface FundsMenuItem {
  title: string;
  subtitle: string;
  icon: string;
  destination: Exclude<FundsSubView, 'menu'>;
}

const MENU_ITEMS: FundsMenuItem[] = [
  {
    title: 'Add Fund',
    subtitle: 'You can add fund to your wallet',
    icon: 'cash-plus',
    destination: 'addFund',
  },
  {
    title: 'Withdraw Fund',
    subtitle: 'You can withdraw winnings',
    icon: 'cash-minus',
    destination: 'withdraw',
  },
  {
    title: 'Add Bank Details',
    subtitle: 'You can add your bank details for withdrawals',
    icon: 'bank',
    destination: 'bank',
  },
  {
    title: 'Add UPI Details',
    subtitle: 'You can add your UPI details for withdrawals',
    icon: 'qrcode',
    destination: 'upi',
  },
  {
    title: 'Fund Deposit History',
    subtitle: 'You can see history of your deposit',
    icon: 'text-box-plus-outline',
    destination: 'depositHistory',
  },
  {
    title: 'Fund Withdraw History',
    subtitle: 'You can see history of your fund withdrawals',
    icon: 'file-clock-outline',
    destination: 'withdrawHistory',
  },
];

export const FundsScreen: React.FC<FundsScreenProps> = ({
  profile,
  balanceRupees,
  transactions,
  bankDetails,
  subView,
  withdrawTerms,
  minDepositRupees,
  minWithdrawRupees,
  maxWithdrawRupees,
  onSubViewChange,
  onAddFund,
  onWithdrawFund,
  onSaveBankDetails,
  onSupportPress,
  supportPhoneDisplay,
  live = false,
  withdrawEnabled = true,
  upiWithdrawEnabled = true,
  whatsappEnabled = true,
}) => {
  const depositTransactions = useMemo(
    () => transactions.filter(t => t.type === 'deposit'),
    [transactions],
  );
  const withdrawTransactions = useMemo(
    () => transactions.filter(t => t.type === 'withdraw'),
    [transactions],
  );
  const visibleMenuItems = useMemo(
    () =>
      withdrawEnabled
        ? MENU_ITEMS
        : MENU_ITEMS.filter(item => item.destination !== 'withdraw'),
    [withdrawEnabled],
  );

  switch (subView) {
    case 'addFund':
      return (
        <AddFundForm
          profile={profile}
          balanceRupees={balanceRupees}
          minDepositRupees={minDepositRupees}
          onSubmit={async amount => {
            await onAddFund(amount);
            if (!live) onSubViewChange('menu');
          }}
        />
      );
    case 'withdraw':
      if (!withdrawEnabled) {
        return (
          <ScrollView
            style={styles.container}
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}>
            {visibleMenuItems.map(({ destination, ...item }) => (
              <MenuListItem
                key={destination}
                {...item}
                onPress={() => onSubViewChange(destination)}
              />
            ))}
          </ScrollView>
        );
      }
      return (
        <WithdrawForm
          profile={profile}
          balanceRupees={balanceRupees}
          bankDetails={bankDetails}
          withdrawTerms={withdrawTerms}
          minWithdrawRupees={minWithdrawRupees}
          maxWithdrawRupees={maxWithdrawRupees}
          onSupportPress={onSupportPress}
          supportPhoneDisplay={supportPhoneDisplay}
          upiWithdrawEnabled={upiWithdrawEnabled}
          whatsappEnabled={whatsappEnabled}
          onDecline={() => onSubViewChange('menu')}
          onSubmit={async (amount, method) => {
            await onWithdrawFund(amount, method);
            onSubViewChange('menu');
          }}
        />
      );
    case 'bank':
    case 'upi':
      return (
        <PaymentDetailsForm
          key={subView}
          kind={subView}
          bankDetails={bankDetails}
          onSave={async details => {
            await onSaveBankDetails(details);
            onSubViewChange('menu');
          }}
        />
      );
    case 'depositHistory':
      return (
        <FundHistoryView
          transactions={depositTransactions}
          emptyText="No deposits found"
        />
      );
    case 'withdrawHistory':
      return (
        <FundHistoryView
          transactions={withdrawTransactions}
          emptyText="No withdrawals found"
        />
      );
    default:
      return (
        <ScrollView
          style={styles.container}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}>
          {visibleMenuItems.map(({ destination, ...item }) => (
            <MenuListItem
              key={destination}
              {...item}
              onPress={() => onSubViewChange(destination)}
            />
          ))}
        </ScrollView>
      );
  }
};
