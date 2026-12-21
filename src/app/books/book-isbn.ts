export function normalizeIsbn(value: string): string {
  return value.replace(/[\s\p{Dash}]/gu, '').toUpperCase();
}

export function isValidIsbn(value: string): boolean {
  const isbn = normalizeIsbn(value);
  if (/^\d{9}[\dX]$/.test(isbn)) {
    const checksum = [...isbn].reduce(
      (sum, character, index) => sum + (character === 'X' ? 10 : Number(character)) * (10 - index),
      0,
    );
    return checksum % 11 === 0;
  }

  if (/^97[89]\d{10}$/.test(isbn)) {
    const checksum = [...isbn].reduce(
      (sum, character, index) => sum + Number(character) * (index % 2 === 0 ? 1 : 3),
      0,
    );
    return checksum % 10 === 0;
  }

  return false;
}
