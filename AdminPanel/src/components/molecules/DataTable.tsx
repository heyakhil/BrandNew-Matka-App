import type { ReactNode } from "react";

export type DataTableHeader = string | { key: string; content: ReactNode };

export function DataTable({
  headers,
  isEmpty = false,
  emptyText,
  children,
}: {
  headers: readonly DataTableHeader[];
  isEmpty?: boolean;
  emptyText?: string;
  children: ReactNode;
}): ReactNode {
  return (
    <>
      <div className="tableWrap">
        <table>
          <thead>
            <tr>
              {headers.map((header) =>
                typeof header === "string" ? (
                  <th key={header}>{header}</th>
                ) : (
                  <th key={header.key}>{header.content}</th>
                )
              )}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
      {isEmpty && emptyText ? <p>{emptyText}</p> : null}
    </>
  );
}
