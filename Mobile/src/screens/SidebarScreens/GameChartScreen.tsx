import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { Button, Card, Icon, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fetchMarketChart, type MarketChartEntry } from '../../services/api';
import { APP_COLORS } from '../../theme/paperTheme';
import type { MarketItem } from '../../types/matka';
import { isRedJodiPair, sortMarketsByOpenTime } from '../../utils/matkaHelpers';

interface GameChartScreenProps {
  markets: MarketItem[];
  selectedChart: SelectedChart | null;
  onSelectChart: (chart: SelectedChart | null) => void;
}

export type ChartMode = 'Jodi' | 'Panel' | 'Panna';

export interface SelectedChart {
  market: MarketItem;
  mode: ChartMode;
}

export interface ChartWeekRow {
  range: string;
  days: [string, string, string, string, string, string, string];
}

interface ParsedPanelData {
  open: [string, string, string];
  jodi: string;
  close: [string, string, string];
  isPlaceholder: boolean;
  isRed: boolean;
}

function formatUtcDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function todayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseChartLine(
  result: string,
): { jodi: string; panel: string } | null {
  const trimmed = result.trim();
  const fullMatch = /^(\d{3})-(\d{2})-(\d{3})$/.exec(trimmed);
  if (fullMatch) {
    return {
      jodi: fullMatch[2],
      panel: `${fullMatch[1]}\n${fullMatch[2]}\n${fullMatch[3]}`,
    };
  }
  const openOnlyMatch = /^(\d{3})-(\d)$/.exec(trimmed);
  if (openOnlyMatch) {
    return {
      jodi: `${openOnlyMatch[2]}X`,
      panel: `${openOnlyMatch[1]}\n${openOnlyMatch[2]}X\n***`,
    };
  }
  return null;
}

export function buildChartWeeks(
  entries: readonly MarketChartEntry[],
  mode: 'Jodi' | 'Panel',
): ChartWeekRow[] {
  const fallbackCell = mode === 'Jodi' ? 'XX' : '***';
  const weeksMap = new Map<
    string,
    {
      monday: string;
      range: string;
      days: [string, string, string, string, string, string, string];
    }
  >();

  for (const entry of entries) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) continue;
    const parsed = parseChartLine(entry.result);
    if (!parsed) continue;

    const utcDate = new Date(`${entry.date}T00:00:00.000Z`);
    if (Number.isNaN(utcDate.getTime())) continue;

    // Map JS weekday (Sun=0..Sat=6) to chart column index (Mon=0..Sun=6).
    const dayIndex = (utcDate.getUTCDay() + 6) % 7;
    const mondayDate = new Date(utcDate);
    mondayDate.setUTCDate(utcDate.getUTCDate() - dayIndex);
    const sundayDate = new Date(mondayDate);
    sundayDate.setUTCDate(mondayDate.getUTCDate() + 6);

    const mondayStr = formatUtcDate(mondayDate);
    const sundayStr = formatUtcDate(sundayDate);
    let bucket = weeksMap.get(mondayStr);
    if (!bucket) {
      bucket = {
        monday: mondayStr,
        range: `${mondayStr}\nTo\n${sundayStr}`,
        days: [
          fallbackCell,
          fallbackCell,
          fallbackCell,
          fallbackCell,
          fallbackCell,
          fallbackCell,
          fallbackCell,
        ],
      };
      weeksMap.set(mondayStr, bucket);
    }
    bucket.days[dayIndex] = mode === 'Jodi' ? parsed.jodi : parsed.panel;
  }

  return Array.from(weeksMap.values())
    .sort((a, b) => a.monday.localeCompare(b.monday))
    .map(({ range, days }) => ({ range, days }));
}

