import { useState } from "react";
import { Caption } from "@/components/atoms";
import { FileDropzone } from "@/components/molecules";
import { acceptOf, DOCUMENT_HINT, DOCUMENT_RULE } from "@/lib/files";
import { PickedFile } from "@/features/documents/DocumentUpload";
import { addExpenseFiles, MAX_FILES_PER_FIELD, removeExpenseFile, type ExpenseFileField, type ExpenseFiles } from "@/features/expenses/expenseFiles";

export interface ExpenseFilesFieldProps {
  field: ExpenseFileField;
  /** "Invoices", "Payment slips / receipts". */
  label: string;
  files: ExpenseFiles;
  onChange: (files: ExpenseFiles) => void;
  disabled?: boolean;
}

/**
 * Several files for one multipart field of POST /expenses: a drop zone ("Choose files"), the picked files (icon, size,
 * Remove) each with the server's error under it, and "n of 10". Files are checked when picked (document rule, 10 per field,
 * 50 MB together); refused ones are listed under the drop zone and not added.
 */
export function ExpenseFilesField({ field, label, files, onChange, disabled }: ExpenseFilesFieldProps) {
  const [problems, setProblems] = useState<string[]>([]);
  const list = files[field];
  const id = `ef-${field}`;

  return (
    <div className="flex flex-col gap-2" role="group" aria-labelledby={`${id}-label`}>
      <div className="flex items-baseline justify-between gap-2">
        <span id={`${id}-label`} className="text-small font-medium text-text-primary">
          {label}
        </span>
        <Caption>
          {list.length} of {MAX_FILES_PER_FIELD}
        </Caption>
      </div>
      {list.length < MAX_FILES_PER_FIELD && (
        <FileDropzone
          accept={acceptOf(DOCUMENT_RULE)}
          hint={`Optional. ${DOCUMENT_HINT} each`}
          chooseLabel="Choose files"
          disabled={disabled}
          onFiles={(picked) => {
            const result = addExpenseFiles(files, field, Array.from(picked));
            setProblems(result.problems);
            onChange(result.files);
          }}
        />
      )}
      {problems.length > 0 && (
        <ul role="alert" className="m-0 flex list-none flex-col gap-1 p-0 text-small text-danger">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {list.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label={`${label} to upload`}>
          {list.map((f) => (
            <li key={f.id} className="flex flex-col gap-1">
              <PickedFile
                file={f.file}
                disabled={disabled}
                onRemove={() => {
                  setProblems([]);
                  onChange(removeExpenseFile(files, f.id));
                }}
              />
              {f.error && (
                <p role="alert" className="m-0 text-small text-danger">
                  {f.error}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
