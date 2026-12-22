import QRCode from 'qrcode';

export interface EmvTag {
  tag: string;
  length: number;
  value: string;
}

export interface EmvValidationResult {
  valid: boolean;
  reason?: string;
  merchantName?: string;
  storeName?: string;
  merchantCity?: string;
  currency?: string;
  terminalLabel?: string;
  mobile?: string;
  poiMethod?: string;
}

/**
 * Default Pubali Bank BanglaQR base payload provided for bKash Cash Out dynamic QR generation.
 * Can be updated anytime from Admin -> QR Management.
 */
export const BKASH_DEFAULT_BANGLA_QR =
  '00020101021126560016com.pubalibankbd010200020401750318901751000005341722520454115802BD5925NOJIR ONLINE STORE       6007GAZIPUR64170002bn0107bangali530305062320211016346599820713PBLQR0053417291200016com.pubalibankbd6304A739';

/**
 * Default Nagad EMVCo / BanglaQR base payload (CRC-16 4035 verified).
 * Supports dynamic amount embedding via Tag 01=12 + Tag 54 + recalculated CRC-16.
 */
export const NAGAD_DEFAULT_EMV_QR =
  '00020145520016com.konasl.nagad0107A4290010211013519930810302AG5204411153030505502015802BD5913RAKIBUL ISLAM6007Sreepur62460319NOJIR DIGITAL WORLD5019B-MADHKHOLA,U-KEWA,63044035';

/**
 * Default DBBL Rocket QR payload (proprietary non-EMVCo format: Tag 00=101, no currency/CRC).
 * Must be kept STRICTLY STATIC — never inject Tag 54 or CRC-16 or Rocket app cannot scan it.
 */
export const ROCKET_DEFAULT_STATIC_QR =
  '000310144190015com.dbbl.rocket0102020211017870559355911NOJIR STORE';

export function isDynamicQrProvider(providerId: string): boolean {
  return providerId === 'bkash' || providerId === 'nagad';
}

export function getDefaultQrPayload(providerId: string): string {
  if (providerId === 'bkash') return BKASH_DEFAULT_BANGLA_QR;
  if (providerId === 'nagad') return NAGAD_DEFAULT_EMV_QR;
  if (providerId === 'rocket') return ROCKET_DEFAULT_STATIC_QR;
  return '';
}

/**
 * Standard EMVCo / BanglaQR CRC-16/CCITT-FALSE checksum (polynomial 0x1021, initial 0xFFFF).
 */