function parsePanelValue(val: string): ParsedPanelData {
  const trimmed = val.trim();
  if (
    !trimmed ||
    trimmed === '***' ||
    trimmed === 'XX' ||
    trimmed.toLowerCase() === 'x' ||
    trimmed === '***\nXX\n***'
  ) {
    return {
      open: ['x', 'x', 'x'],
      jodi: 'xx',
      close: ['x', 'x', 'x'],
      isPlaceholder: true,
      isRed: true,
    };
  }

  const parts = trimmed.split(/[\n\- ]+/).map(p => p.trim());
  if (parts.length === 3 && parts[0].length === 3 && parts[1].length === 2) {
    const openDigits = parts[0].split('') as [string, string, string];
    const jodi = parts[1];
    const closeDigits = (
      parts[2] === '***' ? ['x', 'x', 'x'] : parts[2].split('')
    ) as [string, string, string];
    const isRed = parts[2] === '***' || isRedJodiPair(jodi);
    return {
      open: openDigits,
      jodi,
      close: closeDigits,
      isPlaceholder: false,
      isRed,
    };
  }

  return {
    open: ['x', 'x', 'x'],
    jodi: trimmed.length === 2 ? trimmed : 'xx',
    close: ['x', 'x', 'x'],
    isPlaceholder: true,
    isRed: true,
  };
}

const PanelCell: React.FC<{ value: string }> = ({ value }) => {
  const data = parsePanelValue(value);

  return (
    <View style={styles.panelBox}>
      <View style={styles.panelRow}>
        <Text style={[styles.panelDigit, data.isRed && styles.redText]}>
          {data.open[0]}
        </Text>
        <View style={styles.jodiSpacer} />
        <Text style={[styles.panelDigit, data.isRed && styles.redText]}>
          {data.close[0]}
        </Text>
      </View>

      <View style={styles.panelRow}>
        <Text style={[styles.panelDigit, data.isRed && styles.redText]}>
          {data.open[1]}
        </Text>
        <Text style={[styles.jodiCenterText, data.isRed && styles.redText]}>
          {data.jodi}
        </Text>
        <Text style={[styles.panelDigit, data.isRed && styles.redText]}>
          {data.close[1]}
        </Text>
      </View>

      <View style={styles.panelRow}>
        <Text style={[styles.panelDigit, data.isRed && styles.redText]}>
          {data.open[2]}
        </Text>
        <View style={styles.jodiSpacer} />
        <Text style={[styles.panelDigit, data.isRed && styles.redText]}>
          {data.close[2]}
        </Text>
      </View>
    </View>
  );
};

const JodiCell: React.FC<{ value: string }> = ({ value }) => {
  const isPlaceholder =
    value === 'XX' || value === 'xx' || value === '***' || value.endsWith('X');
  const isRed = isPlaceholder || isRedJodiPair(value);

  return (
    <View style={styles.jodiBox}>
      <Text style={[styles.jodiOnlyText, isRed && styles.redText]}>
        {value}
      </Text>
    </View>
  );
};

