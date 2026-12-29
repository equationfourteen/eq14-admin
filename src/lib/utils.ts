import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function downloadCsv(filename: string, headers: string[], rows: string[][]) {
  const neutralizeFormula = (raw: string) => {
    const str = String(raw ?? "");
    if (!str) return "";
    // Prefix dangerous spreadsheet formula starters (=, @, tab, CR) and +/- expressions
    // while keeping plain signed numbers (-42.5) and E.164 phone numbers (+919876543210) intact.
    if (/^[=@\t\r]/.test(str)) {
      return `'${str}`;
    }
    const isPlainNumeric = /^[+-]?\d+$/.test(str) || /^[+-]?\d+\.\d+$/.test(str);
    if (/^[+-]/.test(str) && !isPlainNumeric) {
      return `'${str}`;
    }
    return str;
  };
  const escapeCell = (value: string) => {
    const safe = neutralizeFormula(value).replace(/"/g, '""');
    return `"${safe}"`;
  };
  const csv = [headers.map(escapeCell).join(","), ...rows.map((r) => r.map(escapeCell).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
