import { getCountryCallingCode, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";

const supported = new Set(["IN", "US", "GB", "AE", "BR", "MX", "ID", "NG", "ZA", "AU", "CA", "SG", "SA", "QA", "KW", "OM", "BD", "LK", "NP", "TH", "MY", "PH", "VN"]);

export function normalizePhone(raw: string | null | undefined, defaultCountry = "IN"): string | null {
  if (!raw) return null;
  let value = String(raw).trim();
  if (!value || /^[a-z]+$/i.test(value)) return null;
  value = value.replace(/[^\d+]/g, "");
  if (!value) return null;
  if (value.startsWith("00")) value = "+" + value.slice(2);
  if (!value.startsWith("+")) {
    const country = (defaultCountry || "IN").toUpperCase();
    if (!supported.has(country)) return null;
    let callingCode = "";
    try {
      callingCode = getCountryCallingCode(country as CountryCode);
    } catch {
      return null;
    }
    value = "+" + callingCode + value.replace(/^0+/, "");
  }
  const parsed = parsePhoneNumberFromString(value, (defaultCountry || "IN").toUpperCase() as CountryCode);
  if (!parsed || !parsed.isValid()) return null;
  return parsed.number;
}

export function maskPhone(phone: string): string {
  if (!phone) return "";
  if (phone.length < 7) return phone;
  const prefixLength = phone.startsWith("+") ? 4 : 2;
  const hidden = Math.max(0, phone.length - prefixLength - 4);
  return phone.slice(0, prefixLength) + "*".repeat(hidden) + phone.slice(-4);
}

export function phoneCountry(phone: string): string {
  const parsed = parsePhoneNumberFromString(phone);
  return parsed?.country || "UNKNOWN";
}
