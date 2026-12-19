export function formatTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat("es", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function pagePosition(current: number, pages: number): string {
  return `Página ${current} de ${pages}`;
}

export function assignedPermissionCount(assigned: number, total: number): string {
  return `${assigned} de ${total}`;
}

export function pageRange(offset: number, limit: number, total: number): string {
  if (total === 0) {
    return "0–0 de 0";
  }
  const start = offset + 1;
  const end = Math.min(offset + limit, total);
  return `${start}–${end} de ${total}`;
}
