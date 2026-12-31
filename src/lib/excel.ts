"use client";

/**
 * A list as an Excel file, made in the browser from the rows already on the
 * page: nothing new is asked of the server, so nobody can export what they
 * were not shown. Numbers stay numbers, so a total in Excel works.
 */
export interface ExcelColumn<T> {
  header: string;
  value: (row: T) => string | number;
}

export async function saveExcel<T>(name: string, columns: ExcelColumn<T>[], rows: T[], rtl: boolean): Promise<void> {
  const { default: write } = await import("write-excel-file/browser");
  const width = (c: ExcelColumn<T>) =>
    Math.min(48, Math.max(c.header.length, ...rows.map((r) => String(c.value(r)).length), 8) + 3);
  const table = [
    columns.map((c) => ({ value: c.header, fontWeight: "bold" as const })),
    ...rows.map((r) =>
      columns.map((c) => {
        const value = c.value(r);
        return typeof value === "number" ? { value, format: Number.isInteger(value) ? "#,##0" : "#,##0.00" } : { value };
      }),
    ),
  ];
  await write(table, {
    columns: columns.map((c) => ({ width: width(c) })),
    stickyRowsCount: 1,
    rightToLeft: rtl,
    // The page's security policy allows no background workers.
    worker: false,
  } as never).toFile(`${name}.xlsx`);
}
