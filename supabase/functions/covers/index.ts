const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const ALLOWED_HOSTS = new Set([
  "books.google.com",
  "books.googleusercontent.com",
  "covers.openlibrary.org",
  "archive.org",
]);
const ALLOWED_SUFFIXES = [".archive.org"];
const MAX_BYTES = 6 * 1024 * 1024;
const MAX_REDIRECTS = 4;

function hostAllowed(host: string | null): boolean {
  const h = (host || "").toLowerCase();
  return ALLOWED_HOSTS.has(h) || ALLOWED_SUFFIXES.some((suffix) => h.endsWith(suffix));
}

function highRes(url: string): string {
  const parts = new URL(url);
  if (parts.hostname === "covers.openlibrary.org") {
    return url.replace("-S.jpg", "-L.jpg").replace("-M.jpg", "-L.jpg");
  }
  if (parts.hostname.startsWith("books.google")) {
    parts.searchParams.delete("edge");
    parts.searchParams.delete("fife");
    parts.searchParams.set("fife", "w800-h1200");
    return parts.toString();
  }
  return url;
}

async function fetchImage(url: string): Promise<Response | null> {
  let current = url;
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const parts = new URL(current);
    if (parts.protocol !== "https:" || !hostAllowed(parts.hostname)) return null;
    const res = await fetch(current, { redirect: "manual" });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) return null;
      current = new URL(location, current).toString();
      continue;
    }
    const contentType = res.headers.get("content-type") || "";
    if (!res.ok || !contentType.startsWith("image/")) return null;
    const buffer = await res.arrayBuffer();
    if (buffer.byteLength > MAX_BYTES) return null;
    return new Response(buffer, { headers: { "Content-Type": contentType, "Cache-Control": "public, max-age=86400" } });
  }
  return null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  try {
    const url = new URL(req.url).searchParams.get("url") || "";
    if (!url) return new Response(JSON.stringify({ error: "Parâmetro url obrigatório" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const source = url.replace(/^http:/, "https:");
    if (!hostAllowed(new URL(source).hostname)) {
      return new Response(JSON.stringify({ error: "Origem de capa não permitida" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    let image = await fetchImage(highRes(source));
    if (!image && highRes(source) !== source) image = await fetchImage(source);
    if (!image) return new Response(JSON.stringify({ error: "Capa indisponível" }), { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    return image;
  } catch (err) {
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : "Erro inesperado" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
