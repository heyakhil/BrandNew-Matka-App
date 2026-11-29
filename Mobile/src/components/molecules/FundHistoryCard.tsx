import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, Text } from 'react-native-paper';
import { APP_COLORS } from '../../theme/paperTheme';
import type { WalletTransaction } from '../../types/matka';
import { formatRupees } from '../../utils/matkaHelpers';

interface FundHistoryCardProps {
  transaction: WalletTransaction;
}

interface StatusPresentation {
  label: string;
  icon: string;
  color: string;
  badgeBackground: string;
}

function getStatusPresentation(
  status: WalletTransaction['status'],
): StatusPresentation {
  switch (status) {
    case 'Completed':
      return {
        label: 'Success',
        icon: 'check',
        color: APP_COLORS.success,
        badgeBackground: APP_COLORS.successMuted,
      };
    case 'Pending':
      return {
        label: 'Pending',
        icon: 'clock-outline',
        color: '#D97706',
        badgeBackground: APP_COLORS.accentMuted,
      };
    case 'Rejected':
      return {
        label: 'Rejected',
        icon: 'close',
        color: APP_COLORS.danger,
        badgeBackground: APP_COLORS.dangerMuted,
      };
  }
}

function resolveTransactionId(transaction: WalletTransaction): string {
  const raw = (transaction.transactionId ?? transaction.id).replace(/^wd-/, '').trim();
  return raw.length > 14 ? raw.slice(-12) : raw;
}

function resolveMode(transaction: WalletTransaction): string {
  if (transaction.mode?.trim()) {
    return transaction.mode.trim();
  }
  const title = transaction.title.toLowerCase();
  if (title.includes('upi')) return 'Upi';
  if (title.includes('bank')) return 'Bank';
  if (title.includes('pay0') || title.includes('gateway')) return 'Online';
  if (title.includes('admin')) return 'Admin';
  if (title.includes('bonus')) return 'Bonus';
  return transaction.type === 'withdraw' ? 'Upi' : 'Wallet';
}

export const FundHistoryCard: React.FC<FundHistoryCardProps> = ({
  transaction,
}) => {
  const statusMeta = getStatusPresentation(transaction.status);
  const isDeposit = transaction.type === 'deposit';

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <Text style={styles.timestamp} numberOfLines={1}>
          {transaction.timestamp}
        </Text>
        <View style={styles.statusWrap}>
          <View
            style={[
              styles.statusBadge,
              { backgroundColor: statusMeta.badgeBackground },
            ]}>
            <Icon source={statusMeta.icon} size={14} color={statusMeta.color} />
          </View>
          <Text style={[styles.statusText, { color: statusMeta.color }]}>
            {statusMeta.label}
          </Text>
        </View>
      </View>

      <View style={styles.middleRow}>
        <View style={styles.col}>
          <Text style={styles.amount} numberOfLines={1}>
            {formatRupees(transaction.amountRupees)}
          </Text>
        </View>
        <View style={styles.col}>
          <Text style={styles.fieldLabel}>Transaction ID</Text>
          <Text style={styles.fieldValue} numberOfLines={1}>
            {resolveTransactionId(transaction)}
          </Text>
        </View>
      </View>

      <View style={styles.bottomRow}>
        <View style={styles.col}>
          <Text style={styles.fieldLabel}>Request Type</Text>
          <Text style={styles.fieldValue}>{isDeposit ? 'Credit' : 'Debit'}</Text>
        </View>
        <View style={styles.col}>
          <Text style={styles.fieldLabel}>
            {isDeposit ? 'Deposit Mode' : 'Withdraw Mode'}
          </Text>
          <Text style={styles.fieldValue}>{resolveMode(transaction)}</Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: APP_COLORS.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 10,
    elevation: 2,
    shadowColor: APP_COLORS.dark,
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8,
  },
  timestamp: {
    flex: 1,
    color: '#B57D4A',
    fontSize: 12.5,
    fontWeight: '500',
  },
  statusWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  middleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: APP_COLORS.border,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 10,
  },
  col: {
    flex: 1,
    paddingRight: 8,
  },
  amount: {
    color: APP_COLORS.accent,
    fontSize: 18,
    fontWeight: '800',
  },
  fieldLabel: {
    color: APP_COLORS.textSecondary,
    fontSize: 12.5,
    fontWeight: '500',
  },
  fieldValue: {
    color: APP_COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
  },
});
