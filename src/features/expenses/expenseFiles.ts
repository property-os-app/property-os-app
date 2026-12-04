/** Invoices and payment slips sent with POST /expenses (multipart): limits, the request body and the server's per-file errors (unit-tested). */
import { checkFile, DOCUMENT_RULE, formatFileSize } from "@/lib/files";
import type { ExpenseCreateBody } from "@/types/expense";

/** The two multipart fields: invoiceFiles (INVOICE) and paymentFiles (PAYMENT_PROOF). */
export type ExpenseFileField = "invoiceFiles" | "paymentFiles";

/** One picked file and the error the server gave for it (if any). */
export interface PickedExpenseFile {
  id: string;
  file: File;
  error?: string;
}

export type ExpenseFiles = Record<ExpenseFileField, PickedExpenseFile[]>;

export const NO_FILES: ExpenseFiles = { invoiceFiles: [], paymentFiles: [] };
/** At most 10 files per field. */
export const MAX_FILES_PER_FIELD = 10;
/** All files together: at most 50 MB (413 otherwise). */
export const MAX_TOTAL_BYTES = 50 * 1024 * 1024;

const FIELD_WORDS: Record<ExpenseFileField, string> = { invoiceFiles: "invoices", paymentFiles: "payment slips" };

let nextId = 0;
const newId = () => `f${++nextId}`;

/** Bytes of every picked file in both fields. */
export function totalBytes(files: ExpenseFiles): number {
  return [...files.invoiceFiles, ...files.paymentFiles].reduce((sum, f) => sum + f.file.size, 0);
}

/**
 * Adds picked files to one field. Each file is checked with the document rule (type, empty, 20 MB); a file that would go
 * past 10 in the field or 50 MB in total is refused. Returns the new files and one message per refused file.
 */
export function addExpenseFiles(files: ExpenseFiles, field: ExpenseFileField, incoming: readonly File[]): { files: ExpenseFiles; problems: string[] } {
  const list = [...files[field]];
  const problems: string[] = [];
  let total = totalBytes(files);
  for (const file of incoming) {
    const problem = checkFile(file, DOCUMENT_RULE);
    if (problem) {
      problems.push(`${file.name}: ${problem}`);
      continue;
    }
    if (list.length >= MAX_FILES_PER_FIELD) {
      problems.push(`${file.name}: you can attach up to ${MAX_FILES_PER_FIELD} ${FIELD_WORDS[field]} here. Add more later from the expense.`);
      continue;
    }
    if (total + file.size > MAX_TOTAL_BYTES) {
      problems.push(`${file.name}: the files together can be at most 50 MB (now ${formatFileSize(total)}). Add more later from the expense.`);
      continue;
    }
    list.push({ id: newId(), file });
    total += file.size;
  }
  return { files: { ...files, [field]: list }, problems };
}

/** Removes one picked file (by id) from both fields. */
export function removeExpenseFile(files: ExpenseFiles, id: string): ExpenseFiles {
  return { invoiceFiles: files.invoiceFiles.filter((f) => f.id !== id), paymentFiles: files.paymentFiles.filter((f) => f.id !== id) };
}

export function hasFiles(files: ExpenseFiles): boolean {
  return files.invoiceFiles.length > 0 || files.paymentFiles.length > 0;
}

/**
 * The multipart body of POST /expenses: the JSON in the text field `data`, then each file appended once under its field
 * (no `[]`), in picked order. No Content-Type is set by hand.
 */
export function expenseFormData(body: ExpenseCreateBody, files: ExpenseFiles): FormData {
  const form = new FormData();
  form.append("data", JSON.stringify(body));
  for (const field of ["invoiceFiles", "paymentFiles"] as const) {
    for (const f of files[field]) form.append(field, f.file, f.file.name);
  }
  return form;
}

/** "invoiceFiles[2] (scan.exe): file must be a PDF, …" -> its field, index, file name and message; null for other messages. */
export function parseFileError(message: string): { field: ExpenseFileField; index: number; name: string; text: string } | null {
  const m = /^(invoiceFiles|paymentFiles)\[(\d+)\] \((.*)\): ([\s\S]+)$/.exec(message);
  if (!m) return null;
  return { field: m[1] as ExpenseFileField, index: Number(m[2]), name: m[3], text: m[4] };
}

/**
 * Puts the server's file messages under the file they name (matched by its name in that field, else by index) and returns
 * the messages that name no picked file. Earlier errors are cleared.
 */
export function applyFileErrors(files: ExpenseFiles, messages: readonly string[]): { files: ExpenseFiles; rest: string[] } {
  const next: ExpenseFiles = { invoiceFiles: files.invoiceFiles.map((f) => ({ ...f, error: undefined })), paymentFiles: files.paymentFiles.map((f) => ({ ...f, error: undefined })) };
  const rest: string[] = [];
  for (const message of messages) {
    const parsed = parseFileError(message);
    const list = parsed ? next[parsed.field] : null;
    const target = parsed && list ? (list.find((f) => f.file.name === parsed.name) ?? list[parsed.index]) : undefined;
    if (parsed && target) target.error = capitalize(parsed.text);
    else rest.push(message);
  }
  return { files: next, rest };
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
