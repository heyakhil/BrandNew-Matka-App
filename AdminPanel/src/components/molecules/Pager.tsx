import type { ReactNode } from "react";
import { Button } from "../atoms";

export const DEFAULT_PAGE_SIZE = 25;

export function paginateRows<T>(
  rows: readonly T[],
  page: number,
  pageSize = DEFAULT_PAGE_SIZE
): { items: T[]; totalPages: number; safePage: number; hasNext: boolean } {
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;
  return {
    items: rows.slice(start, start + pageSize),
    totalPages,
    safePage,
    hasNext: safePage < totalPages,
  };
}

export function Pager({
  page,
  hasNext,
  totalPages,
  onPage,
}: {
  page: number;
  hasNext: boolean;
  totalPages?: number;
  onPage: (page: number) => void;
}): ReactNode {
  return (
    <div className="pager">
      <Button disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Previous
      </Button>
      <span>
        Page {page}
        {totalPages ? ` of ${totalPages}` : ""}
      </span>
      <Button disabled={!hasNext} onClick={() => onPage(page + 1)}>
        Next
      </Button>
    </div>
  );
}
