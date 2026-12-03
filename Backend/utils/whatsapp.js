const INDIAN_COUNTRY_CODE = '91';

export function normalizeIndianWhatsAppNumber(value) {
  let digits = String(value ?? '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 10) return `${INDIAN_COUNTRY_CODE}${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `${INDIAN_COUNTRY_CODE}${digits.slice(1)}`;
  return digits;
}

export function whatsappUrl(value) {
  const digits = normalizeIndianWhatsAppNumber(value);
  return digits ? `https://wa.me/${digits}` : '';
}
