import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { GradientButton } from '../../components/atoms/GradientButton';
import { PillInput } from '../../components/molecules/PillInput';
import { notifyError, notifyWarning } from '../../services/flashMessage';
import type { BankDetails } from '../../types/matka';
import { styles } from './styles';

interface PaymentDetailsFormProps {
  kind: 'bank' | 'upi';
  bankDetails: BankDetails;
  onSave: (details: BankDetails) => Promise<void> | void;
}

export const PaymentDetailsForm: React.FC<PaymentDetailsFormProps> = ({
  kind,
  bankDetails,
  onSave,
}) => {
  const [accountNumber, setAccountNumber] = useState(bankDetails.accountNumber);
  const [accountHolder, setAccountHolder] = useState(bankDetails.accountHolder);
  const [bankName, setBankName] = useState(bankDetails.bankName);
  const [ifscCode, setIfscCode] = useState(bankDetails.ifscCode);
  const [upiName, setUpiName] = useState(bankDetails.upiName ?? '');
  const [upiId, setUpiId] = useState(bankDetails.upiId);
  const [saving, setSaving] = useState(false);

  const handleSave = async (): Promise<void> => {
    if (saving) return;
    if (kind === 'bank') {
      if (!accountHolder.trim() || !accountNumber.trim() || !ifscCode.trim()) {
        notifyWarning('Enter account name, account number and IFSC code.');
        return;
      }
      setSaving(true);
      try {
        await onSave({
          ...bankDetails,
          accountHolder: accountHolder.trim(),
          bankName: bankName.trim(),
          accountNumber: accountNumber.trim(),
          ifscCode: ifscCode.trim().toUpperCase(),
        });
      } catch (err) {
        notifyError(err instanceof Error ? err.message : 'Unable to save bank details.');
      } finally {
        setSaving(false);
      }
      return;
    }
    if (!upiName.trim()) {
      notifyWarning('Enter your name.');
      return;
    }
    if (!/^[\w.-]{2,}@[A-Za-z]{2,}$/.test(upiId.trim())) {
      notifyWarning('Enter a valid UPI ID (e.g. name@bank).');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        ...bankDetails,
        upiName: upiName.trim(),
        upiId: upiId.trim(),
      });
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Unable to save UPI details.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <View style={styles.fields}>
          {kind === 'bank' ? (
            <>
              <PillInput
                value={accountNumber}
                onChangeText={value => {
                  setAccountNumber(value.replace(/\D/g, ''));
                }}
                icon="bank"
                placeholder="Enter account number"
              />
              <PillInput
                value={accountHolder}
                onChangeText={setAccountHolder}
                icon="account-outline"
                placeholder="Enter account name"
                keyboardType="default"
              />
              <PillInput
                value={bankName}
                onChangeText={setBankName}
                icon="domain"
                placeholder="Enter bank name"
                keyboardType="default"
              />
              <PillInput
                value={ifscCode}
                onChangeText={setIfscCode}
                icon="key-outline"
                placeholder="Enter bank IFSC code"
                keyboardType="default"
                autoCapitalize="characters"
              />
            </>
          ) : (
            <>
              <PillInput
                value={upiName}
                onChangeText={setUpiName}
                icon="account-outline"
                placeholder="Enter name"
                keyboardType="default"
              />
              <PillInput
                value={upiId}
                onChangeText={setUpiId}
                icon="qrcode"
                placeholder="Enter UPI ID"
                keyboardType="default"
              />
            </>
          )}
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <GradientButton
          label={kind === 'bank' ? 'UPDATE BANK' : 'UPDATE UPI'}
          onPress={() => {
            handleSave().catch(() => {});
          }}
          disabled={saving}
          height={50}
        />
      </View>
    </View>
  );
};
