import { NextResponse } from "next/server";
import { setDevEmailOutage } from "@/server/email";

/** Development/test aid: POST {"failing": true|false} to simulate an email provider outage. */
export async function POST(request: Request): Promise<NextResponse> {
  if (process.env.NODE_ENV === "production") return new NextResponse("Not found", { status: 404 });
  const body = (await request.json().catch(() => ({}))) as { failing?: unknown };
  setDevEmailOutage(body.failing === true);
  return NextResponse.json({ failing: body.failing === true });
}
