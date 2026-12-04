// Forwards /api/* and /v1/* to the AstralSync server named by BACKEND_URL
// (a Vercel environment variable, so the address is not stored in the repository).
export const config = { runtime: "edge" };

const DROP_REQUEST = ["host", "connection", "content-length"];
const DROP_RESPONSE = ["content-encoding", "content-length", "transfer-encoding", "connection"];

export default async function handler(request) {
  const backend = (process.env.BACKEND_URL || "").replace(/\/+$/, "");
  if (!backend) {
    return json(503, "backend_not_configured", "BACKEND_URL is not set on this deployment.");
  }

  const incoming = new URL(request.url);
  const path = incoming.searchParams.get("path") || "";
  if (!/^(api|v1)\//.test(path)) {
    return json(404, "not_found", "Not found.");
  }
  incoming.searchParams.delete("path");
  const query = incoming.searchParams.toString();
  const target = `${backend}/${path}${query ? `?${query}` : ""}`;

  const headers = new Headers(request.headers);
  for (const name of DROP_REQUEST) headers.delete(name);

  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  let upstream;
  try {
    upstream = await fetch(target, {
      method: request.method,
      headers,
      body: hasBody ? request.body : undefined,
      duplex: hasBody ? "half" : undefined,
      redirect: "manual",
    });
  } catch {
    return json(502, "backend_unreachable", "The AstralSync server did not answer.");
  }

  const out = new Headers(upstream.headers);
  for (const name of DROP_RESPONSE) out.delete(name);
  return new Response(upstream.body, { status: upstream.status, headers: out });
}

function json(status, code, message) {
  return new Response(JSON.stringify({ error: { code, message } }), {
    status,
    headers: { "content-type": "application/json" },
  });
}
