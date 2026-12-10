export const loginRoute = "/acceso";

export function loginRouteFor(search: string): string {
  const error = new URLSearchParams(search).get("error");
  if (error === "login_failed") {
    return `${loginRoute}?error=login_failed`;
  }
  return loginRoute;
}
