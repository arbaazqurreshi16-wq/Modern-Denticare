import { clearHistory, getSession, loadHistory } from "@/lib/ayan/memory";
import { sameOrigin } from "@/lib/ayan/guard";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  return Response.json({ messages: session ? await loadHistory(session) : [] });
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "Not allowed." }, { status: 403 });
  const session = await getSession();
  if (!session) return Response.json({ error: "Please log in." }, { status: 401 });
  return (await clearHistory(session)) ? Response.json({ ok: true }) : Response.json({ error: "Could not clear." }, { status: 500 });
}