export function computeCrc16Ccitt(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function encodeTlv(tag: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${tag}${len}${value}`;
}

export function parseEmvTlv(payload: string): EmvTag[] {
  const clean = payload.trim();
  const tags: EmvTag[] = [];
  let i = 0;

  while (i < clean.length) {
    if (i + 4 > clean.length) {
      throw new Error('অসম্পূর্ণ EMV/BanglaQR ফরম্যাট।');
    }
    const tag = clean.slice(i, i + 2);
    const lenStr = clean.slice(i + 2, i + 4);
    if (!/^\d{2}$/.test(lenStr)) {
      throw new Error(`ভুল দৈর্ঘ্য কোড পাওয়া গেছে (ট্যাগ ${tag})।`);
    }
    const length = parseInt(lenStr, 10);
    if (i + 4 + length > clean.length) {
      throw new Error(`ট্যাগ ${tag}-এর ডাটা অসম্পূর্ণ।`);
    }
    const value = clean.slice(i + 4, i + 4 + length);
    tags.push({ tag, length, value });
    i += 4 + length;
  }

  return tags;
}

export function validateEmvQr(payload: string): EmvValidationResult {
  const clean = (payload || '').trim();
  if (!clean || clean.length < 30) {
    return { valid: false, reason: 'QR কোড স্ট্রিংটি খালি বা খুবই ছোট।' };
  }

  let tags: EmvTag[];
  try {
    tags = parseEmvTlv(clean);
  } catch (err) {
    return { valid: false, reason: err instanceof Error ? err.message : 'অবৈধ QR ফরম্যাট।' };
  }

  const pfi = tags.find((t) => t.tag === '00')?.value;
  if (pfi !== '01') {
    return { valid: false, reason: 'সঠিক EMV/BanglaQR পেলোড ফরম্যাট নয় (Tag 00 ≠ 01)।' };
  }

  const lastTag = tags[tags.length - 1];
  if (!lastTag || lastTag.tag !== '63' || lastTag.length !== 4) {
    return { valid: false, reason: 'QR কোডের শেষে সঠিক CRC চেকসাম (Tag 63) পাওয়া যায়নি।' };
  }

  const expectedCrc = computeCrc16Ccitt(clean.slice(0, -4));
  if (expectedCrc !== lastTag.value.toUpperCase()) {
    return {
      valid: false,
      reason: `CRC চেকসাম মেলেনি (প্রত্যাশিত ${expectedCrc}, পাওয়া গেছে ${lastTag.value})।`,
    };
  }

  let mobile: string | undefined;
  let terminalLabel: string | undefined;
  let storeName: string | undefined;

  const additional = tags.find((t) => t.tag === '62')?.value;
  if (additional) {
    try {
      const subTags = parseEmvTlv(additional);
      mobile = subTags.find((s) => s.tag === '02')?.value;
      storeName = subTags.find((s) => s.tag === '03')?.value?.trim();
      terminalLabel = subTags.find((s) => s.tag === '07')?.value;
    } catch {
      // Ignore optional sub-tag parse issues
    }
  }

  // Nagad Agent/Uddokta QR stores agent ID (01) and mobile (02) inside Tag 45
  const nagadInfo = tags.find((t) => t.tag === '45')?.value;
  if (nagadInfo) {
    try {
      const subTags = parseEmvTlv(nagadInfo);
      if (!terminalLabel) terminalLabel = subTags.find((s) => s.tag === '01')?.value;
      if (!mobile) mobile = subTags.find((s) => s.tag === '02')?.value;
    } catch {
      // Ignore optional sub-tag parse issues
    }
  }

  return {
    valid: true,
    poiMethod: tags.find((t) => t.tag === '01')?.value,
    merchantName: tags.find((t) => t.tag === '59')?.value.trim(),
    storeName,
    merchantCity: tags.find((t) => t.tag === '60')?.value.trim(),
    currency: tags.find((t) => t.tag === '53')?.value,
    terminalLabel,
    mobile,
  };
}

/**
 * Parses lightweight metadata from DBBL Rocket's proprietary static QR TLV payload (Tag 00=101).
 */
export function parseRocketStaticMeta(payload: string): { merchantName?: string; mobile?: string } {
  try {
    const tags = parseEmvTlv(payload);
    return {
      merchantName: tags.find((t) => t.tag === '59')?.value?.trim(),
      mobile: tags.find((t) => t.tag === '02')?.value?.trim(),
    };
  } catch {
    return {};
  }
}

/**
 * Converts a valid static EMVCo / BanglaQR string into a Dynamic QR string with the exact
 * payable amount embedded in Tag 54, Tag 01 changed to '12' (dynamic), and a fresh CRC-16 (Tag 63).
 */
export function buildDynamicEmvQr(
  basePayload: string,
  totalAmount: number
): { payload: string; amountFormatted: string; meta: EmvValidationResult } {
  const clean = (basePayload || '').trim();
  const meta = validateEmvQr(clean);
  if (!meta.valid) {
    throw new Error(meta.reason || 'অবৈধ বেস QR স্ট্রিং।');
  }
  if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
    throw new Error('ডায়নামিক QR তৈরির জন্য টাকার পরিমাণ ০-এর বেশি হতে হবে।');
  }

  const amountFormatted = totalAmount.toFixed(2);
  const amountTag = encodeTlv('54', amountFormatted);
  const sourceTags = parseEmvTlv(clean);

  const rebuilt: string[] = [];
  let amountInserted = false;
  let hasPoi = false;

  for (const tag of sourceTags) {
    if (tag.tag === '63' || tag.tag === '54') {
      continue;
    }
    if (tag.tag === '01') {
      rebuilt.push(encodeTlv('01', '12'));
      hasPoi = true;
      continue;
    }
    if (!amountInserted && tag.tag === '62') {
      rebuilt.push(amountTag);
      amountInserted = true;
    }
    rebuilt.push(encodeTlv(tag.tag, tag.value));
    if (!amountInserted && tag.tag === '53') {
      rebuilt.push(amountTag);
      amountInserted = true;
    }
  }

  if (!hasPoi) {
    rebuilt.splice(1, 0, encodeTlv('01', '12'));
  }
  if (!amountInserted) {
    rebuilt.push(amountTag);
  }

  const bodyWithoutCrc = `${rebuilt.join('')}6304`;
  const crc = computeCrc16Ccitt(bodyWithoutCrc);
  return {
    payload: `${bodyWithoutCrc}${crc}`,
    amountFormatted,
    meta,
  };
}

/**
 * Generates an offline-safe, ultra-crisp QR image Data URL suitable for bKash/BanglaQR scanners.
 */
export async function renderQrDataUrl(payload: string, width = 320): Promise<string> {
  return QRCode.toDataURL(payload, {
    errorCorrectionLevel: 'M',
    margin: 4,
    width,
    color: {
      dark: '#000000',
      light: '#FFFFFF',
    },
  });
}
