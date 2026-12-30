function escapeCsvField(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export interface CsvExportResult {
  ok: boolean;
  error?: string;
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: unknown[][],
): CsvExportResult {
  try {
    const lines = [
      headers.map(escapeCsvField).join(','),
      ...rows.map((row) => row.map(escapeCsvField).join(',')),
    ];
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    // Delay revocation so slower Android WebViews finish reading the blob URL.
    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 10000);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to generate CSV export.',
    };
  }
}
