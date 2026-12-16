import { totals, loanStatus } from "./loans.js";

// Payment methods offered on repayments. "Mobile money" and "Unknown" stay
// valid for older records but are no longer offered.
export const PAYMENT_METHODS = ["Cash", "Airtel Money", "MTN MoMo", "Zamtel Kwacha", "Bank transfer", "Other"];
export const MOBILE_MONEY = ["Airtel Money", "MTN MoMo", "Zamtel Kwacha", "Mobile money"];
export const needsReference = method => method && method !== "Cash";

export function methodLabel(repayment) {
  const ref = String(repayment?.reference || "").trim();
  return (repayment?.method || "Payment") + (ref ? " · Ref " + ref : "");
}

// Another posted repayment already using this reference (case-insensitive)?
export function findDuplicateReference(loans, reference) {
  const ref = String(reference || "").trim().toLowerCase();
  if (!ref) return null;
  for (const loan of loans || []) {
    for (const r of loan.repayments || []) {
      if (r.status !== "REVERSED" && String(r.reference || "").trim().toLowerCase() === ref) return { loan, repayment: r };
    }
  }
  return null;
}

const dayNumber = iso => Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000);
const isoOf = date => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");

// Days from today until the due date (negative = overdue).
export function daysUntilDue(loan, today = new Date()) {
  return dayNumber(loan.dueOn) - dayNumber(isoOf(today));
}

// Open loans due within the next `days` days (today included), soonest first.
export function dueSoon(loans, today = new Date(), days = 7) {
  return (loans || [])
    .filter(l => loanStatus(l, today) === "ACTIVE")
    .map(l => ({ loan: l, inDays: daysUntilDue(l, today) }))
    .filter(x => x.inDays >= 0 && x.inDays <= days)
    .sort((a, b) => a.inDays - b.inDays)
    .map(x => x.loan);
}

export function dueLabel(loan, today = new Date()) {
  const d = daysUntilDue(loan, today);
  if (d === 0) return "Due today";
  if (d === 1) return "Due tomorrow";
  if (d > 1) { const due = new Date(loan.dueOn + "T00:00:00"); return "Due " + due.toLocaleDateString("en-GB", { weekday: "long" }) + " " + due.toLocaleDateString("en-GB", { day: "numeric", month: "short" }); }
  return d === -1 ? "1 day overdue" : -d + " days overdue";
}

// Zambian numbers: 0977123456 / 977123456 / +260 977 123 456 → 260977123456.
export function whatsappNumber(phone) {
  let digits = String(phone || "").replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.length === 10 && digits.startsWith("0")) digits = "260" + digits.slice(1);
  else if (digits.length === 9 && /^[79]/.test(digits)) digits = "260" + digits;
  return /^\d{11,15}$/.test(digits) ? digits : null;
}

const kwacha = n => "K" + Number(n || 0).toLocaleString("en-ZM", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const longDate = iso => {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("en-GB", { weekday: "long" }) + " " + d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
};

export function reminderMessage(loan, customer, collateral, today = new Date()) {
  const name = String(customer?.name || "").trim().split(/\s+/)[0] || "there";
  const balance = kwacha(totals(loan).balance);
  const d = daysUntilDue(loan, today);
  const item = collateral?.description ? " (" + collateral.description + ")" : "";
  if (d > 0) return `Hello ${name}, this is a friendly reminder from FirstLink Financial Solutions. Your loan balance of ${balance} is due on ${longDate(loan.dueOn)}. Thank you.`;
  if (d === 0) return `Hello ${name}, this is a reminder from FirstLink Financial Solutions that your loan balance of ${balance} is due today. Thank you.`;
  const days = -d === 1 ? "1 day" : -d + " days";
  return `Hello ${name}, this is FirstLink Financial Solutions. Your loan balance of ${balance} was due on ${longDate(loan.dueOn)} and is now ${days} overdue. Please make a payment as soon as possible to keep your collateral${item}. Thank you.`;
}

export function whatsappLink(phone, text) {
  const number = whatsappNumber(phone);
  return number ? "https://wa.me/" + number + "?text=" + encodeURIComponent(text) : null;
}
