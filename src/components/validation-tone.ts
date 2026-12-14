export function validationTone(status: string): "ok" | "muted" | "danger" {
  if (status === "VALID") {
    return "ok";
  }
  if (status === "NOT_FOUND" || status === "ERROR") {
    return "danger";
  }
  return "muted";
}
