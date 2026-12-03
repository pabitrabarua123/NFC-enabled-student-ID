export function normalizeNfcSerial(value: unknown) {
  if (typeof value !== "string") return null;
  const serial = value.trim();
  if (serial.length > 95) return null;
  if (!/^(?:[\da-f]{2}){1,32}$/i.test(serial) &&
      !/^[\da-f]{2}(?:(?::[\da-f]{2}){1,31}|(?:-[\da-f]{2}){1,31})$/i.test(serial)) return null;
  return serial.replaceAll(/[:-]/g, "").toUpperCase();
}
