const sensitive =
  /(?:^|[^a-z0-9])(?:oauth2?|authorize|login|log-in|signin|sign-in|logout|auth|password|passwd|reset|otp|token|secret|session|checkout|banking|payment|medical|webmail|mail|wallet|account|callback|sso)(?:$|[^a-z0-9])|@|[a-z0-9_-]{32,}|\d{12}/i;
export function clean(
  raw: string,
  title: string | null = "",
  exclude: string[] = [],
  allow: string[] = [],
) {
  try {
    const u = new URL(raw),
      domain = u.hostname.toLowerCase().replace(/\.+$/, "");
    const matches = (s: string) => domain === s || domain.endsWith("." + s);
    if (
      !/^https?:$/.test(u.protocol) ||
      u.username ||
      u.password ||
      u.port ||
      !domain.includes(".") ||
      /^\d+(\.\d+){3}$|\.(local|internal|lan|home)$/.test(domain) ||
      exclude.some(matches) ||
      (allow.length && !allow.some(matches))
    )
      return null;
    u.hostname = domain;
    u.search = "";
    u.hash = "";
    const path = decodeURIComponent(u.pathname);
    if (
      sensitive.test(domain + path) ||
      /[?#%\\\x00-\x1F]/.test(path) ||
      u.href.length > 2048
    )
      return null;
    return {
      url: u.href,
      domain,
      title:
        title && !sensitive.test(title) && !/[?#=\x00-\x1f]/.test(title)
          ? title.slice(0, 256)
          : null,
    };
  } catch {
    return null;
  }
}
export function origin(raw: string) {
  const u = new URL(raw);
  if (
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    u.pathname !== "/" ||
    !(
      u.protocol === "https:" ||
      (u.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname))
    )
  )
    throw Error("Use an HTTPS server origin or HTTP on localhost");
  return u.origin;
}