export const GameChartScreen: React.FC<GameChartScreenProps> = ({
  markets,
  selectedChart,
  onSelectChart: setSelectedChart,
}) => {
  const insets = useSafeAreaInsets();
  const [remoteEntries, setRemoteEntries] = useState<MarketChartEntry[] | null>(null);
  const [loadingChart, setLoadingChart] = useState(false);

  const selectedMarketId = selectedChart?.market.id;

  useEffect(() => {
    if (!selectedMarketId) {
      setRemoteEntries(null);
      setLoadingChart(false);
      return;
    }
    let active = true;
    setRemoteEntries(null);
    setLoadingChart(true);
    fetchMarketChart(selectedMarketId)
      .then(entries => {
        if (active) setRemoteEntries(entries);
      })
      .catch(() => {
        // Fallback to market.recentChart already present on the market object
      })
      .finally(() => {
        if (active) setLoadingChart(false);
      });
    return () => {
      active = false;
    };
  }, [selectedMarketId]);

  const mainMarkets = useMemo(
    () => sortMarketsByOpenTime(markets.filter(m => m.category === 'main')),
    [markets],
  );

  const mergedEntries = useMemo<MarketChartEntry[]>(() => {
    if (!selectedChart) return [];
    const byDate = new Map<string, MarketChartEntry>();
    for (const item of selectedChart.market.recentChart) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(item.date)) {
        byDate.set(item.date, item);
      }
    }
    if (remoteEntries) {
      for (const item of remoteEntries) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(item.date)) {
          byDate.set(item.date, item);
        }
      }
    }
    const today = todayIsoDate();
    if (!byDate.has(today) && parseChartLine(selectedChart.market.resultLine)) {
      byDate.set(today, { date: today, result: selectedChart.market.resultLine });
    }
    return Array.from(byDate.values());
  }, [selectedChart, remoteEntries]);

  if (selectedChart) {
    const isJodiMode = selectedChart.mode === 'Jodi';
    const rows = buildChartWeeks(mergedEntries, isJodiMode ? 'Jodi' : 'Panel');

    return (
      <View style={styles.detailContainer}>
        <View style={styles.detailHeader}>
          <TouchableOpacity
            style={styles.backCircleBtn}
            onPress={() => setSelectedChart(null)}
            activeOpacity={0.7}
            accessibilityLabel="Go back">
            <Icon source="chevron-left" size={26} color={APP_COLORS.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.detailTitle} numberOfLines={1}>
            {selectedChart.market.name.toUpperCase()} {isJodiMode ? 'Jodi' : 'Panel'} Chart
          </Text>
        </View>

        <View style={styles.modeTabsRow}>
          <TouchableOpacity
            activeOpacity={0.8}
            style={[styles.modeTab, isJodiMode && styles.modeTabActive]}
            onPress={() => setSelectedChart({ ...selectedChart, mode: 'Jodi' })}>
            <Text style={[styles.modeTabText, isJodiMode && styles.modeTabTextActive]}>
              Jodi Chart
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.8}
            style={[styles.modeTab, !isJodiMode && styles.modeTabActive]}
            onPress={() => setSelectedChart({ ...selectedChart, mode: 'Panel' })}>
            <Text style={[styles.modeTabText, !isJodiMode && styles.modeTabTextActive]}>
              Panel Chart
            </Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          style={styles.scrollArea}
          contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) }}>
          {loadingChart && rows.length === 0 ? (
            <View style={styles.emptyState}>
              <ActivityIndicator color={APP_COLORS.gradientStart} />
              <Text style={styles.emptyText}>Loading chart results…</Text>
            </View>
          ) : rows.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyText}>
                No chart results declared yet for {selectedChart.market.name}.
              </Text>
            </View>
          ) : (
            <View style={styles.tableWrapper}>
              <View style={styles.headerRow}>
                <View style={styles.headerDateCol}>
                  <Text style={styles.headerText}>Date</Text>
                </View>
                {['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].map(day => (
                  <View key={day} style={styles.headerDayCol}>
                    <Text style={styles.headerText}>{day}</Text>
                  </View>
                ))}
              </View>

              {rows.map(row => (
                <View key={row.range} style={styles.dataRow}>
                  <View style={styles.dateCol}>
                    <Text style={styles.rangeText}>{row.range}</Text>
                  </View>
                  {row.days.map((val, idx) => (
                    <View key={`${row.range}-${idx}`} style={styles.dayCol}>
                      {isJodiMode ? (
                        <JodiCell value={val} />
                      ) : (
                        <PanelCell value={val} />
                      )}
                    </View>
                  ))}
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={mainMarkets}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <Card style={styles.marketRowCard} mode="contained">
            <Card.Content style={styles.marketRow}>
              <Text variant="titleSmall" style={styles.marketName} numberOfLines={1}>
                {item.name}
              </Text>
              <View style={styles.btnGroup}>
                <Button
                  mode="contained"
                  compact
                  buttonColor={APP_COLORS.danger}
                  textColor={APP_COLORS.secondary}
                  onPress={() => setSelectedChart({ market: item, mode: 'Jodi' })}
                  style={styles.chartBtn}
                  labelStyle={styles.chartBtnLabel}>
                  Jodi
                </Button>
                <Button
                  mode="contained"
                  compact
                  buttonColor={APP_COLORS.accent}
                  textColor={APP_COLORS.secondary}
                  onPress={() => setSelectedChart({ market: item, mode: 'Panel' })}
                  style={styles.chartBtn}
                  labelStyle={styles.chartBtnLabel}>
                  Panel
                </Button>
              </View>
            </Card.Content>
          </Card>
        )}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: APP_COLORS.primaryBackground,
  },
  detailContainer: {
    flex: 1,
    backgroundColor: APP_COLORS.primaryBackground,
  },
  scrollArea: {
    flex: 1,
  },
  listContent: {
    padding: 14,
    paddingBottom: 24,
  },
  marketRowCard: {
    backgroundColor: APP_COLORS.secondary,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
    marginBottom: 10,
  },
  marketRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 10,
  },
  marketName: {
    flex: 1,
    color: '#111827',
    fontSize: 15.5,
    fontWeight: '800',
  },
  btnGroup: {
    flexDirection: 'row',
    gap: 8,
  },
  chartBtn: {
    borderRadius: 8,
    minWidth: 66,
  },
  chartBtnLabel: {
    fontWeight: '800',
    fontSize: 12,
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: APP_COLORS.primaryBackground,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: APP_COLORS.border,
  },
  backCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: APP_COLORS.border,
    backgroundColor: APP_COLORS.secondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailTitle: {
    flex: 1,
    color: APP_COLORS.textPrimary,
    fontWeight: '800',
    fontSize: 18,
    letterSpacing: 0.3,
  },
  modeTabsRow: {
    flexDirection: 'row',
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 10,
    backgroundColor: APP_COLORS.primaryBackground,
  },
  modeTab: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: APP_COLORS.secondary,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
  },
  modeTabActive: {
    backgroundColor: APP_COLORS.gradientStart,
    borderColor: APP_COLORS.gradientStart,
  },
  modeTabText: {
    fontSize: 13,
    fontWeight: '700',
    color: APP_COLORS.textPrimary,
  },
  modeTabTextActive: {
    color: APP_COLORS.white,
    fontWeight: '800',
  },
  emptyState: {
    paddingVertical: 48,
    paddingHorizontal: 24,
    alignItems: 'center',
    gap: 12,
  },
  emptyText: {
    color: APP_COLORS.textSecondary,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  tableWrapper: {
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderColor: APP_COLORS.border,
    backgroundColor: APP_COLORS.secondary,
    marginHorizontal: 4,
    marginBottom: 0,
    borderRadius: 8,
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    backgroundColor: APP_COLORS.gradientStart,
    borderBottomWidth: 1,
    borderBottomColor: APP_COLORS.border,
  },
  headerDateCol: {
    width: 68,
    borderRightWidth: 1,
    borderRightColor: 'rgba(255, 255, 255, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  headerDayCol: {
    flex: 1,
    borderRightWidth: 1,
    borderRightColor: 'rgba(255, 255, 255, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  headerText: {
    color: APP_COLORS.white,
    fontWeight: '800',
    fontSize: 11,
    textAlign: 'center',
  },
  dataRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: APP_COLORS.border,
    backgroundColor: APP_COLORS.secondary,
  },
  dateCol: {
    width: 68,
    borderRightWidth: 1,
    borderRightColor: APP_COLORS.border,
    backgroundColor: APP_COLORS.secondaryElevated,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  rangeText: {
    color: APP_COLORS.textPrimary,
    fontSize: 8.5,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 12,
  },
  dayCol: {
    flex: 1,
    minHeight: 48,
    borderRightWidth: 1,
    borderRightColor: APP_COLORS.border,
    backgroundColor: APP_COLORS.secondary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
    paddingHorizontal: 1,
  },
  panelBox: {
    width: '100%',
    paddingVertical: 2,
    paddingHorizontal: 1,
    justifyContent: 'space-between',
  },
  panelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 14,
  },
  panelDigit: {
    width: 10,
    fontSize: 10,
    fontWeight: '700',
    color: APP_COLORS.textPrimary,
    textAlign: 'center',
  },
  jodiCenterText: {
    flex: 1,
    fontSize: 10.5,
    fontWeight: '800',
    color: APP_COLORS.textPrimary,
    textAlign: 'center',
  },
  jodiSpacer: {
    flex: 1,
  },
  jodiBox: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  jodiOnlyText: {
    fontSize: 13,
    fontWeight: '800',
    color: APP_COLORS.textPrimary,
    textAlign: 'center',
  },
  redText: {
    color: APP_COLORS.danger,
  },
});
