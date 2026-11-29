import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, TextInput as RNTextInput, View } from 'react-native';
import {
  Button,
  Card,
  Icon,
  IconButton,
  Menu,
  Surface,
  Text,
  TouchableRipple,
} from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FormInput } from '../../components/molecules/FormInput';
import { BidTable } from '../../components/organisms/BidTable';
import { GAME_WIN_RATES } from '../../data/mockData';
import { notifyError, notifyWarning } from '../../services/flashMessage';
import { APP_COLORS } from '../../theme/paperTheme';
import type {
  MarketGameOption,
  MarketItem,
  SessionSide,
  SlipKind,
  SubmittedBidItem,
} from '../../types/matka';
import {
  ALL_RED_JODIS,
  formatRupees,
  getCyclePattiPannas,
  getDpMotorPannas,
  getJodiFamilyMembers,
  getPannaFamilyMembers,
  getPannasForAnk,
  getSdDpTpPannas,
  getSpMotorPannas,
  getTriplePannas,
  RED_CUT_JODIS,
  RED_TWIN_JODIS,
  validateGameInput,
} from '../../utils/matkaHelpers';
import { stakeForItem } from '../../services/bets';
import { styles } from './styles';

export type { SlipKind, SubmittedBidItem } from '../../types/matka';

interface PlayGameScreenProps {
  market: MarketItem;
  game: MarketGameOption;
  balanceRupees: number;
  onBack: () => void;
  onPlaceBets: (items: SubmittedBidItem[], requestId: string) => Promise<void>;
}

const SINGLE_DIGIT_ORDER = ['1', '6', '2', '7', '3', '8', '4', '9', '5', '0'];
const BULK_DIGIT_ORDER = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
const PANNA_BULK_DIGIT_ORDER = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const ALL_JODIS = Array.from({ length: 100 }, (_, i) => String(i).padStart(2, '0'));
const TRIPLE_PANNAS = getTriplePannas();

type RateKey = 'single' | 'jodi' | 'sp' | 'dp' | 'tp' | 'halfSangam' | 'fullSangam';

const ResetBidsButton: React.FC<{ onPress: () => void }> = ({ onPress }) => (
  <Button
    mode="contained-tonal"
    icon="refresh"
    onPress={onPress}
    buttonColor="#FEE2E2"
    textColor="#B91C1C"
    style={styles.resetBtn}
    contentStyle={styles.resetBtnContent}
    labelStyle={styles.resetBtnLabel}>
    Reset
  </Button>
);

