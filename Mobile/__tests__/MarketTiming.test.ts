import { formatMarketCloseTime, marketSessionDate, resolveLiveMarketStatus } from '../src/utils/matkaHelpers';

const market = {
  openTime: '21:00', closeTime: '02:00',
  openBidLastTime: '20:50', closeBidLastTime: '01:50',
  date: '2026-11-27', timezone: 'Asia/Kolkata',
  status: 'open_running' as const,
};

describe('overnight markets', () => {
  test.each([
    ['2026-11-27T20:49:00+05:30', '2026-11-27', 'open_running'],
    ['2026-11-27T20:50:00+05:30', '2026-11-27', 'close_running'],
    ['2026-11-28T00:00:00+05:30', '2026-11-27', 'close_running'],
    ['2026-11-28T01:49:00+05:30', '2026-11-27', 'close_running'],
    ['2026-11-28T01:50:00+05:30', '2026-11-27', 'closed'],
    ['2026-11-28T02:00:00+05:30', '2026-11-28', 'open_running'],
  ])('%s belongs to %s and has status %s', (time, date, status) => {
    expect(marketSessionDate(market, new Date(time))).toBe(date);
    expect(resolveLiveMarketStatus(market, new Date(time))).toBe(status);
  });

  test('a closed or close-running previous session reopens only at the next session boundary', () => {
    const closed = { ...market, status: 'closed' as const };
    expect(resolveLiveMarketStatus(closed, new Date('2026-11-28T00:30:00+05:30'))).toBe('closed');
    expect(resolveLiveMarketStatus(closed, new Date('2026-11-28T02:00:00+05:30'))).toBe('open_running');
    expect(resolveLiveMarketStatus({ ...market, status: 'close_running' }, new Date('2026-11-28T02:00:00+05:30'))).toBe('open_running');
  });

  test('weekends apply to the opening date', () => {
    const weekends = { ...market, saturdayOpen: false, sundayOpen: true };
    expect(resolveLiveMarketStatus(weekends, new Date('2026-11-28T00:30:00+05:30'))).toBe('close_running');
    expect(resolveLiveMarketStatus(weekends, new Date('2026-11-28T02:00:00+05:30'))).toBe('closed');
    expect(resolveLiveMarketStatus(weekends, new Date('2026-11-29T00:30:00+05:30'))).toBe('closed');
    expect(resolveLiveMarketStatus(weekends, new Date('2026-11-29T02:00:00+05:30'))).toBe('open_running');
  });

  test('a bid cutoff before midnight stays on the opening day', () => {
    const midnight = { ...market, closeTime: '00:05', closeBidLastTime: '23:55' };
    expect(resolveLiveMarketStatus(midnight, new Date('2026-11-28T00:00:00+05:30'))).toBe('closed');
    expect(resolveLiveMarketStatus(midnight, new Date('2026-11-28T00:05:00+05:30'))).toBe('open_running');
    expect(formatMarketCloseTime(midnight)).toBe('12:05 AM (+1 day)');
    expect(formatMarketCloseTime(midnight, midnight.closeBidLastTime)).toBe('11:55 PM');
  });

  test('the timing display marks only next-day closing times', () => {
    expect(formatMarketCloseTime(market)).toBe('02:00 AM (+1 day)');
    expect(formatMarketCloseTime(market, market.closeBidLastTime)).toBe('01:50 AM (+1 day)');
    expect(formatMarketCloseTime({ ...market, closeTime: '23:00' })).toBe('11:00 PM');
    expect(formatMarketCloseTime({ openTime: '09:00 PM', closeTime: '01:00 AM' })).toBe('01:00 AM (+1 day)');
  });

  test('session dates handle year boundaries and the server timezone', () => {
    expect(marketSessionDate(market, new Date('2027-01-01T01:00:00+05:30'))).toBe('2026-12-31');
    expect(marketSessionDate({ ...market, timezone: 'UTC' }, new Date('2026-11-28T01:00:00Z'))).toBe('2026-11-27');
  });
});
