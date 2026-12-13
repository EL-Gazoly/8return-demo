import { NextResponse } from "next/server";
import { devOutbox } from "@/server/email";

/** Development/test aid: the emails the console transport has "sent". Disabled in production. */
export function GET(): NextResponse {
  if (process.env.NODE_ENV === "production") return new NextResponse("Not found", { status: 404 });
  return NextResponse.json(devOutbox());
}
