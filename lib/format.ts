export function formatIdr(amount: number | string): string {
  const num = Math.round(Number(amount) || 0);
  return `Rp ${num.toLocaleString('id-ID')}`;
}

export function formatTon(ton: number | string): string {
  const num = Number(ton) || 0;
  return `${num.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 3 })} Ton`;
}
