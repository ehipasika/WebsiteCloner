import { NextResponse } from "next/server";

import { siteCopy } from "@/content/siteCopy";

export function GET() {
  return NextResponse.json(siteCopy, {
    headers: {
      "Cache-Control": "public, max-age=0, must-revalidate",
    },
  });
}
