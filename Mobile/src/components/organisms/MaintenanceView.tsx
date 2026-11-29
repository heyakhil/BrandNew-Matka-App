import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Icon, Text } from 'react-native-paper';
import logo from '../../assets/logo/logo.png';
import { APP_COLORS } from '../../theme/paperTheme';
import { GradientButton } from '../atoms/GradientButton';

interface MaintenanceViewProps {
  checking?: boolean;
  onRetry: () => void;
}

export const MaintenanceView: React.FC<MaintenanceViewProps> = ({
  checking = false,
  onRetry,
}) => (
  <View style={styles.container}>
    <View style={styles.card}>
      <Image
        source={logo}
        accessibilityLabel="Royal Club logo"
        style={styles.logo}
      />
      <View style={styles.iconCircle}>
        <Icon source="wrench-clock" size={40} color={APP_COLORS.gradientStart} />
      </View>
      <Text style={styles.title}>Under Maintenance</Text>
      <Text style={styles.message}>
        We are currently performing scheduled maintenance to improve your
        experience. Please check back shortly.
      </Text>
      <GradientButton
        label={checking ? 'CHECKING...' : 'CHECK AGAIN'}
        onPress={onRetry}
        disabled={checking}
        height={48}
        style={styles.button}
      />
    </View>
  </View>
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: APP_COLORS.primaryBackground,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: APP_COLORS.secondary,
    borderRadius: 18,
    padding: 24,
    alignItems: 'center',
    elevation: 4,
    shadowColor: APP_COLORS.dark,
    shadowOpacity: 0.14,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  logo: {
    width: 72,
    height: 72,
    borderRadius: 36,
    marginBottom: 14,
  },
  iconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#F6EBF4',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    color: APP_COLORS.textPrimary,
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 8,
  },
  message: {
    color: APP_COLORS.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 20,
  },
  button: {
    width: '100%',
  },
});