export const PlayGameScreen: React.FC<PlayGameScreenProps> = ({
  market,
  game,
  balanceRupees,
  onBack,
  onPlaceBets,
}) => {
  const insets = useSafeAreaInsets();
  const isCloseOnly = market.status === 'close_running';
  const [side, setSide] = useState<SessionSide>(isCloseOnly ? 'close' : 'open');
  const [sideMenuOpen, setSideMenuOpen] = useState(false);

  const [digitAmounts, setDigitAmounts] = useState<Record<string, string>>({});
  const [primaryInput, setPrimaryInput] = useState('');
  const [secondaryInput, setSecondaryInput] = useState('');
  const [stakeText, setStakeText] = useState('10');
  const [oddEvenChoice, setOddEvenChoice] = useState<'ODD' | 'EVEN'>('ODD');
  const [halfVariant, setHalfVariant] = useState<'openPannaCloseAnk' | 'openAnkClosePanna'>('openPannaCloseAnk');
  const [sdtType, setSdtType] = useState<'sp' | 'dp' | 'tp'>('sp');
  const [addedBids, setAddedBids] = useState<SubmittedBidItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());
  const requestRef = useRef<{ signature: string; id: string } | null>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  const dateTimeLabel = useMemo(() => {
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = now.getFullYear();
    const hours24 = now.getHours();
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const period = hours24 >= 12 ? 'PM' : 'AM';
    const hours12 = String(hours24 % 12 || 12).padStart(2, '0');
    return `${dd}/${mm}/${yyyy} • ${hours12}:${minutes} ${period}`;
  }, [now]);

  const rateMap = useMemo<Record<RateKey, number>>(() => {
    const fallback = (code: 'SD' | 'JD' | 'SP' | 'DP' | 'TP' | 'HS' | 'FS', def: number): number =>
      GAME_WIN_RATES.find(r => r.code === code)?.rateMultiplier ?? def;
    const fromCard = (key: RateKey, code: 'SD' | 'JD' | 'SP' | 'DP' | 'TP' | 'HS' | 'FS', def: number): number => {
      const card = market.rateCard?.[key];
      return card ? card.numerator / card.denominator : fallback(code, def);
    };
    return {
      single: fromCard('single', 'SD', 9.5),
      jodi: fromCard('jodi', 'JD', 95),
      sp: fromCard('sp', 'SP', 140),
      dp: fromCard('dp', 'DP', 280),
      tp: fromCard('tp', 'TP', 700),
      halfSangam: fromCard('halfSangam', 'HS', 1000),
      fullSangam: fromCard('fullSangam', 'FS', 10000),
    };
  }, [market.rateCard]);

  const rateMultiplier = useMemo(() => {
    const rateKey = ({
      SD: 'single',
      JD: 'jodi',
      RB: 'jodi',
      SP: 'sp',
      DP: 'dp',
      TP: 'tp',
      HS: 'halfSangam',
      FS: 'fullSangam',
    } as const)[game.rateKey];
    return rateMap[rateKey];
  }, [game.rateKey, rateMap]);

  const minStake = (market.limits?.minPaise ?? 1000) / 100;
  const maxStake = (market.limits?.maxPaise ?? 1000000) / 100;

  const effectiveSide: SessionSide | 'full' = game.requiresSide
    ? isCloseOnly
      ? 'close'
      : side
    : 'full';

  const singleDigitBids: SubmittedBidItem[] = useMemo(() => {
    if (game.id !== 'SD') {
      return [];
    }
    return SINGLE_DIGIT_ORDER.reduce<SubmittedBidItem[]>((acc, digit) => {
      const amount = Number(digitAmounts[digit] ?? 0);
      if (amount > 0) {
        acc.push({
          gameCode: game.id,
          gameName: game.title,
          side: effectiveSide,
          number: digit,
          stakeRupees: amount,
          potentialWinRupees: amount * rateMap.single,
          slipKind: 'single',
        });
      }
      return acc;
    }, []);
  }, [game.id, game.title, digitAmounts, effectiveSide, rateMap.single]);

  const activeBids = game.id === 'SD' ? singleDigitBids : addedBids;

  const totalBidsCount = activeBids.reduce(
    (sum, bid) => sum + stakeForItem(bid) / bid.stakeRupees,
    0,
  );
  const totalAmount = useMemo(
    () => activeBids.reduce((sum, b) => sum + stakeForItem(b), 0),
    [activeBids],
  );

  const validateStake = (): number | null => {
    const stake = Number(stakeText) || 0;
    if (stake < minStake || stake > maxStake) {
      notifyWarning(`Amount must be between ₹${minStake} and ₹${maxStake}.`);
      return null;
    }
    return stake;
  };

  const appendUniqueBids = (nextItems: SubmittedBidItem[]): void => {
    if (nextItems.length === 0) return;
    setAddedBids(prev => {
      const existingKeys = new Set(
        prev.map(b => `${b.number}|${b.side}|${b.slipKind ?? ''}|${b.halfVariant ?? ''}`),
      );
      const unique = nextItems.filter(
        item =>
          !existingKeys.has(
            `${item.number}|${item.side}|${item.slipKind ?? ''}|${item.halfVariant ?? ''}`,
          ),
      );
      return [...unique, ...prev];
    });
  };

  const handleReset = (): void => {
    setDigitAmounts({});
    setAddedBids([]);
    setPrimaryInput('');
    setSecondaryInput('');
  };

  const handleToggleBulkNumber = (num: string): void => {
    const stake = validateStake();
    if (stake === null) return;
    const slipKind: SlipKind =
      game.id === 'JDB' || game.id === 'RB' ? 'jodi' : 'single';
    const mult = slipKind === 'jodi' ? rateMap.jodi : rateMap.single;
    setAddedBids(prev => {
      const exists = prev.some(b => b.number === num && b.side === effectiveSide);
      if (exists) {
        return prev.filter(b => !(b.number === num && b.side === effectiveSide));
      }
      return [
        {
          gameCode: game.id,
          gameName: game.title,
          side: effectiveSide,
          number: num,
          stakeRupees: stake,
          potentialWinRupees: stake * mult,
          slipKind,
        },
        ...prev,
      ];
    });
  };

  const handleAddPannaBulkAnk = (digit: string): void => {
    const stake = validateStake();
    if (stake === null) return;
    const kind = game.id === 'SPB' ? 'SP' : 'DP';
    const slipKind: SlipKind = kind === 'SP' ? 'sp' : 'dp';
    const mult = kind === 'SP' ? rateMap.sp : rateMap.dp;
    const pannas = getPannasForAnk(Number(digit), kind);
    appendUniqueBids(
      pannas.map(panna => ({
        gameCode: game.id,
        gameName: game.title,
        side: effectiveSide,
        number: panna,
        stakeRupees: stake,
        potentialWinRupees: stake * mult,
        slipKind,
      })),
    );
  };

  const handleAddRedJodiPreset = (jodis: readonly string[]): void => {
    const stake = validateStake();
    if (stake === null) return;
    appendUniqueBids(
      jodis.map(jodi => ({
        gameCode: 'RB',
        gameName: game.title,
        side: 'full',
        number: jodi,
        stakeRupees: stake,
        potentialWinRupees: stake * rateMap.jodi,
        slipKind: 'jodi',
      })),
    );
  };

  const handleAddTriplePannaQuick = (panna: string): void => {
    const stake = validateStake();
    if (stake === null) return;
    setAddedBids(prev => {
      const exists = prev.some(b => b.number === panna && b.side === effectiveSide);
      if (exists) {
        return prev.filter(b => !(b.number === panna && b.side === effectiveSide));
      }
      return [
        {
          gameCode: 'TP',
          gameName: game.title,
          side: effectiveSide,
          number: panna,
          stakeRupees: stake,
          potentialWinRupees: stake * rateMap.tp,
          slipKind: 'tp',
        },
        ...prev,
      ];
    });
  };

  const handleAddSingleBid = (): void => {
    const stake = validateStake();
    if (stake === null) return;

    if (game.id === 'OE') {
      const digits =
        oddEvenChoice === 'ODD'
          ? ['1', '3', '5', '7', '9']
          : ['0', '2', '4', '6', '8'];
      appendUniqueBids(
        digits.map(d => ({
          gameCode: game.id,
          gameName: game.title,
          side: effectiveSide,
          number: d,
          stakeRupees: stake,
          potentialWinRupees: stake * rateMap.single,
          slipKind: 'single',
        })),
      );
      return;
    }

    if (game.id === 'SPM') {
      const raw = primaryInput.replace(/\D/g, '');
      const uniqueDigits = Array.from(new Set(raw.split('')));
      if (raw.length < 3 || uniqueDigits.length !== raw.length) {
        notifyError('Enter 3 to 10 distinct digits with no repeats (e.g. 1234).');
        return;
      }
      const pannas = getSpMotorPannas(raw);
      appendUniqueBids(
        pannas.map(panna => ({
          gameCode: 'SPM',
          gameName: game.title,
          side: effectiveSide,
          number: panna,
          stakeRupees: stake,
          potentialWinRupees: stake * rateMap.sp,
          slipKind: 'sp',
        })),
      );
      setPrimaryInput('');
      return;
    }

    if (game.id === 'DPM') {
      const raw = primaryInput.replace(/\D/g, '');
      const uniqueDigits = Array.from(new Set(raw.split('')));
      if (raw.length < 2 || uniqueDigits.length !== raw.length) {
        notifyError('Enter 2 to 10 distinct digits with no repeats (e.g. 123).');
        return;
      }
      const pannas = getDpMotorPannas(raw);
      appendUniqueBids(
        pannas.map(panna => ({
          gameCode: 'DPM',
          gameName: game.title,
          side: effectiveSide,
          number: panna,
          stakeRupees: stake,
          potentialWinRupees: stake * rateMap.dp,
          slipKind: 'dp',
        })),
      );
      setPrimaryInput('');
      return;
    }

    if (game.id === 'SDT') {
      if (!/^\d$/.test(primaryInput.trim())) {
        notifyError('Enter a single ank (0–9).');
        return;
      }
      const generated = getSdDpTpPannas(Number(primaryInput.trim()), {
        [sdtType]: true,
      });
      appendUniqueBids(
        generated.map(({ panna, kind }) => {
          const slipKind = kind.toLowerCase() as 'sp' | 'dp' | 'tp';
          return {
            gameCode: 'SDT',
            gameName: `${game.title} (${kind})`,
            side: effectiveSide,
            number: panna,
            stakeRupees: stake,
            potentialWinRupees: stake * rateMap[slipKind],
            slipKind,
          };
        }),
      );
      setPrimaryInput('');
      return;
    }

    if (game.id === 'CP') {
      const members = getPannaFamilyMembers(primaryInput.trim());
      if (members.length === 0) {
        notifyError('Enter a valid 3-digit panna (e.g. 123).');
        return;
      }
      appendUniqueBids(
        members.map(({ panna, kind }) => {
          const slipKind = kind.toLowerCase() as 'sp' | 'dp' | 'tp';
          return {
            gameCode: 'CP',
            gameName: `${game.title} (${kind})`,
            side: effectiveSide,
            number: panna,
            stakeRupees: stake,
            potentialWinRupees: stake * rateMap[slipKind],
            slipKind,
          };
        }),
      );
      setPrimaryInput('');
      return;
    }

    if (game.id === 'TDP') {
      const raw = primaryInput.replace(/\D/g, '');
      if (raw.length !== 2 || raw[0] === raw[1]) {
        notifyError('Enter 2 different anchor digits (e.g. 49).');
        return;
      }
      const pannas = getCyclePattiPannas(Number(raw[0]), Number(raw[1]));
      appendUniqueBids(
        pannas.map(({ panna, kind }) => {
          const slipKind = kind.toLowerCase() as 'sp' | 'dp' | 'tp';
          return {
            gameCode: 'TDP',
            gameName: `${game.title} (${kind})`,
            side: effectiveSide,
            number: panna,
            stakeRupees: stake,
            potentialWinRupees: stake * rateMap[slipKind],
            slipKind,
          };
        }),
      );
      setPrimaryInput('');
      return;
    }

    if (game.id === 'GJ') {
      const raw = primaryInput.trim();
      if (!/^\d{2}$/.test(raw)) {
        notifyError('Enter a 2-digit jodi (00–99).');
        return;
      }
      const members = getJodiFamilyMembers(raw);
      appendUniqueBids(
        members.map(jodi => ({
          gameCode: 'GJ',
          gameName: game.title,
          side: 'full',
          number: jodi,
          stakeRupees: stake,
          potentialWinRupees: stake * rateMap.jodi,
          slipKind: 'jodi',
        })),
      );
      setPrimaryInput('');
      return;
    }

    if (game.id === 'HS') {
      const rawPanna =
        halfVariant === 'openPannaCloseAnk' ? primaryInput : secondaryInput;
      const rawAnk =
        halfVariant === 'openPannaCloseAnk' ? secondaryInput : primaryInput;
      const validation = validateGameInput('HS', rawPanna, rawAnk);
      if (!validation.valid) {
        notifyError(validation.error ?? 'Enter valid 3-digit panna and 1-digit ank.');
        return;
      }
      appendUniqueBids([
        {
          gameCode: 'HS',
          gameName: game.title,
          side: 'full',
          number: validation.formattedNumber,
          stakeRupees: stake,
          potentialWinRupees: stake * rateMap.halfSangam,
          slipKind: 'halfSangam',
          halfVariant,
        },
      ]);
      setPrimaryInput('');
      setSecondaryInput('');
      return;
    }

    const validation = validateGameInput(game.id, primaryInput, secondaryInput);
    if (!validation.valid) {
      notifyError(validation.error ?? 'Invalid input.');
      return;
    }

    const slipKind: SlipKind =
      game.id === 'JD' || game.id === 'RB'
        ? 'jodi'
        : game.id === 'SP'
        ? 'sp'
        : game.id === 'DP'
        ? 'dp'
        : game.id === 'TP'
        ? 'tp'
        : game.id === 'FS'
        ? 'fullSangam'
        : 'single';

    appendUniqueBids([
      {
        gameCode: game.id,
        gameName: game.title,
        side: effectiveSide,
        number: validation.formattedNumber,
        stakeRupees: stake,
        potentialWinRupees: stake * rateMultiplier,
        slipKind,
      },
    ]);
    setPrimaryInput('');
    setSecondaryInput('');
  };

  const liveExpansionPreview = useMemo<string | null>(() => {
    const raw = primaryInput.replace(/\D/g, '');
    if (game.id === 'SPM') {
      const unique = Array.from(new Set(raw.split('')));
      if (raw.length >= 3 && unique.length === raw.length) {
        const list = getSpMotorPannas(raw);
        const sample = list.slice(0, 6).join(', ');
        return `Will generate ${list.length} SP bids: ${sample}${list.length > 6 ? '…' : ''}`;
      }
    }
    if (game.id === 'DPM') {
      const unique = Array.from(new Set(raw.split('')));
      if (raw.length >= 2 && unique.length === raw.length) {
        const list = getDpMotorPannas(raw);
        const sample = list.slice(0, 6).join(', ');
        return `Will generate ${list.length} DP bids: ${sample}${list.length > 6 ? '…' : ''}`;
      }
    }
    if (game.id === 'SDT' && /^\d$/.test(raw)) {
      const list = getSdDpTpPannas(Number(raw), { [sdtType]: true });
      return `Will generate ${list.length} ${sdtType.toUpperCase()} panna${list.length === 1 ? '' : 's'} for Ank ${raw}`;
    }
    if (game.id === 'CP' && raw.length === 3) {
      const list = getPannaFamilyMembers(raw);
      return `Family of ${raw}: ${list.length} pannas (${list.map(m => m.panna).join(', ')})`;
    }
    if (game.id === 'TDP' && raw.length === 2 && raw[0] !== raw[1]) {
      const list = getCyclePattiPannas(Number(raw[0]), Number(raw[1]));
      return `Will generate ${list.length} Cycle Patti pannas for ${raw[0]} & ${raw[1]}`;
    }
    if (game.id === 'GJ' && raw.length === 2) {
      const list = getJodiFamilyMembers(raw);
      return `Family of ${raw}: ${list.length} jodis (${list.join(', ')})`;
    }
    return null;
  }, [game.id, primaryInput, sdtType]);

  const handleSubmitAll = async (): Promise<void> => {
    if (activeBids.length === 0) {
      return;
    }
    if (game.id === 'SD') {
      const invalid = activeBids.find(
        b => b.stakeRupees < minStake || b.stakeRupees > maxStake,
      );
      if (invalid) {
        notifyWarning(`Each digit amount must be between ₹${minStake} and ₹${maxStake}.`);
        return;
      }
    }
    if (totalAmount > balanceRupees) {
      notifyError('Insufficient wallet balance.');
      return;
    }
    const signature = JSON.stringify(activeBids);
    if (requestRef.current?.signature !== signature) {
      requestRef.current = {
        signature,
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      };
    }
    setSubmitting(true);
    try {
      await onPlaceBets(activeBids, requestRef.current.id);
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Unable to place bets.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemoveBid = (idx: number): void => {
    setAddedBids(prev => prev.filter((_, i) => i !== idx));
  };

  const renderBidList = (): React.ReactNode => (
    <BidTable bids={addedBids} onRemoveBid={handleRemoveBid} />
  );

  return (
    <View style={styles.container}>
      <View style={styles.subHeader}>
        <IconButton
          icon="arrow-left"
          iconColor={APP_COLORS.textPrimary}
          onPress={onBack}
          accessibilityLabel="Back to market games"
        />
        <Text variant="titleMedium" style={styles.subHeaderTitle} numberOfLines={1}>
          {market.name} - {game.title}
        </Text>
      </View>

      <View style={styles.controlsRow}>
        <Surface style={styles.datePill} elevation={0}>
          <Text
            variant="bodyMedium"
            style={styles.dateText}
            numberOfLines={1}
            adjustsFontSizeToFit>
            {dateTimeLabel}
          </Text>
        </Surface>

        {game.requiresSide ? (
          <View style={styles.sideMenuWrap}>
            <Menu
              visible={sideMenuOpen}
              onDismiss={() => setSideMenuOpen(false)}
              anchorPosition="bottom"
              contentStyle={styles.menuContent}
              anchor={
                <TouchableRipple
                  onPress={() => setSideMenuOpen(true)}
                  borderless
                  style={styles.sidePill}>
                  <View style={styles.sidePillRow}>
                    <Text variant="bodyMedium" style={styles.sideText}>
                      {effectiveSide === 'open' ? 'Open' : 'Close'}
                    </Text>
                    <View pointerEvents="none">
                      <IconButton
                        icon="chevron-down"
                        size={18}
                        iconColor={APP_COLORS.textSecondary}
                        style={styles.sideChevron}
                      />
                    </View>
                  </View>
                </TouchableRipple>
              }>
              <Menu.Item
                title="Open"
                disabled={isCloseOnly}
                titleStyle={{
                  color: isCloseOnly
                    ? APP_COLORS.textSecondary
                    : APP_COLORS.textPrimary,
                }}
                onPress={() => {
                  setSide('open');
                  setSideMenuOpen(false);
                }}
              />
              <Menu.Item
                title="Close"
                titleStyle={{ color: APP_COLORS.textPrimary }}
                onPress={() => {
                  setSide('close');
                  setSideMenuOpen(false);
                }}
              />
            </Menu>
          </View>
        ) : (
          <Surface style={styles.fullMarketPill} elevation={0}>
            <Text variant="bodyMedium" style={styles.sideText}>
              Full Market
            </Text>
          </Surface>
        )}
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        {game.id === 'SD' ? (
          <View>
            <View style={styles.digitGrid}>
              {SINGLE_DIGIT_ORDER.map(digit => (
                <Surface key={digit} style={styles.digitBox} elevation={0}>
                  <View style={styles.digitCircle}>
                    <Text variant="labelLarge" style={styles.digitCircleText}>
                      {digit}
                    </Text>
                  </View>
                  <Icon
                    source="currency-inr"
                    size={14}
                    color={
                      digitAmounts[digit]
                        ? APP_COLORS.accent
                        : APP_COLORS.textSecondary
                    }
                  />
                  <RNTextInput
                    value={digitAmounts[digit] ?? ''}
                    onChangeText={val => {
                      const cleaned = val.replace(/\D/g, '');
                      setDigitAmounts(prev => ({ ...prev, [digit]: cleaned }));
                    }}
                    placeholder={`${minStake}-${maxStake}`}
                    placeholderTextColor={APP_COLORS.textSecondary}
                    keyboardType="number-pad"
                    maxLength={5}
                    style={styles.digitInput}
                  />
                </Surface>
              ))}
            </View>
            <ResetBidsButton onPress={handleReset} />
          </View>
        ) : game.id === 'SDB' || game.id === 'JDB' || game.id === 'SPB' || game.id === 'DPB' ? (
          <View>
            <Card style={styles.entryCard} mode="contained">
              <Card.Content>
                <FormInput
                  label={`Enter Amount (₹${minStake} – ₹${maxStake})`}
                  leftIcon="currency-inr"
                  value={stakeText}
                  onChangeText={val => {
                    setStakeText(val.replace(/\D/g, ''));
                  }}
                  keyboardType="number-pad"
                  maxLength={5}
                  containerStyle={styles.entryInput}
                />

                {game.id === 'JDB' ? (
                  <View style={styles.jodiBulkGrid}>
                    {ALL_JODIS.map(jodi => {
                      const selected = addedBids.some(
                        b => b.number === jodi && b.side === effectiveSide,
                      );
                      return (
                        <TouchableRipple
                          key={jodi}
                          onPress={() => handleToggleBulkNumber(jodi)}
                          borderless
                          style={[
                            styles.jodiBulkBtn,
                            selected && styles.jodiBulkBtnSelected,
                          ]}>
                          <Text
                            style={[
                              styles.jodiBulkBtnText,
                              selected && styles.jodiBulkBtnTextSelected,
                            ]}>
                            {jodi}
                          </Text>
                        </TouchableRipple>
                      );
                    })}
                  </View>
                ) : (
                  <View style={styles.keypadGrid}>
                    {(game.id === 'SDB' ? BULK_DIGIT_ORDER : PANNA_BULK_DIGIT_ORDER).map(digit => {
                      const selected =
                        game.id === 'SDB' &&
                        addedBids.some(
                          b => b.number === digit && b.side === effectiveSide,
                        );
                      return (
                        <TouchableRipple
                          key={digit}
                          onPress={() =>
                            game.id === 'SDB'
                              ? handleToggleBulkNumber(digit)
                              : handleAddPannaBulkAnk(digit)
                          }
                          borderless
                          style={[
                            styles.keypadBtn,
                            selected && styles.keypadBtnSelected,
                          ]}>
                          <Text
                            style={[
                              styles.keypadBtnText,
                              selected && styles.keypadBtnTextSelected,
                            ]}>
                            {digit}
                          </Text>
                        </TouchableRipple>
                      );
                    })}
                  </View>
                )}

                <ResetBidsButton onPress={handleReset} />
              </Card.Content>
            </Card>

            {renderBidList()}
          </View>
        ) : (
          <View>
            <Card style={styles.entryCard} mode="contained">
              <Card.Content>
                {game.id === 'OE' ? (
                  <View style={styles.oddEvenRow}>
                    <Button
                      mode={oddEvenChoice === 'ODD' ? 'contained' : 'outlined'}
                      onPress={() => setOddEvenChoice('ODD')}
                      buttonColor={
                        oddEvenChoice === 'ODD'
                          ? APP_COLORS.accent
                          : APP_COLORS.primaryBackground
                      }
                      textColor={
                        oddEvenChoice === 'ODD'
                          ? APP_COLORS.onAccent
                          : APP_COLORS.textPrimary
                      }
                      style={styles.oddEvenBtn}>
                      ODD (1,3,5,7,9)
                    </Button>
                    <Button
                      mode={oddEvenChoice === 'EVEN' ? 'contained' : 'outlined'}
                      onPress={() => setOddEvenChoice('EVEN')}
                      buttonColor={
                        oddEvenChoice === 'EVEN'
                          ? APP_COLORS.accent
                          : APP_COLORS.primaryBackground
                      }
                      textColor={
                        oddEvenChoice === 'EVEN'
                          ? APP_COLORS.onAccent
                          : APP_COLORS.textPrimary
                      }
                      style={styles.oddEvenBtn}>
                      EVEN (0,2,4,6,8)
                    </Button>
                  </View>
                ) : (
                  <View style={styles.inputRow}>
                    <FormInput
                      label={
                        game.id === 'HS'
                          ? halfVariant === 'openPannaCloseAnk'
                            ? 'Open Panna (3 digits)'
                            : 'Open Ank (0-9)'
                          : game.id === 'FS'
                          ? 'Open Panna'
                          : game.id === 'SPM'
                          ? 'Digits (e.g. 1234)'
                          : game.id === 'DPM'
                          ? 'Digits (e.g. 123)'
                          : game.id === 'TDP'
                          ? '2 Anchor Digits (e.g. 49)'
                          : game.id === 'JD' || game.id === 'GJ' || game.id === 'RB'
                          ? 'Enter Two digit (00-99)'
                          : game.id === 'SP' || game.id === 'DP' || game.id === 'TP' || game.id === 'CP'
                          ? 'Enter three digit'
                          : game.id === 'SDT'
                          ? 'Enter Ank (0-9)'
                          : `Enter ${game.title}`
                      }
                      value={primaryInput}
                      leftIcon={game.icon}
                      onChangeText={val => {
                        setPrimaryInput(val.replace(/\D/g, ''));
                      }}
                      keyboardType="number-pad"
                      maxLength={
                        game.id === 'SDT'
                          ? 1
                          : game.id === 'HS'
                          ? halfVariant === 'openPannaCloseAnk'
                            ? 3
                            : 1
                          : game.id === 'JD' || game.id === 'GJ' || game.id === 'RB' || game.id === 'TDP'
                          ? 2
                          : game.id === 'SP' || game.id === 'DP' || game.id === 'TP' || game.id === 'CP' || game.id === 'FS'
                          ? 3
                          : 10
                      }
                      containerStyle={styles.flexInput}
                    />
                    {(game.id === 'HS' || game.id === 'FS') && (
                      <FormInput
                        label={
                          game.id === 'HS'
                            ? halfVariant === 'openPannaCloseAnk'
                              ? 'Close Ank (0-9)'
                              : 'Close Panna (3 digits)'
                            : 'Close Panna'
                        }
                        value={secondaryInput}
                        leftIcon={
                          game.id === 'HS' && halfVariant === 'openPannaCloseAnk'
                            ? 'dice-1-outline'
                            : 'cards-playing-outline'
                        }
                        onChangeText={val => {
                          setSecondaryInput(val.replace(/\D/g, ''));
                        }}
                        keyboardType="number-pad"
                        maxLength={
                          game.id === 'HS'
                            ? halfVariant === 'openPannaCloseAnk'
                              ? 1
                              : 3
                            : 3
                        }
                        containerStyle={styles.flexInput}
                      />
                    )}
                  </View>
                )}

                {game.id === 'SDT' && (
                  <View style={styles.chipRow}>
                    {(['sp', 'dp', 'tp'] as const).map(key => {
                      const active = sdtType === key;
                      return (
                        <TouchableRipple
                          key={key}
                          borderless
                          accessibilityRole="radio"
                          accessibilityState={{ selected: active }}
                          onPress={() => setSdtType(key)}
                          style={[styles.filterChip, active && styles.filterChipActive]}>
                          <Text
                            style={[
                              styles.filterChipText,
                              active && styles.filterChipTextActive,
                            ]}>
                            {key.toUpperCase()}
                          </Text>
                        </TouchableRipple>
                      );
                    })}
                  </View>
                )}

                {game.id === 'HS' && (
                  <View style={styles.oddEvenRow}>
                    <Button
                      mode={halfVariant === 'openPannaCloseAnk' ? 'contained' : 'outlined'}
                      buttonColor={
                        halfVariant === 'openPannaCloseAnk'
                          ? APP_COLORS.accent
                          : APP_COLORS.secondaryElevated
                      }
                      textColor={
                        halfVariant === 'openPannaCloseAnk'
                          ? APP_COLORS.onAccent
                          : APP_COLORS.textPrimary
                      }
                      style={styles.oddEvenBtn}
                      labelStyle={styles.variantBtnLabel}
                      onPress={() => {
                        setHalfVariant('openPannaCloseAnk');
                        setPrimaryInput('');
                        setSecondaryInput('');
                      }}>
                      Open Panna + Close Ank
                    </Button>
                    <Button
                      mode={halfVariant === 'openAnkClosePanna' ? 'contained' : 'outlined'}
                      buttonColor={
                        halfVariant === 'openAnkClosePanna'
                          ? APP_COLORS.accent
                          : APP_COLORS.secondaryElevated
                      }
                      textColor={
                        halfVariant === 'openAnkClosePanna'
                          ? APP_COLORS.onAccent
                          : APP_COLORS.textPrimary
                      }
                      style={styles.oddEvenBtn}
                      labelStyle={styles.variantBtnLabel}
                      onPress={() => {
                        setHalfVariant('openAnkClosePanna');
                        setPrimaryInput('');
                        setSecondaryInput('');
                      }}>
                      Open Ank + Close Panna
                    </Button>
                  </View>
                )}

                <FormInput
                  label={`Points / Amount (₹${minStake} – ₹${maxStake})`}
                  leftIcon="currency-inr"
                  value={stakeText}
                  onChangeText={val => {
                    setStakeText(val.replace(/\D/g, ''));
                  }}
                  keyboardType="number-pad"
                  maxLength={5}
                  containerStyle={styles.entryInput}
                />

                {liveExpansionPreview ? (
                  <Text style={styles.previewHint}>{liveExpansionPreview}</Text>
                ) : null}

                {game.id === 'TP' && (
                  <View style={styles.quickPickGrid}>
                    {TRIPLE_PANNAS.map(panna => {
                      const selected = addedBids.some(
                        b => b.number === panna && b.side === effectiveSide,
                      );
                      return (
                        <TouchableRipple
                          key={panna}
                          borderless
                          onPress={() => handleAddTriplePannaQuick(panna)}
                          style={[
                            styles.quickPickChip,
                            selected && styles.quickPickChipSelected,
                          ]}>
                          <Text
                            style={[
                              styles.quickPickText,
                              selected && styles.quickPickTextSelected,
                            ]}>
                            {panna}
                          </Text>
                        </TouchableRipple>
                      );
                    })}
                  </View>
                )}

                {game.id === 'RB' && (
                  <View style={styles.redJodiSection}>
                    <View style={styles.chipRow}>
                      <TouchableRipple
                        borderless
                        onPress={() => handleAddRedJodiPreset(ALL_RED_JODIS)}
                        style={[styles.filterChip, styles.filterChipActive]}>
                        <Text style={[styles.filterChipText, styles.filterChipTextActive]}>
                          All 20 Red
                        </Text>
                      </TouchableRipple>
                      <TouchableRipple
                        borderless
                        onPress={() => handleAddRedJodiPreset(RED_TWIN_JODIS)}
                        style={styles.filterChip}>
                        <Text style={styles.filterChipText}>Twins (10)</Text>
                      </TouchableRipple>
                      <TouchableRipple
                        borderless
                        onPress={() => handleAddRedJodiPreset(RED_CUT_JODIS)}
                        style={styles.filterChip}>
                        <Text style={styles.filterChipText}>Cut Pairs (10)</Text>
                      </TouchableRipple>
                    </View>
                    <View style={styles.quickPickGrid}>
                      {ALL_RED_JODIS.map(jodi => {
                        const selected = addedBids.some(
                          b => b.number === jodi && b.side === effectiveSide,
                        );
                        return (
                          <TouchableRipple
                            key={jodi}
                            borderless
                            onPress={() => handleToggleBulkNumber(jodi)}
                            style={[
                              styles.quickPickChip,
                              selected && styles.quickPickChipSelected,
                            ]}>
                            <Text
                              style={[
                                styles.quickPickText,
                                selected && styles.quickPickTextSelected,
                              ]}>
                              {jodi}
                            </Text>
                          </TouchableRipple>
                        );
                      })}
                    </View>
                  </View>
                )}

                <Button
                  mode="contained"
                  onPress={handleAddSingleBid}
                  buttonColor={APP_COLORS.accent}
                  textColor={APP_COLORS.onAccent}
                  style={styles.addBtn}>
                  Add Bid
                </Button>

                <ResetBidsButton onPress={handleReset} />
              </Card.Content>
            </Card>

            {renderBidList()}
          </View>
        )}
      </ScrollView>

      <Surface
        style={[
          styles.bottomBar,
          { paddingBottom: Math.max(insets.bottom, 12) },
        ]}
        elevation={4}>
        <View style={styles.statBlock}>
          <Text variant="labelSmall" style={styles.statLabel} numberOfLines={1}>
            Total Bids
          </Text>
          <Text
            variant="titleMedium"
            style={styles.statValue}
            numberOfLines={1}
            adjustsFontSizeToFit>
            {totalBidsCount}
          </Text>
        </View>
        <View style={styles.statBlock}>
          <Text variant="labelSmall" style={styles.statLabel} numberOfLines={1}>
            Total Amount
          </Text>
          <Text
            variant="titleMedium"
            style={styles.statAmount}
            numberOfLines={1}
            adjustsFontSizeToFit>
            {formatRupees(totalAmount)}
          </Text>
        </View>
        <Button
          mode="contained"
          disabled={totalBidsCount === 0 || submitting}
          onPress={() => {
            handleSubmitAll().catch(() => {});
          }}
          buttonColor={APP_COLORS.accent}
          textColor={APP_COLORS.onAccent}
          theme={{
            colors: {
              surfaceDisabled: '#E2E8F0',
              onSurfaceDisabled: '#475569',
            },
          }}
          style={styles.placeBetBtn}
          contentStyle={styles.placeBetContent}
          labelStyle={styles.placeBetLabel}>
          Place Bet
        </Button>
      </Surface>
    </View>
  );
};
