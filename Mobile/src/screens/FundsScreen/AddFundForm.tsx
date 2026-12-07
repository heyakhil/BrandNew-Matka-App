import React, { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { GradientButton } from '../../components/atoms/GradientButton';
import { AmountChips } from '../../components/molecules/AmountChips';
import { PillInput } from '../../components/molecules/PillInput';
import { WalletInfoCard } from '../../components/molecules/WalletInfoCard';
import { MIN_DEPOSIT_RUPEES, QUICK_ADD_AMOUNTS } from '../../constants/funds';
import { notifyError, notifyWarning } from '../../services/flashMessage';
import type { UserProfile } from '../../types/matka';
import { styles } from './styles';

interface AddFundFormProps {
  profile: UserProfile;
  balanceRupees: number;
  minDepositRupees?: number;
  onSubmit: (amount: number) => Promise<void>;
}

export const AddFundForm: React.FC<AddFundFormProps> = ({
  profile,
  balanceRupees,
  minDepositRupees = MIN_DEPOSIT_RUPEES,
  onSubmit,
}) => {
  const [amountText, setAmountText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const minimumDepositRupees =
    minDepositRupees > 0 ? minDepositRupees : MIN_DEPOSIT_RUPEES;
  const quickAmounts = useMemo(() => {
    const filtered = QUICK_ADD_AMOUNTS.filter(
      amount => amount >= minimumDepositRupees,
    );
    return filtered.length > 0 ? filtered : [minimumDepositRupees];
  }, [minimumDepositRupees]);

  const handleChange = (value: string): void => {
    setAmountText(value.replace(/\D/g, ''));
  };

  const handleSubmit = async (): Promise<void> => {
    const amount = Number(amountText);
    if (!Number.isInteger(amount) || amount < minimumDepositRupees) {
      notifyWarning(`Minimum amount is ₹${minimumDepositRupees}.`);
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit(amount);
      setAmountText('');
    } catch (caught) {
      notifyError(
        caught instanceof Error
          ? caught.message
          : 'Unable to open the payment gateway.',
      );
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
        <Text style={styles.sectionTitle}>Add Fund</Text>
        <PillInput
          value={amountText}
          onChangeText={handleChange}
          placeholder={`Enter Amount (Min ₹${minimumDepositRupees})`}
          maxLength={7}
        />
        <AmountChips
          amounts={quickAmounts}
          onSelect={amount => handleChange(String(amount))}
        />
      </ScrollView>
      <View style={styles.footer}>
        <GradientButton
          label="ADD CASH"
          onPress={() => {
            handleSubmit().catch(() => {});
          }}
          height={50}
          loading={submitting}
        />
      </View>
    </View>
  );
};
