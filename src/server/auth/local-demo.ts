import "server-only";

// Development may point at a hosted database. Only the local practice stack
// may issue demo sessions, even when an explicit flag is present.
export function localDemo(host: string | null) {
  if (process.env.NODE_ENV !== "development" || process.env.VERCEL ||
    process.env.CLUBIQ_LOCAL_DEMO === "0" || !process.env.APP_URL) return null;
  const origin = URL.parse(process.env.APP_URL);
  if (!origin || origin.protocol !== "http:" || !["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname) ||
    origin.host !== host) return null;

  const database = process.env.DATABASE_URL;
  const local = database === "postgresql://clubiq:clubiq-local-only@127.0.0.1:5434/clubiq" ||
    database === "postgresql://clubiq:clubiq-local-only@localhost:5434/clubiq";
  const preview = process.env.CLUBIQ_LOCAL_DEMO === "1" &&
    database === "postgresql://clubiq:clubiq-local-only@db:5432/clubiq";
  if (!local && !preview) return null;

  // Localhost cookies span ports. Keep each dev preview separate from Auth.js
  // and other instances of the app running on the same machine.
  return { origin: origin.origin, cookieName: `clubiq.demo-${origin.port || "80"}` };
}
