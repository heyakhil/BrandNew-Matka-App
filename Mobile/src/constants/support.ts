export const SUPPORT_PHONE = '919999999999';
export const SUPPORT_PHONE_DISPLAY = '+91 9999999999';
export const SUPPORT_HOURS = '10:00 AM - 10:00 PM';

const WHATSAPP_MESSAGE = 'Hello%20RoyalClubMatka%20Support';

export const WHATSAPP_APP_URL = `whatsapp://send?phone=${SUPPORT_PHONE}&text=${WHATSAPP_MESSAGE}`;
export const WHATSAPP_WEB_URL = `https://wa.me/${SUPPORT_PHONE}?text=${WHATSAPP_MESSAGE}`;
export const TELEGRAM_URL = 'https://t.me/RoyalClubMatka';
export const TELEGRAM_DISPLAY = 't.me/RoyalClubMatka';
export const APP_SHARE_URL = 'https://royalclubmatka.com';
export const APP_SHARE_MESSAGE = `Join me on Royal Club Matka! Download the app here: ${APP_SHARE_URL}`;

export interface SupportLinks {
  whatsappNumber: string;
  whatsappDisplay: string;
  whatsappAppUrl: string;
  whatsappWebUrl: string;
  telegramUrl: string;
  telegramDisplay: string;
}

const formatWhatsAppPhone = (rawNumber?: string | null): string => {
  const digits = (rawNumber ?? '').replace(/\D/g, '');
  if (!digits) return SUPPORT_PHONE;
  return digits.length === 10 ? `91${digits}` : digits;
};

const formatWhatsAppDisplay = (phoneDigits: string): string => {
  if (phoneDigits.startsWith('91') && phoneDigits.length === 12) {
    return `+91 ${phoneDigits.slice(2)}`;
  }
  return `+${phoneDigits}`;
};

const normalizeTelegramUrl = (rawLink?: string | null): string => {
  const trimmed = (rawLink ?? '').trim();
  if (!trimmed) return TELEGRAM_URL;
  if (/^@[A-Za-z0-9_]{3,64}$/.test(trimmed)) {
    return `https://t.me/${trimmed.slice(1)}`;
  }
  if (/^(t\.me|telegram\.me)\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  if (/^(https?:|tg:)/i.test(trimmed)) {
    return trimmed;
  }
  return TELEGRAM_URL;
};

const formatTelegramDisplay = (telegramUrl: string): string =>
  telegramUrl.replace(/^https?:\/\//i, '').replace(/\/+$/, '') || TELEGRAM_DISPLAY;

export const resolveSupportLinks = (
  whatsappNumber?: string | null,
  telegramLink?: string | null,
): SupportLinks => {
  const phone = formatWhatsAppPhone(whatsappNumber);
  const telegramUrl = normalizeTelegramUrl(telegramLink);
  return {
    whatsappNumber: phone,
    whatsappDisplay: formatWhatsAppDisplay(phone),
    whatsappAppUrl: `whatsapp://send?phone=${phone}&text=${WHATSAPP_MESSAGE}`,
    whatsappWebUrl: `https://wa.me/${phone}?text=${WHATSAPP_MESSAGE}`,
    telegramUrl,
    telegramDisplay: formatTelegramDisplay(telegramUrl),
  };
};
