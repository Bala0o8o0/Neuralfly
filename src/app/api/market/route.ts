import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getMarketQuotes } from "@/lib/ai/power";

const MarketRequestSchema = z.object({
  symbols: z.array(z.string().min(1).max(40)).min(1).max(8),
});

/** Free delayed market quotes for Price Watch (no model call, no key). */
export async function POST(req: NextRequest) {
  try {
    const parsed = MarketRequestSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid symbols." }, { status: 400 });
    }
    const result = await getMarketQuotes(parsed.data.symbols);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Prices could not be loaded right now.",
      },
      { status: 502 }
    );
  }
}
