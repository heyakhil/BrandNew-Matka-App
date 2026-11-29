import React, { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Button, Surface, Text, TextInput } from 'react-native-paper';
import { FormInput } from '../../components/molecules/FormInput';
import { notifyError, notifyWarning } from '../../services/flashMessage';
import { APP_COLORS } from '../../theme/paperTheme';

interface ChangePasswordScreenProps {
  onSuccess: () => void;
  onSubmit?: (currentPassword: string, newPassword: string) => Promise<void>;
}

export const ChangePasswordScreen: React.FC<ChangePasswordScreenProps> = ({
  onSuccess,
  onSubmit,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [hidePassword, setHidePassword] = useState(true);

  const handleSubmit = async (): Promise<void> => {
    if (!currentPassword.trim()) {
      notifyWarning('Enter your current password.');
      return;
    }
    if (password.length < 8) {
      notifyWarning('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      notifyWarning('Passwords do not match.');
      return;
    }
    try {
      if (onSubmit) await onSubmit(currentPassword, password);
      setCurrentPassword('');
      setPassword('');
      setConfirmPassword('');
      onSuccess();
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Unable to change password.');
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}>
      <Surface style={styles.logoBadge} elevation={2}>
        <Text variant="headlineMedium" style={styles.logoPrimary}>
          RC
        </Text>
      </Surface>
      <Text variant="titleMedium" style={styles.brandSub}>
        RoyalClubMatka Security
      </Text>

      <FormInput
        label="Current Password"
        value={currentPassword}
        onChangeText={setCurrentPassword}
        secureTextEntry
        containerStyle={styles.input}
      />

      <FormInput
        label="New Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry={hidePassword}
        right={
          <TextInput.Icon
            icon={hidePassword ? 'eye-off-outline' : 'eye-outline'}
            onPress={() => setHidePassword(prev => !prev)}
          />
        }
        containerStyle={styles.input}
      />

      <FormInput
        label="Confirm Password"
        value={confirmPassword}
        onChangeText={setConfirmPassword}
        secureTextEntry={hidePassword}
        containerStyle={styles.input}
      />

      <Button
        mode="contained"
        onPress={() => {
          handleSubmit().catch(() => {});
        }}
        buttonColor={APP_COLORS.accent}
        textColor={APP_COLORS.onAccent}
        style={styles.submitBtn}
        labelStyle={styles.submitLabel}>
        Change Password
      </Button>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: APP_COLORS.primaryBackground,
  },
  content: {
    padding: 20,
    paddingTop: 28,
  },
  logoBadge: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: APP_COLORS.secondary,
    borderWidth: 2,
    borderColor: APP_COLORS.accent,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  logoPrimary: {
    color: APP_COLORS.accent,
    fontWeight: '900',
  },
  brandSub: {
    color: APP_COLORS.textSecondary,
    textAlign: 'center',
    marginBottom: 28,
    fontWeight: '700',
  },
  input: {
    marginBottom: 14,
  },
  submitBtn: {
    borderRadius: 12,
    marginTop: 12,
    paddingVertical: 4,
  },
  submitLabel: {
    fontWeight: '800',
    fontSize: 15,
  },
});
