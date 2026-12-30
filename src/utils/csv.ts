const FORMULA_PREFIX = /^[=+\-@\t\r]/;

function escapeCsvField(value: unknown): string {
  let str = String(value ?? '');
  if (FORMULA_PREFIX.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export interface CsvExportResult {
  ok: boolean;
  error?: string;
}

function triggerBlobDownload(filename: string, blob: Blob): void {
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
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: unknown[][],
): CsvExportResult {
  if (!filename.trim()) {
    return { ok: false, error: 'Export filename is missing.' };
  }
  if (!Array.isArray(headers) || headers.length === 0) {
    return { ok: false, error: 'Cannot export CSV without column headers.' };
  }
  if (!Array.isArray(rows) || rows.length === 0) {
    return { ok: false, error: 'No matching records to export.' };
  }
  try {
    const lines = [
      headers.map(escapeCsvField).join(','),
      ...rows.map((row) =>
        headers.map((_, idx) => escapeCsvField(row[idx] ?? '')).join(','),
      ),
    ];
    // Prepend UTF-8 BOM so Excel preserves symbols like → and × correctly.
    const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
      type: 'text/csv;charset=utf-8;',
    });
    triggerBlobDownload(filename, blob);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to generate CSV export.',
    };
  }
}

export function downloadJson(filename: string, payload: unknown): CsvExportResult {
  if (!filename.trim()) {
    return { ok: false, error: 'Backup filename is missing.' };
  }
  try {
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    triggerBlobDownload(filename, blob);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to generate JSON backup.',
    };
  }
}
