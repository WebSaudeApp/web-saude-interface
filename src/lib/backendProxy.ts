import type { NextApiRequest, NextApiResponse } from "next";
import Logger from "@/services/Logger";

export const backendUrl =
  process.env.WEB_SAUDE_API_URL ?? "https://web-saude-api.onrender.com";

// The free Render plan takes about 45 s to wake the API after idling (43 s
// measured), so the limit leaves room for that and still fails far sooner
// than Node's own default (about 5 minutes). The function limit declared by
// the API routes (`maxDuration: 60`) must stay higher than this.
const BACKEND_TIMEOUT_MS = 55000;

// Failures that happen before the request reaches the API: nothing was
// processed, so it is safe to say the API is unavailable.
const NOT_SENT_CODES = new Set(["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN"]);

// Giving up on the fetch does not stop the API. A request that changes
// something (anything but GET or HEAD) may already have been carried out when
// the proxy times out or the connection drops after sending, so the caller is
// told the outcome is unknown instead of being invited to retry blindly.
const UNCERTAIN_OUTCOME = {
  code: "RESULTADO_INCERTO",
  message:
    "A operação pode ter sido concluída. Confira antes de tentar de novo.",
};

// Node's fetch puts the network error code (ECONNREFUSED...) in `cause`.
function networkErrorCode(error: unknown) {
  const cause = (error as { cause?: { code?: unknown } } | null)?.cause;
  return typeof cause?.code === "string" ? cause.code : undefined;
}

export async function proxyToBackend(
  req: NextApiRequest,
  res: NextApiResponse,
  path: string,
  // Query keys that belong to the page route (like [id]) and must not be
  // forwarded: the API rejects unknown query parameters.
  omitQuery: string[] = [],
) {
  try {
    const query = new URLSearchParams();
    Object.entries(req.query).forEach(([key, value]) => {
      if (typeof value === "string" && !omitQuery.includes(key)) {
        query.set(key, value);
      }
    });

    const url = `${backendUrl}${path}${query.size ? `?${query}` : ""}`;
    const response = await fetch(url, {
      method: req.method,
      headers: {
        "Content-Type": "application/json",
        ...(req.headers.authorization
          ? { Authorization: req.headers.authorization }
          : {}),
      },
      body: req.method === "GET" ? undefined : JSON.stringify(req.body ?? {}),
      signal: AbortSignal.timeout(BACKEND_TIMEOUT_MS),
    });

    const payload = await response.json().catch(() => ({}));
    res.status(response.status).json(payload);
  } catch (error) {
    const timedOut =
      error instanceof DOMException && error.name === "TimeoutError";
    const changesState = req.method !== "GET" && req.method !== "HEAD";
    const notSent = NOT_SENT_CODES.has(networkErrorCode(error) ?? "");

    // Method and route only: the body may carry a password.
    Logger.error(
      `Falha ao falar com o backend: ${req.method} ${path}`,
      error instanceof Error ? `${error.name}: ${error.message}` : error,
    );

    if (changesState && !notSent) {
      res.status(timedOut ? 504 : 502).json(UNCERTAIN_OUTCOME);
      return;
    }
    if (timedOut) {
      res.status(504).json({ message: "Backend demorou para responder" });
      return;
    }
    res.status(502).json({ message: "Backend indisponível" });
  }
}
