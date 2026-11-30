import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/connect";
import { flashcardStudy } from "@/db/schemas/schema";
import { IdParamSchema, withApiHandler } from "@/lib/api/with-api-handler";
import { emptyScheduledState } from "@/lib/fsrs";

/**
 * POST /api/v1/flashcards/[id]/study/reset - Start the caller's schedule over.
 *
 * For after a rewrite: the old difficulty described the old card. Review
 * history is kept; `resetAt` makes leech detection ignore what came before.
 */
export const POST = withApiHandler(
  {
    paramsSchema: IdParamSchema,
  },
  async ({ params, user }) => {
    const now = new Date();

    // Ownership: the row is the caller's own, matched on `user_id`.
    const [row] = await db
      .update(flashcardStudy)
      .set({
        ...emptyScheduledState(now),
        resetAt: now,
        suspendedAt: null,
        updatedAt: now,
      })
      .where(
        and(
          eq(flashcardStudy.flashcardId, params.id),
          eq(flashcardStudy.userId, user.id),
        ),
      )
      .returning();

    if (!row) {
      return NextResponse.json(
        { error: "Study card not found or not owned by user" },
        { status: 404 },
      );
    }

    return NextResponse.json(row);
  },
);
