import { describe, expect, it } from "vitest";
import {
  addExpenseFiles,
  applyFileErrors,
  expenseFormData,
  hasFiles,
  MAX_TOTAL_BYTES,
  NO_FILES,
  parseFileError,
  removeExpenseFile,
  totalBytes,
} from "@/features/expenses/expenseFiles";
import type { ExpenseCreateBody } from "@/types/expense";

const MB = 1024 * 1024;
/** A File whose size is faked (no real bytes needed). */
function file(name: string, size = 1000, type = "application/pdf"): File {
  const f = new File(["x"], name, { type });
  Object.defineProperty(f, "size", { value: size });
  return f;
}

describe("addExpenseFiles", () => {
  it("adds allowed files to one field", () => {
    const { files, problems } = addExpenseFiles(NO_FILES, "invoiceFiles", [file("a.pdf"), file("b.pdf")]);
    expect(files.invoiceFiles.map((f) => f.file.name)).toEqual(["a.pdf", "b.pdf"]);
    expect(files.paymentFiles).toEqual([]);
    expect(problems).toEqual([]);
    expect(hasFiles(files)).toBe(true);
  });
  it("refuses types the document rule doesn't allow, empty files and files over 20 MB", () => {
    const { files, problems } = addExpenseFiles(NO_FILES, "paymentFiles", [file("run.exe", 10, ""), file("empty.pdf", 0), file("big.pdf", 20 * MB + 1)]);
    expect(files.paymentFiles).toEqual([]);
    expect(problems).toHaveLength(3);
    expect(problems[0]).toMatch(/^run\.exe: This file type isn't allowed/);
    expect(problems[2]).toMatch(/^big\.pdf: This file is too large/);
  });
  it("allows 10 files per field, not 11", () => {
    const many = Array.from({ length: 11 }, (_, i) => file(`inv${i}.pdf`));
    const { files, problems } = addExpenseFiles(NO_FILES, "invoiceFiles", many);
    expect(files.invoiceFiles).toHaveLength(10);
    expect(problems).toEqual(["inv10.pdf: you can attach up to 10 invoices here. Add more later from the expense."]);
    // The other field still has its own 10.
    expect(addExpenseFiles(files, "paymentFiles", [file("slip.pdf")]).files.paymentFiles).toHaveLength(1);
  });
  it("keeps both fields together at 50 MB at most", () => {
    const first = addExpenseFiles(NO_FILES, "invoiceFiles", [file("a.pdf", 20 * MB), file("b.pdf", 20 * MB)]).files;
    const { files, problems } = addExpenseFiles(first, "paymentFiles", [file("c.pdf", 10 * MB), file("d.pdf", 1)]);
    expect(totalBytes(files)).toBe(MAX_TOTAL_BYTES);
    expect(files.paymentFiles.map((f) => f.file.name)).toEqual(["c.pdf"]);
    expect(problems[0]).toMatch(/^d\.pdf: the files together can be at most 50 MB/);
  });
  it("removes a file by id", () => {
    const { files } = addExpenseFiles(NO_FILES, "invoiceFiles", [file("a.pdf"), file("b.pdf")]);
    const next = removeExpenseFile(files, files.invoiceFiles[0].id);
    expect(next.invoiceFiles.map((f) => f.file.name)).toEqual(["b.pdf"]);
    expect(hasFiles(removeExpenseFile(next, next.invoiceFiles[0].id))).toBe(false);
  });
});

describe("expenseFormData", () => {
  it("sends the JSON in data and each file once under its field, without []", () => {
    const body: ExpenseCreateBody = { date: "2026-12-04", description: "TEST", category: "REPAIRS", type: "OPERATING", hours: 1.75, hourlyRate: 30 };
    let files = addExpenseFiles(NO_FILES, "invoiceFiles", [file("inv1.pdf"), file("inv2.pdf")]).files;
    files = addExpenseFiles(files, "paymentFiles", [file("slip.jpg", 10, "image/jpeg")]).files;
    const form = expenseFormData(body, files);
    expect([...form.keys()]).toEqual(["data", "invoiceFiles", "invoiceFiles", "paymentFiles"]);
    expect(JSON.parse(form.get("data") as string)).toEqual(body);
    expect((form.getAll("invoiceFiles") as File[]).map((f) => f.name)).toEqual(["inv1.pdf", "inv2.pdf"]);
    expect((form.get("paymentFiles") as File).name).toBe("slip.jpg");
  });
});

describe("server file errors", () => {
  it("parses a message that names a file", () => {
    expect(parseFileError("invoiceFiles[2] (scan.exe): file must be a PDF, JPEG file")).toEqual({ field: "invoiceFiles", index: 2, name: "scan.exe", text: "file must be a PDF, JPEG file" });
    expect(parseFileError("The files together are larger than 50 MB")).toBeNull();
  });
  it("puts each message under the file it names and returns the rest", () => {
    let files = addExpenseFiles(NO_FILES, "invoiceFiles", [file("a.pdf"), file("b.pdf")]).files;
    files = addExpenseFiles(files, "paymentFiles", [file("c.pdf")]).files;
    const { files: next, rest } = applyFileErrors(files, ["invoiceFiles[1] (b.pdf): file is empty", "paymentFiles[0] (c.pdf): file must be a PDF file", "date must be a date"]);
    expect(next.invoiceFiles.map((f) => f.error)).toEqual([undefined, "File is empty"]);
    expect(next.paymentFiles[0].error).toBe("File must be a PDF file");
    expect(rest).toEqual(["date must be a date"]);
    // A new answer clears earlier errors.
    expect(applyFileErrors(next, []).files.invoiceFiles[1].error).toBeUndefined();
  });
  it("falls back to the index when the name doesn't match", () => {
    const files = addExpenseFiles(NO_FILES, "invoiceFiles", [file("a.pdf"), file("b.pdf")]).files;
    expect(applyFileErrors(files, ["invoiceFiles[0] (renamed.pdf): bad"]).files.invoiceFiles[0].error).toBe("Bad");
  });
});
