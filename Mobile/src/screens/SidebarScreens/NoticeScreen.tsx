import React, { useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet } from 'react-native';
import { RichHtmlText } from '../../components/molecules/RichHtmlText';
import { fetchAppSettings } from '../../services/api';
import { notifyError } from '../../services/flashMessage';
import { APP_COLORS } from '../../theme/paperTheme';

const DEFAULT_NOTICE_BOARD_HTML = [
  `<h3 style="text-align: center">Withdraw Information</h3>`,
  `<p>Withdraw Information<br>👍 If Users Entered Wrong Bank Details We Are Not Responsible<br>👍 Before Requesting Withdraw Re-check Your Bank Details<br>👍 After Withdraw Request If There is No Valid Wallet Balance The Request Will Be Auto Declined.</p>`,
  `<p>Unfair - Bets<br>If Admin Found Any Unfair-bets, Blocking Of Digits, Canning Or Match Fix Bets. Admin Has All Rights To Take Necessary Actions To Block The User.</p>`,
  `<p>Cheating - Bets<br>If Admin Found Any Cheating, Hacking Phishing. Admin Has All Rights To Take Necessary Actions To Block The User.</p>`,
  `<h2><strong>BID LIMIT 👇</strong></h2>`,
  `<h3><strong>minimum all bid 5</strong></h3>`,
  `<h3><strong>maximum ank bid 5000</strong></h3>`,
  `<h3><strong>maximum Jodi panel bid 1500</strong></h3>`,
].join('');

interface NoticeScreenProps {
  noticeBoardHtml?: string;
}

export const NoticeScreen: React.FC<NoticeScreenProps> = ({
  noticeBoardHtml,
}) => {
  const [contentHtml, setContentHtml] = useState<string>(
    noticeBoardHtml?.trim() || DEFAULT_NOTICE_BOARD_HTML,
  );
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (noticeBoardHtml?.trim()) {
      setContentHtml(noticeBoardHtml.trim());
    }
  }, [noticeBoardHtml]);

  const loadNoticeBoard = async (notifyOnError = false): Promise<void> => {
    try {
      const settings = await fetchAppSettings();
      if (settings.noticeBoardHtml?.trim()) {
        setContentHtml(settings.noticeBoardHtml.trim());
      }
    } catch (error) {
      if (notifyOnError) {
        notifyError(
          error instanceof Error ? error.message : 'Unable to refresh notice board.',
        );
      }
    }
  };

  useEffect(() => {
    void loadNoticeBoard();
  }, []);

  const onRefresh = async (): Promise<void> => {
    setRefreshing(true);
    await loadNoticeBoard(true);
    setRefreshing(false);
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            onRefresh().catch(() => {});
          }}
        />
      }>
      <RichHtmlText html={contentHtml} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: APP_COLORS.primaryBackground,
  },
  content: {
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 32,
  },
});
