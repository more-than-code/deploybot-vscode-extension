// Small helpers for the webview
export function escapeHtml(s = ''): string {
  return s.replace(/[&<>"]?/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] || c));
}

export function safeJson(v: any): string {
  try { return JSON.stringify(v, null, 2); } catch { return ''; }
}

export function parseJson(t: string): any {
  if (!t || !t.trim()) return undefined;
  try { return JSON.parse(t); } catch { return t; }
}

export function arrayToLines(arr: any[]): string {
  if (!Array.isArray(arr)) return '';
  return arr.join('\n');
}

export function linesToArray(text: string): string[] {
  if (!text || !text.trim()) return [];
  return text.split('\n').map(line => line.trim()).filter(Boolean);
}

// parse key/value lines accepting = or :
export function parseKeyValueLines(text: string): Record<string,string> {
  if (!text || !text.trim()) return {};
  const result: Record<string,string> = {};
  text.split('\n').forEach(line => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let sepIndex = trimmed.indexOf('=');
    if (sepIndex === -1) sepIndex = trimmed.indexOf(':');
    if (sepIndex > 0) {
      const key = trimmed.substring(0, sepIndex).trim();
      const value = trimmed.substring(sepIndex + 1).trim();
      if (key) result[key] = value;
    }
  });
  return result;
}

export function toKeyValueLinesWithSep(obj: any, sep = '='): string {
  if (!obj || typeof obj !== 'object') return '';
  return Object.entries(obj).map(([key, value]) => `${key}${sep}${value}`).join('\n');
}
