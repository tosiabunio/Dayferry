import type { ExportFile } from '@dayferry/domain';

// Quote every field, including embedded newlines. Guard formula-like text when
// spreadsheets open the file. JSON remains the lossless backup format.
function field(value: string) {
  const safe = /^\s*[=+@\-＝＋＠－]|^[\t\r\n]/u.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function tasksCsv(file: ExportFile): string {
  const tabs = new Map(file.tabs.filter((t) => !t.deletedAt).map((t) => [t.id, t.name]));
  const lists = new Map(file.lists.filter((l) => !l.deletedAt).map((l) => [l.id, l]));
  const rows = [['Date', 'Tab', 'List', 'Position', 'Text', 'Notes', 'Complete', 'Highlight']];
  const counts = new Map<string, number>();
  for (const task of file.todos) {
    if (task.deletedAt) continue;
    const list = task.listId ? lists.get(task.listId) : undefined;
    if (task.listId && (!list || !tabs.has(list.tabId))) continue;
    const key = task.day ?? task.listId!;
    const ordinal = (counts.get(key) ?? 0) + 1;
    counts.set(key, ordinal);
    rows.push([
      task.day ?? '',
      list ? tabs.get(list.tabId)! : '',
      list?.name ?? '',
      String(ordinal),
      task.text,
      task.notes,
      String(task.done),
      task.highlight ?? '',
    ]);
  }
  return '\uFEFF' + rows.map((row) => row.map(field).join(',')).join('\r\n') + '\r\n';
}
