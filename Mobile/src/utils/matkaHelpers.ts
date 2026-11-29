import type { GameTypeId, MarketItem, MarketStatus } from '../types/matka';

const DIGIT_ORDER = (d: number): number => (d === 0 ? 10 : d);

export function canonicalizePannaInput(raw: string): string | null {
  const cleaned = raw.replace(/\D/g, '');
  if (cleaned.length !== 3) {
    return null;
  }
  const digits = cleaned.split('').map(Number);
  digits.sort((a, b) => DIGIT_ORDER(a) - DIGIT_ORDER(b));
  return digits.join('');
}

export function classifyPannaKind(panna: string): 'SP' | 'DP' | 'TP' | null {
  if (!/^\d{3}$/.test(panna)) {
    return null;
  }
  const uniqueCount = new Set(panna.split('')).size;
  if (uniqueCount === 3) {
    return 'SP';
  }
  if (uniqueCount === 2) {
    return 'DP';
  }
  return 'TP';
}

export function ankFromPanna(panna: string): number {
  const sum = panna
    .split('')
    .map(Number)
    .reduce((acc, val) => acc + val, 0);
  return sum % 10;
}

export function isRedJodiPair(jodi: string): boolean {
  if (!/^\d{2}$/.test(jodi)) {
    return false;
  }
  const a = Number(jodi[0]);
  const b = Number(jodi[1]);
  return a === b || (a + 5) % 10 === b;
}

/** Generate all canonical 3-digit SP or DP pannas whose ank sum % 10 equals `ank`. */
export function getPannasForAnk(ank: number, kind: 'SP' | 'DP'): string[] {
  if (!Number.isInteger(ank) || ank < 0 || ank > 9) {
    return [];
  }
  const results = new Set<string>();
  const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0];

  if (kind === 'SP') {
    for (let i = 0; i < digits.length; i += 1) {
      for (let j = i + 1; j < digits.length; j += 1) {
        for (let k = j + 1; k < digits.length; k += 1) {
          const d1 = digits[i];
          const d2 = digits[j];
          const d3 = digits[k];
          if ((d1 + d2 + d3) % 10 === ank) {
            results.add(`${d1}${d2}${d3}`);
          }
        }
      }
    }
  } else {
    for (const repeat of digits) {
      for (const other of digits) {
        if (other === repeat) continue;
        if ((repeat + repeat + other) % 10 === ank) {
          const sorted = [repeat, repeat, other].sort(
            (a, b) => DIGIT_ORDER(a) - DIGIT_ORDER(b),
          );
          results.add(sorted.join(''));
        }
      }
    }
  }

  return Array.from(results).sort();
}

export function getTriplePannas(): string[] {
  return Array.from({ length: 10 }, (_, d) => `${d}${d}${d}`);
}

export function getSdDpTpPannas(
  ank: number,
  include: { sp?: boolean; dp?: boolean; tp?: boolean } = {
    sp: true,
    dp: true,
    tp: true,
  },
): Array<{ panna: string; kind: 'SP' | 'DP' | 'TP' }> {
  if (!Number.isInteger(ank) || ank < 0 || ank > 9) {
    return [];
  }
  const list: Array<{ panna: string; kind: 'SP' | 'DP' | 'TP' }> = [];
  if (include.sp) {
    for (const panna of getPannasForAnk(ank, 'SP')) {
      list.push({ panna, kind: 'SP' });
    }
  }
  if (include.dp) {
    for (const panna of getPannasForAnk(ank, 'DP')) {
      list.push({ panna, kind: 'DP' });
    }
  }
  if (include.tp) {
    for (const panna of getTriplePannas()) {
      if (ankFromPanna(panna) === ank) {
        list.push({ panna, kind: 'TP' });
      }
    }
  }
  return list;
}

export function getSpMotorPannas(rawDigits: string): string[] {
  const digits = Array.from(
    new Set(rawDigits.replace(/\D/g, '').split('').map(Number)),
  );
  if (digits.length < 3) return [];
  const pannas = new Set<string>();
  for (let i = 0; i < digits.length; i += 1) {
    for (let j = i + 1; j < digits.length; j += 1) {
      for (let k = j + 1; k < digits.length; k += 1) {
        const sorted = [digits[i], digits[j], digits[k]].sort(
          (a, b) => DIGIT_ORDER(a) - DIGIT_ORDER(b),
        );
        pannas.add(sorted.join(''));
      }
    }
  }
  return Array.from(pannas).sort();
}

