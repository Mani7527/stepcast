import { connection } from "next/server";
import { currentUser, enabledProviders } from "@/lib/auth";

/** Who is signed in, and which sign-in options this site offers (none until they are configured). */
export async function GET(req: Request) {
  await connection();
  const user = currentUser(req);
  return Response.json(
    { user: user && { name: user.name, picture: user.picture }, providers: enabledProviders() },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
