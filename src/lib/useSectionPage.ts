import { useId } from "react";
import { useSearchParams } from "react-router";
import { readPage } from "@/lib/tableParams";
import { scrollToList } from "@/lib/useClientTable";

/**
 * Pages for one section of a list page whose sections share one `useClientTable` (search, filters, sort): pass the section's
 * part of `filteredRows`. The page lives in the URL under `pageKey`, one key per section; give the keys to the table as
 * `sectionPageKeys`, so a new search or filter starts every section at page 1.
 */
export function useSectionPage<Row>(rows: Row[], pageKey: string, pageSize = 25) {
  const [params, setParams] = useSearchParams();
  const listId = useId();
  const total = rows.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(readPage(params, pageKey), pageCount);
  const start = (page - 1) * pageSize;
  return {
    pageRows: rows.slice(start, start + pageSize),
    page,
    pageCount,
    total,
    showPagination: pageCount > 1,
    /** "1–25 of 40". */
    summary: total === 0 ? "0 results" : `${start + 1}–${Math.min(start + pageSize, total)} of ${total}`,
    /** Changes the page (URL: replace, no scroll reset) and scrolls the section's top back in when it is out of view. */
    setPage: (next: number) => {
      setParams(
        (prev) => {
          const out = new URLSearchParams(prev);
          if (next > 1) out.set(pageKey, String(next));
          else out.delete(pageKey);
          return out;
        },
        { replace: true, preventScrollReset: true },
      );
      scrollToList(listId);
    },
    /** Put as `id` on the element around the section's list, with `scroll-mt-24`. */
    listId,
  };
}
