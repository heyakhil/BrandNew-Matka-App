import React from 'react';
import { StyleSheet, View } from 'react-native';
import { IconButton, Surface, Text } from 'react-native-paper';
import { stakeForItem } from '../../services/bets';
import { APP_COLORS } from '../../theme/paperTheme';
import type { SubmittedBidItem } from '../../types/matka';
import { formatRupees } from '../../utils/matkaHelpers';

interface BidTableProps {
  bids: readonly SubmittedBidItem[];
  onRemoveBid: (index: number) => void;
}

function formatBidDigit(bid: SubmittedBidItem): string {
  if (bid.slipKind === 'halfSangam') {
    const [panna, ank] = bid.number.split('-');
    return bid.halfVariant === 'openAnkClosePanna'
      ? `Open ${ank}\nClose ${panna}`
      : `Open ${panna}\nClose ${ank}`;
  }
  return bid.number;
}

function formatBidGameType(bid: SubmittedBidItem): string {
  const sideText =
    bid.slipKind === 'halfSangam' ? 'FULL' : bid.side.toUpperCase();
  return `${bid.gameName} (${sideText})`;
}

export const BidTable: React.FC<BidTableProps> = ({ bids, onRemoveBid }) => {
  return (
    <Surface style={styles.card} elevation={1}>
      <View style={styles.headerRow}>
        <Text style={[styles.headerText, styles.colDigit]}>Digit</Text>
        <Text style={[styles.headerText, styles.colAmount]}>Amount</Text>
        <Text style={[styles.headerText, styles.colGameType]}>Game Type</Text>
        <Text style={[styles.headerText, styles.colAction]}>Action</Text>
      </View>

      {bids.length === 0 ? (
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyText}>No bids added yet</Text>
        </View>
      ) : (
        bids.map((bid, idx) => {
          const isLast = idx === bids.length - 1;
          return (
            <View
              key={`${bid.number}-${bid.side}-${bid.slipKind ?? ''}-${idx}`}
              style={[styles.dataRow, !isLast && styles.dataRowDivider]}>
              <Text style={[styles.digitText, styles.colDigit]}>
                {formatBidDigit(bid)}
              </Text>
              <Text style={[styles.amountText, styles.colAmount]}>
                {formatRupees(stakeForItem(bid))}
              </Text>
              <Text style={[styles.gameTypeText, styles.colGameType]}>
                {formatBidGameType(bid)}
              </Text>
              <View style={[styles.actionCell, styles.colAction]}>
                <IconButton
                  icon="delete-outline"
                  iconColor={APP_COLORS.danger}
                  size={20}
                  style={styles.deleteBtn}
                  accessibilityLabel={`Remove bid ${bid.number}`}
                  onPress={() => onRemoveBid(idx)}
                />
              </View>
            </View>
          );
        })
      )}
    </Surface>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: APP_COLORS.secondary,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
    overflow: 'hidden',
    marginBottom: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: APP_COLORS.secondaryElevated,
    borderBottomWidth: 1,
    borderBottomColor: APP_COLORS.border,
    paddingVertical: 12,
    paddingHorizontal: 10,
  },
  headerText: {
    color: APP_COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
  dataRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  dataRowDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: APP_COLORS.border,
  },
  colDigit: {
    flex: 1.15,
  },
  colAmount: {
    flex: 0.9,
  },
  colGameType: {
    flex: 1.25,
  },
  colAction: {
    flex: 0.7,
  },
  digitText: {
    color: APP_COLORS.textPrimary,
    fontSize: 13.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  amountText: {
    color: '#D97706',
    fontSize: 13.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  gameTypeText: {
    color: APP_COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  actionCell: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtn: {
    margin: 0,
  },
  emptyWrap: {
    paddingVertical: 22,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    color: APP_COLORS.textSecondary,
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'center',
  },
});
