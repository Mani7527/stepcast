import { cookie, SESSION_COOKIE } from "@/lib/auth";

export async function POST(req: Request) {
  return Response.json({ ok: true }, { headers: { "Set-Cookie": cookie(req, SESSION_COOKIE, "", 0) } });
}
