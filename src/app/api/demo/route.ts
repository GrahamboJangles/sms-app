import { db } from "@/db";
import { demos } from "@/db/schema";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
async function session() {
  const jar = await cookies();
  let id = jar.get("sms-demo")?.value;
  if (!id || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)) {
    id = crypto.randomUUID();
    jar.set("sms-demo", id, {
      httpOnly: true,
      sameSite: "strict",
      maxAge: 2592000,
      path: "/",
    });
  }
  return id;
}
export async function GET() {
  const [row] = await db
    .select()
    .from(demos)
    .where(eq(demos.id, await session()));
  return Response.json(row?.threads ?? null);
}
export async function POST(r: Request) {
  const id = await session();
  const text = await r.text();
  if (text.length > 5000000) return new Response(null, { status: 413 });
  const threads = JSON.parse(text);
  if (
    !Array.isArray(threads) ||
    !threads.length ||
    threads.some(
      (t) => typeof t?.name !== "string" || !Array.isArray(t.messages),
    )
  )
    return new Response(null, { status: 400 });
  await db
    .insert(demos)
    .values({ id, threads })
    .onConflictDoUpdate({ target: demos.id, set: { threads } });
  return Response.json(true);
}
