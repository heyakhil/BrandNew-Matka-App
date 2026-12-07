import React, { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { GradientButton } from '../../components/atoms/GradientButton';
import { RadioOption } from '../../components/atoms/RadioOption';
import { PillInput } from '../../components/molecules/PillInput';
import { SupportCard } from '../../components/molecules/SupportCard';
import { WalletInfoCard } from '../../components/molecules/WalletInfoCard';
import { TermsDialog } from '../../components/organisms/TermsDialog';
import {
  MAX_WITHDRAW_RUPEES,
  MIN_WITHDRAW_RUPEES,
} from '../../constants/funds';
import { notifyError, notifyWarning } from '../../services/flashMessage';
import type { BankDetails, UserProfile } from '../../types/matka';
import { styles } from './styles';

export type WithdrawMethod = 'bank' | 'upi';

interface WithdrawFormProps {
  profile: UserProfile;
  balanceRupees: number;
  bankDetails: BankDetails;
  withdrawTerms?: readonly string[];
  minWithdrawRupees?: number;
  maxWithdrawRupees?: number;
  onSubmit: (amount: number, method: WithdrawMethod) => Promise<void> | void;
  onDecline: () => void;
  onSupportPress: () => void;
  supportPhoneDisplay?: string;
  upiWithdrawEnabled?: boolean;
  whatsappEnabled?: boolean;
}

export const WithdrawForm: React.FC<WithdrawFormProps> = ({
  profile,
  balanceRupees,
  bankDetails,
  withdrawTerms,
  minWithdrawRupees = MIN_WITHDRAW_RUPEES,
  maxWithdrawRupees = MAX_WITHDRAW_RUPEES,
  onSubmit,
  onDecline,
  onSupportPress,
  supportPhoneDisplay,
  upiWithdrawEnabled = true,
  whatsappEnabled = true,
}) => {
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [amountText, setAmountText] = useState('');
  const [method, setMethod] = useState<WithdrawMethod | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const minimumWithdrawRupees =
    minWithdrawRupees > 0 ? minWithdrawRupees : MIN_WITHDRAW_RUPEES;
  const maximumWithdrawRupees = Math.max(
    minimumWithdrawRupees,
    maxWithdrawRupees > 0 ? maxWithdrawRupees : MAX_WITHDRAW_RUPEES,
  );

  useEffect(() => {
    if (!upiWithdrawEnabled && method === 'upi') {
      setMethod(null);
    }
  }, [upiWithdrawEnabled, method]);

  const methodOptions: WithdrawMethod[] = upiWithdrawEnabled
    ? ['bank', 'upi']
    : ['bank'];

  const validate = (amount: number): string | null => {
    if (!Number.isInteger(amount) || amount < minimumWithdrawRupees) {
      return `Minimum withdrawal amount is ₹${minimumWithdrawRupees}.`;
    }
    if (amount > maximumWithdrawRupees) {
      return `Maximum withdrawal amount is ₹${maximumWithdrawRupees}.`;
    }
    if (amount > balanceRupees) {
      return 'Insufficient wallet balance.';
    }
    if (!method) {
      return upiWithdrawEnabled ? 'Select Bank or UPI.' : 'Select Bank.';
    }
    if (method === 'upi' && !upiWithdrawEnabled) {
      return 'UPI withdrawal is currently disabled.';
    }
    const hasDetails =
      method === 'bank'
        ? bankDetails.accountNumber.trim() !== ''
        : bankDetails.upiId.trim() !== '';
    return hasDetails ? null : `Add your ${method === 'bank' ? 'bank' : 'UPI'} details first.`;
  };

  const handleSubmit = async (): Promise<void> => {
    if (submitting) return;
    const validationError = validate(Number(amountText));
    if (validationError || !method) {
      notifyWarning(
        validationError ?? (upiWithdrawEnabled ? 'Select Bank or UPI.' : 'Select Bank.'),
      );
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit(Number(amountText), method);
      setAmountText('');
      setMethod(null);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Unable to submit withdrawal request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <WalletInfoCard
          name={profile.name}
          phone={profile.phone}
          balanceRupees={balanceRupees}
        />
        {whatsappEnabled ? (
          <SupportCard onPress={onSupportPress} phoneDisplay={supportPhoneDisplay} />
        ) : null}
        <Text style={styles.sectionTitle}>Withdraw Fund</Text>
        <PillInput
          value={amountText}
          onChangeText={value => {
            setAmountText(value.replace(/\D/g, ''));
          }}
          placeholder={`Enter Amount (Min ₹${minimumWithdrawRupees})`}
          icon="cash-minus"
          maxLength={7}
        />
        <View style={styles.methods}>
          {methodOptions.map(option => (
            <RadioOption
              key={option}
              label={option === 'bank' ? 'Bank' : 'UPI'}
              selected={method === option}
              onPress={() => {
                setMethod(option);
              }}
            />
          ))}
        </View>
        <GradientButton
          label={submitting ? 'SENDING...' : 'SEND REQUEST'}
          onPress={() => {
            handleSubmit().catch(() => {});
          }}
          disabled={submitting}
          height={50}
        />
      </ScrollView>

      <TermsDialog
        visible={!termsAccepted}
        terms={withdrawTerms}
        onAccept={() => setTermsAccepted(true)}
        onDismiss={onDecline}
      />
    </View>
  );
};