export function getDpMotorPannas(rawDigits: string): string[] {
  const digits = Array.from(
    new Set(rawDigits.replace(/\D/g, '').split('').map(Number)),
  );
  if (digits.length < 2) return [];
  const pannas = new Set<string>();
  for (const repeat of digits) {
    for (const other of digits) {
      if (other === repeat) continue;
      const sorted = [repeat, repeat, other].sort(
        (a, b) => DIGIT_ORDER(a) - DIGIT_ORDER(b),
      );
      pannas.add(sorted.join(''));
    }
  }
  return Array.from(pannas).sort();
}

export function getPannaFamilyMembers(
  rawPanna: string,
): Array<{ panna: string; kind: 'SP' | 'DP' | 'TP' }> {
  const canonical = canonicalizePannaInput(rawPanna);
  if (!canonical) return [];
  const baseDigits = canonical.split('').map(Number);
  const members = new Set<string>();
  for (let mask = 0; mask < 8; mask += 1) {
    const variant = baseDigits
      .map((digit, index) => (mask & (1 << index) ? (digit + 5) % 10 : digit))
      .sort((a, b) => DIGIT_ORDER(a) - DIGIT_ORDER(b))
      .join('');
    members.add(variant);
  }
  return Array.from(members)
    .sort()
    .map(panna => ({
      panna,
      kind: classifyPannaKind(panna) ?? 'SP',
    }));
}

export function getCyclePattiPannas(
  first: number,
  second: number,
): Array<{ panna: string; kind: 'SP' | 'DP' | 'TP' }> {
  if (
    !Number.isInteger(first) ||
    !Number.isInteger(second) ||
    first < 0 ||
    first > 9 ||
    second < 0 ||
    second > 9 ||
    first === second
  ) {
    return [];
  }
  const pannas = new Set<string>();
  for (let third = 0; third <= 9; third += 1) {
    const sorted = [first, second, third]
      .sort((a, b) => DIGIT_ORDER(a) - DIGIT_ORDER(b))
      .join('');
    pannas.add(sorted);
  }
  return Array.from(pannas)
    .sort()
    .map(panna => ({
      panna,
      kind: classifyPannaKind(panna) ?? 'SP',
    }));
}

export function getJodiFamilyMembers(rawJodi: string): string[] {
  if (!/^\d{2}$/.test(rawJodi)) return [];
  const left = Number(rawJodi[0]);
  const right = Number(rawJodi[1]);
  const family = new Set<string>();
  for (const openAnk of [left, (left + 5) % 10]) {
    for (const closeAnk of [right, (right + 5) % 10]) {
      family.add(`${openAnk}${closeAnk}`);
      family.add(`${closeAnk}${openAnk}`);
    }
  }
  return Array.from(family).sort();
}

export const RED_TWIN_JODIS: readonly string[] = Array.from(
  { length: 10 },
  (_, d) => `${d}${d}`,
);

export const RED_CUT_JODIS: readonly string[] = Array.from(
  { length: 10 },
  (_, d) => `${d}${(d + 5) % 10}`,
).sort();

export const ALL_RED_JODIS: readonly string[] = [
  ...RED_TWIN_JODIS,
  ...RED_CUT_JODIS,
].sort();

export interface BetValidationResult {
  valid: boolean;
  formattedNumber: string;
  error?: string;
}

