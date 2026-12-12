/**
 * A UPI payment link (NPCI "upi://pay" format) with the payee, exact amount and a note.
 * Spaces are written as %20, not "+": some UPI apps show a "+" literally.
 */
export function upiPayLink(p: { vpa: string; payee: string; amount: number; note: string }): string {
  const q = new URLSearchParams({ pa: p.vpa, pn: p.payee, am: Number(p.amount).toFixed(2), cu: "INR", tn: p.note });
  return `upi://pay?${q.toString().replace(/\+/g, "%20")}`;
}
