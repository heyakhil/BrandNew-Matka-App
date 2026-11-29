import React from 'react';
import { StyleSheet, View } from 'react-native';
import { GradientButton } from '../atoms/GradientButton';
import { IconCircle } from '../atoms/IconCircle';
import { APP_COLORS } from '../../theme/paperTheme';

interface QuickActionGridProps {
  onAddFunds: () => void;
  onWithdraw: () => void;
  onInvite: () => void;
  withdrawEnabled?: boolean;
}

interface QuickAction {
  label: string;
  icon: string;
  onPress: () => void;
}

export const QuickActionGrid: React.FC<QuickActionGridProps> = ({
  onAddFunds,
  onWithdraw,
  onInvite,
  withdrawEnabled = true,
}) => {
  const actions: QuickAction[] = [
    { label: 'Add Funds', icon: 'bank', onPress: onAddFunds },
    ...(withdrawEnabled
      ? [{ label: 'Withdrawal', icon: 'cash-multiple', onPress: onWithdraw }]
      : []),
    { label: 'Invite', icon: 'account-cash', onPress: onInvite },
  ];

  return (
    <View style={styles.grid}>
      {actions.map(action => (
        <GradientButton
          key={action.label}
          label={action.label}
          onPress={action.onPress}
          height={42}
          fontSize={13}
          contentPadding={6}
          expandLeadingContent={action.label === 'Invite'}
          style={styles.action}
          leading={
            <IconCircle
              icon={action.icon}
              size={30}
              backgroundColor={APP_COLORS.white}
              iconColor={APP_COLORS.gradientStart}
              borderColor={APP_COLORS.gradientStart}
            />
          }
        />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    justifyContent: 'center',
    columnGap: 6,
    paddingHorizontal: 8,
    paddingTop: 8,
  },
  action: {
    flex: 1,
    minWidth: 0,
  },
});
