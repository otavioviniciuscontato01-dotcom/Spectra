interface CSVExportOptions {
  headers: string[];
  rows: (string | number | null | undefined)[][];
  filename: string;
  delimiter?: string;
}

export function exportToCSV({ 
  headers, 
  rows, 
  filename, 
  delimiter = ";" 
}: CSVExportOptions): void {
  const BOM = '\uFEFF'; // UTF-8 BOM for Excel compatibility
  
  const csvContent = [
    headers.join(delimiter),
    ...rows.map(row => 
      row.map(cell => {
        const value = cell?.toString() ?? '';
        // Escape quotes and wrap in quotes
        return `"${value.replace(/"/g, '""')}"`;
      }).join(delimiter)
    )
  ].join('\n');

  const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}

export function generateFilename(parts: string[], extension = 'csv'): string {
  const sanitized = parts.map(p => 
    p.toLowerCase()
      .replace(/\s+/g, '_')
      .replace(/[^a-z0-9_]/g, '')
  );
  const date = new Date().toISOString().split('T')[0];
  return `${sanitized.join('_')}_${date}.${extension}`;
}

export function extractCityFromAddress(address: string, fallback: string): string {
  const parts = address.split(',').map(p => p.trim());
  if (parts.length >= 2) {
    return parts[parts.length - 2];
  }
  return fallback;
}
