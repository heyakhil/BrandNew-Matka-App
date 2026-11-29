import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {
  Icon,
  Text,
  TouchableRipple,
} from 'react-native-paper';
import { APP_COLORS } from '../../theme/paperTheme';
import type {
  SidebarScreenKey,
  TabKey,
  UserProfile,
} from '../../types/matka';

interface AppDrawerModalProps {
  visible: boolean;
  onDismiss: () => void;
  profile: UserProfile;
  onOpenScreen: (screen: SidebarScreenKey) => void;
  onTabPress: (tab: TabKey) => void;
  onShareApp: () => void;
  onLogoutPress: () => void;
  whatsappEnabled?: boolean;
}

interface SidebarOption {
  id: string;
  label: string;
  icon: string;
  action: () => void;
}

const DRAWER_GRADIENT: string[] = [APP_COLORS.primaryBackground, '#EFEFEF'];

export const AppDrawerModal: React.FC<AppDrawerModalProps> = ({
  visible,
  onDismiss,
  profile,
  onOpenScreen,
  onTabPress,
  onShareApp,
  onLogoutPress,
  whatsappEnabled = true,
}) => {
  const openAndClose = (cb: () => void): (() => void) => {
    return () => {
      onDismiss();
      cb();
    };
  };

  const options: SidebarOption[] = [
    { id: 'home', label: 'Home', icon: 'home-outline', action: openAndClose(() => onTabPress('home')) },
    { id: 'bids', label: 'My Bids', icon: 'gavel', action: openAndClose(() => onTabPress('allBids')) },
    { id: 'passbook', label: 'Passbook', icon: 'credit-card-outline', action: openAndClose(() => onTabPress('history')) },
    ...(whatsappEnabled
      ? [{ id: 'chat', label: 'Chat', icon: 'chat-outline', action: openAndClose(() => onTabPress('chat')) }]
      : []),
    { id: 'funds', label: 'Funds', icon: 'bank-outline', action: openAndClose(() => onTabPress('wallet')) },
    { id: 'notice', label: 'Notice Board / Rules', icon: 'alert-outline', action: openAndClose(() => onOpenScreen('notice')) },
    { id: 'rates', label: 'Game Rates', icon: 'star-four-points-outline', action: openAndClose(() => onOpenScreen('gameRates')) },
    { id: 'timing', label: 'Game Timing', icon: 'clock-outline', action: openAndClose(() => onOpenScreen('gameTiming')) },
    { id: 'charts', label: 'Charts', icon: 'chart-timeline-variant', action: openAndClose(() => onOpenScreen('gameChart')) },
    { id: 'password', label: 'Change Password', icon: 'lock-outline', action: openAndClose(() => onOpenScreen('changePassword')) },
    { id: 'share', label: 'Share Application', icon: 'share-outline', action: openAndClose(onShareApp) },
    { id: 'logout', label: 'Logout', icon: 'power', action: openAndClose(onLogoutPress) },
  ];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onDismiss}>
      <View style={styles.overlay}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close navigation drawer"
          style={[StyleSheet.absoluteFill, styles.backdrop]}
          onPress={onDismiss}
        />
        <View style={styles.modalContainer}>
          <LinearGradient colors={DRAWER_GRADIENT} style={styles.drawer}>
            <TouchableRipple
              onPress={openAndClose(() => onOpenScreen('profile'))}
              style={styles.profileCard}>
              <View style={styles.profileContent}>
                <View style={styles.avatar}>
                  <Icon source="account-outline" size={42} color={APP_COLORS.textPrimary} />
                </View>
                <View style={styles.profileText}>
                  <Text style={styles.userName} numberOfLines={1}>
                    {profile.name}
                  </Text>
                  <Text style={styles.phone}>{profile.phone}</Text>
                </View>
              </View>
            </TouchableRipple>

            <View style={styles.divider} />

            <ScrollView showsVerticalScrollIndicator={false}>
              {options.map(opt => (
                <TouchableRipple key={opt.id} onPress={opt.action} style={styles.row}>
                  <View style={styles.rowContent}>
                    <Icon source={opt.icon} size={24} color={APP_COLORS.textPrimary} />
                    <Text style={styles.rowLabel}>{opt.label}</Text>
                  </View>
                </TouchableRipple>
              ))}
            </ScrollView>
          </LinearGradient>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    flexDirection: 'row',
  },
  backdrop: {
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  modalContainer: {
    width: '72%',
    maxWidth: 300,
    height: '100%',
    overflow: 'hidden',
  },
  drawer: {
    flex: 1,
    paddingTop: 36,
  },
  profileCard: {
    marginHorizontal: 14,
    borderRadius: 18,
    backgroundColor: APP_COLORS.white,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.06)',
  },
  profileContent: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    gap: 12,
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 3,
    borderColor: APP_COLORS.primaryBackground,
    backgroundColor: '#F6F6F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileText: {
    flex: 1,
  },
  userName: {
    color: APP_COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '800',
  },
  phone: {
    color: APP_COLORS.textSecondary,
    fontSize: 13,
    marginTop: 2,
  },
  divider: {
    height: 1,
    marginHorizontal: 14,
    marginVertical: 12,
    backgroundColor: 'rgba(255,255,255,0.6)',
  },
  row: {
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  rowContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  rowLabel: {
    color: APP_COLORS.textSecondary,
    fontSize: 14,
  },
});
