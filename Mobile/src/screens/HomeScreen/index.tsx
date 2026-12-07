import React, { useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { ContactLinksRow } from '../../components/molecules/ContactLinksRow';
import { MarketCard } from '../../components/molecules/MarketCard';
import { NoticeTicker } from '../../components/molecules/NoticeTicker';
import { PromoHeroBanner } from '../../components/molecules/PromoHeroBanner';
import { InfoModal } from '../../components/organisms/InfoModal';
import { QuickActionGrid } from '../../components/organisms/QuickActionGrid';
import { DEFAULT_NOTICE_TICKER } from '../../constants/funds';
import type { PromoBanner } from '../../types/banner';
import type { MarketItem } from '../../types/matka';
import { formatDisplayTime, formatMarketCloseTime, sortMarketsByOpenTime } from '../../utils/matkaHelpers';
import { styles } from './styles';

interface HomeScreenProps {
  markets: MarketItem[];
  banners?: readonly PromoBanner[];
  bannersLoading?: boolean;
  noticeMessage?: string;
  onPlaceBet: (market: MarketItem) => void;
  onOpenChart: (market: MarketItem) => void;
  onOpenRates: () => void;
  onAddFunds: () => void;
  onWithdraw: () => void;
  onInvite: () => void;
  onWhatsAppPress: () => void;
  onTelegramPress: () => void;
  whatsappDisplay?: string;
  telegramDisplay?: string;
  withdrawEnabled?: boolean;
  whatsappEnabled?: boolean;
  telegramEnabled?: boolean;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  markets,
  banners,
  bannersLoading = false,
  noticeMessage,
  onPlaceBet,
  onOpenChart,
  onOpenRates,
  onAddFunds,
  onWithdraw,
  onInvite,
  onWhatsAppPress,
  onTelegramPress,
  whatsappDisplay,
  telegramDisplay,
  withdrawEnabled = true,
  whatsappEnabled = true,
  telegramEnabled = true,
}) => {
  const [closedMarket, setClosedMarket] = useState<MarketItem | null>(null);
  const mainMarkets = useMemo(
    () => sortMarketsByOpenTime(markets.filter(m => m.category === 'main')),
    [markets],
  );

  return (
    <View style={styles.container}>
      <NoticeTicker message={noticeMessage?.trim() || DEFAULT_NOTICE_TICKER} />
      <PromoHeroBanner
        banners={banners}
        loading={bannersLoading}
        onRatesPress={onOpenRates}
      />
      <QuickActionGrid
        onAddFunds={onAddFunds}
        onWithdraw={onWithdraw}
        onInvite={onInvite}
        withdrawEnabled={withdrawEnabled}
      />
      <ContactLinksRow
        onWhatsAppPress={onWhatsAppPress}
        onTelegramPress={onTelegramPress}
        whatsappDisplay={whatsappDisplay}
        telegramDisplay={telegramDisplay}
        whatsappEnabled={whatsappEnabled}
        telegramEnabled={telegramEnabled}
      />
      <FlatList
        style={styles.marketList}
        data={mainMarkets}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <View style={styles.cards}>
            <MarketCard
              market={item}
              onPlaceBet={market => market.status === 'closed' ? setClosedMarket(market) : onPlaceBet(market)}
              onOpenChart={onOpenChart}
            />
          </View>
        )}
      />
      <InfoModal
        visible={closedMarket !== null}
        onDismiss={() => setClosedMarket(null)}
        title="Sorry!"
        subtitle="Bazar Is closed!"
        message={closedMarket?.name}
        rows={
          closedMarket
            ? [
                {
                  label: 'Open Result Time :',
                  value: formatDisplayTime(closedMarket.openTime),
                },
                {
                  label: 'Open Bid Last Time :',
                  value: formatDisplayTime(
                    closedMarket.openBidLastTime ?? closedMarket.openTime,
                  ),
                },
                {
                  label: 'Close Result Time :',
                  value: formatMarketCloseTime(closedMarket),
                },
                {
                  label: 'Close Bid Last Time :',
                  value: formatMarketCloseTime(
                    closedMarket,
                    closedMarket.closeBidLastTime ?? closedMarket.closeTime,
                  ),
                },
              ]
            : undefined
        }
      />
    </View>
  );
};
