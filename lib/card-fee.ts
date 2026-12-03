const zeroDecimal = new Set("bif clp djf gnf jpy kmf krw mga pyg rwf vnd vuv xaf xof xpf".split(" "));
const fixedHundreds = new Set(["isk", "ugx"]);
const currencies = new Set(Intl.supportedValuesOf("currency").map((code) => code.toLowerCase()));

function digits(currency: string) {
  return zeroDecimal.has(currency.toLowerCase()) ? 0 : 2;
}

export function cardFeeInput(amount: number, currency: string) {
  return (amount / 10 ** digits(currency)).toFixed(fixedHundreds.has(currency.toLowerCase()) ? 0 : digits(currency));
}

export function parseCardFee(input: string, currency: string) {
  if (!currencies.has(currency)) return { error: "Enter a valid three-letter currency code supported by your Stripe account." };
  const match = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(input);
  if (!match) return { error: "Enter a positive fee in the displayed currency, such as 5.00." };

  const [, units, fraction = ""] = match;
  const decimals = digits(currency);
  if ((!decimals || fixedHundreds.has(currency)) && /[1-9]/.test(fraction)) {
    return { error: "This currency requires a whole-number fee." };
  }
  const minor = Number(units) * 10 ** decimals + (decimals ? Number(fraction.padEnd(decimals, "0")) : 0);
  return Number.isSafeInteger(minor) && minor > 0 && minor <= 2_147_483_647
    ? { amount: minor }
    : { error: "Enter a positive fee within the supported amount range." };
}

export function formatPaymentAmount(amount: number, currency: string) {
  const visibleDecimals = fixedHundreds.has(currency.toLowerCase()) ? 0 : digits(currency);
  const formatted = new Intl.NumberFormat("en", {
    style: "currency", currency: currency.toUpperCase(), currencyDisplay: "narrowSymbol",
    minimumFractionDigits: visibleDecimals, maximumFractionDigits: visibleDecimals,
  }).format(amount / 10 ** digits(currency));
  return `${formatted} ${currency.toUpperCase()}`;
}
