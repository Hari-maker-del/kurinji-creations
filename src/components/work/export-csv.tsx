"use client";
import { download, toCsv } from "@/lib/csv";
export const ExportCsv = ({ name, rows }: { name: string; rows: (string | number | null)[][] }) => <button type="button" className="btn btn-line btn-sm" onClick={() => download(name, toCsv(rows))}>Download CSV</button>;
