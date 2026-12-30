import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { resolveApproval } from "@/lib/ai/approvals";

const ApprovalSchema = z.object({
  approvalId: z.string().min(1).max(160),
  approved: z.boolean(),
});

export async function POST(req: NextRequest) {
  try {
    const parsed = ApprovalSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid approval request." },
        { status: 400 }
      );
    }
    const found = resolveApproval(
      parsed.data.approvalId,
      parsed.data.approved
    );
    return NextResponse.json({ ok: true, found });
  } catch {
    return NextResponse.json(
      { error: "Approval could not be processed." },
      { status: 400 }
    );
  }
}
