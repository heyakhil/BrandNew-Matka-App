import React, { useEffect, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { GradientButton } from '../../components/atoms/GradientButton';
import { FundHistoryCard } from '../../components/molecules/FundHistoryCard';
import { APP_COLORS } from '../../theme/paperTheme';
import type { WalletTransaction } from '../../types/matka';

interface FundHistoryViewProps {
  transactions: WalletTransaction[];
  emptyText: string;
}

const PAGE_SIZE = 10;

export const FundHistoryView: React.FC<FundHistoryViewProps> = ({
  transactions,
  emptyText,
}) => {
  const [page, setPage] = useState(0);
  const totalPages = Math.max(1, Math.ceil(transactions.length / PAGE_SIZE));

  useEffect(() => {
    setPage(prev => Math.min(prev, totalPages - 1));
  }, [totalPages]);

  const safePage = Math.min(page, totalPages - 1);
  const pageItems = transactions.slice(
    safePage * PAGE_SIZE,
    (safePage + 1) * PAGE_SIZE,
  );

  return (
    <View style={styles.container}>
      <FlatList
        data={pageItems}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={<Text style={styles.empty}>{emptyText}</Text>}
        renderItem={({ item }) => <FundHistoryCard transaction={item} />}
      />

      <View style={styles.pagination}>
        <GradientButton
          label="PREVIOUS"
          fontSize={13}
          disabled={safePage === 0}
          onPress={() => setPage(prev => Math.max(0, prev - 1))}
          style={styles.pageButton}
        />
        <View style={styles.pageCounter}>
          <Text style={styles.pageText}>
            ({safePage + 1}/{totalPages})
          </Text>
        </View>
        <GradientButton
          label="NEXT"
          fontSize={13}
          disabled={safePage >= totalPages - 1}
          onPress={() => setPage(prev => Math.min(totalPages - 1, prev + 1))}
          style={styles.pageButton}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: APP_COLORS.primaryBackground,
  },
  list: {
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 12,
  },
  empty: {
    color: APP_COLORS.textSecondary,
    fontSize: 14,
    textAlign: 'center',
    marginTop: 40,
  },
  pagination: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  pageButton: {
    flex: 1,
  },
  pageCounter: {
    flex: 1,
    height: 48,
    backgroundColor: APP_COLORS.white,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageText: {
    color: APP_COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
});
