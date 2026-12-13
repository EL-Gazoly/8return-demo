import { NextResponse, type NextRequest } from "next/server";
import { verifyBasicAuth } from "@/server/ops-auth";

/** Merchant operations (/ops/**) sits behind HTTP Basic auth (OPS_USER / OPS_PASSWORD). */
export function proxy(request: NextRequest): NextResponse {
  const user = process.env.OPS_USER || "ops";
  const password = process.env.OPS_PASSWORD;
  if (!password || password.length < 8) {
    return new NextResponse("Ops access is not configured: set OPS_PASSWORD (min. 8 characters).", { status: 503 });
  }
  if (!verifyBasicAuth(request.headers.get("authorization"), { user, password })) {
    return new NextResponse("Authentication required", {
      status: 401,
      headers: { "WWW-Authenticate": 'Basic realm="Returns operations", charset="UTF-8"' },
    });
  }
  return NextResponse.next();
}

export const config = { matcher: ["/ops/:path*"] };
