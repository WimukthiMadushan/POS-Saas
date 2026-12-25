/** EAN-13 check digit for the first 12 digits. */
export function ean13CheckDigit(first12: string): number {
  if (!/^\d{12}$/.test(first12)) throw new Error("Need 12 digits");
  const sum = [...first12].reduce((s, d, i) => s + Number(d) * (i % 2 === 0 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10;
}

export function isValidEan13(code: string): boolean {
  return /^\d{13}$/.test(code) && ean13CheckDigit(code.slice(0, 12)) === Number(code[12]);
}

/** In-store barcode in the GS1 "restricted circulation" range (prefix 2x), safe for internal use. */
export function generateInternalEan13(random: () => number = Math.random): string {
  let body = "2" + String(Math.floor(random() * 10));
  while (body.length < 12) body += String(Math.floor(random() * 10));
  return body + ean13CheckDigit(body);
}