export function validateGameInput(
  gameCode: GameTypeId,
  primaryInput: string,
  secondaryInput?: string,
): BetValidationResult {
  const primary = primaryInput.trim();
  const secondary = (secondaryInput ?? '').trim();

  switch (gameCode) {
    case 'SD':
    case 'SDB':
    case 'OE':
    case 'SDT': {
      if (!/^\d$/.test(primary)) {
        return {
          valid: false,
          formattedNumber: primary,
          error: 'Enter a single digit (0–9).',
        };
      }
      return { valid: true, formattedNumber: primary };
    }
    case 'JD':
    case 'JDB':
    case 'GJ':
    case 'DBJ': {
      if (!/^\d{2}$/.test(primary)) {
        return {
          valid: false,
          formattedNumber: primary,
          error: 'Enter a 2-digit jodi (00–99).',
        };
      }
      return { valid: true, formattedNumber: primary };
    }
    case 'RB': {
      if (!/^\d{2}$/.test(primary) || !isRedJodiPair(primary)) {
        return {
          valid: false,
          formattedNumber: primary,
          error: 'Red Bracket must be a twin (e.g. 22) or cut pair (e.g. 16, 49).',
        };
      }
      return { valid: true, formattedNumber: primary };
    }
    case 'SP':
    case 'SPB':
    case 'DP':
    case 'DPB':
    case 'TP': {
      const targetKind =
        gameCode === 'SP' || gameCode === 'SPB'
          ? 'SP'
          : gameCode === 'DP' || gameCode === 'DPB'
          ? 'DP'
          : 'TP';
      const canonical = canonicalizePannaInput(primary);
      if (!canonical) {
        return {
          valid: false,
          formattedNumber: primary,
          error: 'Enter a 3-digit panna.',
        };
      }
      const kind = classifyPannaKind(canonical);
      if (kind !== targetKind) {
        return {
          valid: false,
          formattedNumber: canonical,
          error: `${canonical} is a ${kind ?? 'invalid'}, not a ${targetKind}.`,
        };
      }
      return { valid: true, formattedNumber: canonical };
    }
    case 'CP':
    case 'PG': {
      const canonical = canonicalizePannaInput(primary);
      if (!canonical) {
        return {
          valid: false,
          formattedNumber: primary,
          error: 'Enter a valid 3-digit panna.',
        };
      }
      return { valid: true, formattedNumber: canonical };
    }
    case 'SPM': {
      const uniqueDigits = Array.from(new Set(primary.replace(/\D/g, '').split('')));
      if (uniqueDigits.length < 3) {
        return {
          valid: false,
          formattedNumber: uniqueDigits.join(''),
          error: 'SP Motor requires at least 3 distinct digits.',
        };
      }
      return { valid: true, formattedNumber: uniqueDigits.join('') };
    }
    case 'DPM': {
      const uniqueDigits = Array.from(new Set(primary.replace(/\D/g, '').split('')));
      if (uniqueDigits.length < 2) {
        return {
          valid: false,
          formattedNumber: uniqueDigits.join(''),
          error: 'DP Motor requires at least 2 distinct digits.',
        };
      }
      return { valid: true, formattedNumber: uniqueDigits.join('') };
    }
    case 'TDP': {
      const uniqueDigits = Array.from(new Set(primary.replace(/\D/g, '').split('')));
      if (uniqueDigits.length !== 2) {
        return {
          valid: false,
          formattedNumber: uniqueDigits.join(''),
          error: 'Enter 2 distinct digits for Two Digit Panel (CP/SR).',
        };
      }
      return { valid: true, formattedNumber: uniqueDigits.join('-') };
    }
    case 'HS': {
      const canonical = canonicalizePannaInput(primary);
      if (!canonical) {
        return {
          valid: false,
          formattedNumber: primary,
          error: 'Enter a valid 3-digit panna.',
        };
      }
      if (!/^\d$/.test(secondary)) {
        return {
          valid: false,
          formattedNumber: primary,
          error: 'Enter a single digit (0–9) for the other side.',
        };
      }
      return { valid: true, formattedNumber: `${canonical}-${secondary}` };
    }
    case 'FS': {
      const openCanonical = canonicalizePannaInput(primary);
      const closeCanonical = canonicalizePannaInput(secondary);
      if (!openCanonical || !closeCanonical) {
        return {
          valid: false,
          formattedNumber: `${primary}-${secondary}`,
          error: 'Enter valid 3-digit Open and Close pannas.',
        };
      }
      return { valid: true, formattedNumber: `${openCanonical}-${closeCanonical}` };
    }
  }
}

export function formatRupees(amount: number): string {
  return `₹${amount.toLocaleString('en-IN', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function parseTimeMinutes(time: string | undefined): number {
  if (!time) return Number.MAX_SAFE_INTEGER;
  const trimmed = time.trim();
  const match12 = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(trimmed);
  if (match12) {
    const rawHour = Number(match12[1]);
    const minutes = Number(match12[2]);
    if (rawHour < 1 || rawHour > 12 || minutes > 59) return Number.MAX_SAFE_INTEGER;
    const isPm = match12[3].toUpperCase() === 'PM';
    const hours24 = (rawHour % 12) + (isPm ? 12 : 0);
    return hours24 * 60 + minutes;
  }
  const match24 = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (!match24) return Number.MAX_SAFE_INTEGER;
  const hours24 = Number(match24[1]);
  const minutes = Number(match24[2]);
  if (hours24 > 23 || minutes > 59) return Number.MAX_SAFE_INTEGER;
  return hours24 * 60 + minutes;
}

export function formatDisplayTime(time: string | undefined): string {
  if (!time) return '—';
  const totalMinutes = parseTimeMinutes(time);
  if (totalMinutes === Number.MAX_SAFE_INTEGER) return time.trim();
  const hours24 = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 || 12;
  return `${String(hours12).padStart(2, '0')}:${String(minutes).padStart(2, '0')} ${period}`;
}

export function formatMarketCloseTime(
  market: Pick<MarketItem, 'openTime' | 'closeTime'>,
  time: string = market.closeTime,
): string {
  const open = parseTimeMinutes(market.openTime);
  const close = parseTimeMinutes(market.closeTime);
  const value = parseTimeMinutes(time);
  const nextDay = open !== Number.MAX_SAFE_INTEGER &&
    close !== Number.MAX_SAFE_INTEGER && close <= open && value <= close;
  return `${formatDisplayTime(time)}${nextDay ? ' (+1 day)' : ''}`;
}

export function sortMarketsByOpenTime<
  T extends { openTime: string; closeTime?: string; name?: string },
>(markets: readonly T[]): T[] {
  return [...markets].sort((a, b) => {
    const openDiff = parseTimeMinutes(a.openTime) - parseTimeMinutes(b.openTime);
    if (openDiff !== 0) return openDiff;
    const closeDiff = parseTimeMinutes(a.closeTime) - parseTimeMinutes(b.closeTime);
    if (closeDiff !== 0) return closeDiff;
    return (a.name ?? '').localeCompare(b.name ?? '');
  });
}

function marketLocalParts(now: Date, timezone = 'Asia/Kolkata'): { date: string; minutes: number } {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);
    const hour = Number(parts.find(p => p.type === 'hour')?.value ?? 'NaN');
    const minute = Number(parts.find(p => p.type === 'minute')?.value ?? 'NaN');
    if (Number.isFinite(hour) && Number.isFinite(minute)) {
      const part = (type: string): string => parts.find(p => p.type === type)?.value ?? '';
      return {
        date: `${part('year')}-${part('month')}-${part('day')}`,
        minutes: hour * 60 + minute,
      };
    }
  } catch {
    // Preserve Indian market time on devices without Intl timezone support.
  }
  const indiaTime = new Date(now.getTime() + 330 * 60_000);
  return {
    date: indiaTime.toISOString().slice(0, 10),
    minutes: indiaTime.getUTCHours() * 60 + indiaTime.getUTCMinutes(),
  };
}

export function marketSessionDate(
  market: Pick<MarketItem, 'openTime' | 'closeTime' | 'timezone'>,
  now: Date = new Date(),
): string {
  const local = marketLocalParts(now, market.timezone);
  if (parseTimeMinutes(market.closeTime) <= parseTimeMinutes(market.openTime) &&
      local.minutes < parseTimeMinutes(market.closeTime)) {
    const previous = new Date(`${local.date}T00:00:00Z`);
    previous.setUTCDate(previous.getUTCDate() - 1);
    return previous.toISOString().slice(0, 10);
  }
  return local.date;
}

export function resolveLiveMarketStatus(
  market: Pick<
    MarketItem,
    'openTime' | 'closeTime' | 'openBidLastTime' | 'closeBidLastTime' | 'status' |
    'date' | 'timezone' | 'saturdayOpen' | 'sundayOpen'
  >,
  now: Date = new Date(),
): MarketStatus {
  const date = marketSessionDate(market, now);
  const nextSession = Boolean(market.date && date > market.date);
  const status = nextSession ? 'open_running' : market.status;
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  if (status === 'closed' ||
      (weekday === 6 && market.saturdayOpen === false) ||
      (weekday === 0 && market.sundayOpen === false)) {
    return 'closed';
  }
  const open = parseTimeMinutes(market.openTime);
  const close = parseTimeMinutes(market.closeTime);
  if (open === Number.MAX_SAFE_INTEGER || close === Number.MAX_SAFE_INTEGER) {
    return status;
  }
  const isOvernight = close <= open;
  const localMinutes = marketLocalParts(now, market.timezone).minutes;
  const elapsed = isOvernight && localMinutes < close ? localMinutes + 1440 : localMinutes;

  const rawOpenBid = parseTimeMinutes(market.openBidLastTime ?? market.openTime);
  const rawCloseBid = parseTimeMinutes(market.closeBidLastTime ?? market.closeTime);
  const openCutoff =
    rawOpenBid === Number.MAX_SAFE_INTEGER
      ? open
      : rawOpenBid > open
      ? rawOpenBid - 1440
      : rawOpenBid;
  const closeCutoff =
    rawCloseBid === Number.MAX_SAFE_INTEGER
      ? close + (isOvernight ? 1440 : 0)
      : isOvernight && rawCloseBid <= close
      ? rawCloseBid + 1440
      : rawCloseBid;

  if (elapsed >= closeCutoff) {
    return 'closed';
  }
  if (elapsed >= openCutoff && status === 'open_running') {
    return 'close_running';
  }
  return status;
}
