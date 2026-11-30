import { and, eq, sql } from "drizzle-orm";

import { db } from "@/db/connect";
import { flashcardStudy, reviewLogs } from "@/db/schemas/schema";

/**
 * A leech is a card the scheduler cannot fix on its own: it keeps being
 * forgotten, so FSRS pins its difficulty near 10 and it returns every few
 * days indefinitely. The remedy is a rewrite, not more repetition.
 *
 * Server-only. The `review_log` rows are reached through `flashcard_study`,
 * so callers must already have scoped that table to the requesting user.
 */
export const LEECH_AGAIN_THRESHOLD = 4;
export const LEECH_WINDOW_DAYS = 30;

/**
 * Again ratings in the window, ignoring anything before the last reset.
 * Columns are naive UTC, hence `now() at time zone 'UTC'`.
 */
export const recentAgainCount = sql<number>`(
  select count(*) from ${reviewLogs}
  where ${reviewLogs.flashcardStudyId} = ${flashcardStudy.id}
    and ${reviewLogs.rating} = 'Again'
    and ${reviewLogs.review} >= greatest(
      (now() at time zone 'UTC') - make_interval(days => ${LEECH_WINDOW_DAYS}),
      coalesce(${flashcardStudy.resetAt}, '-infinity'::timestamp)
    )
)`.mapWith(Number);

/** Boolean form of the rule, usable in both `select` and `where`. */
export const isLeech = sql<boolean>`(${recentAgainCount} >= ${LEECH_AGAIN_THRESHOLD})`;

/** Whether one user's study row is currently a leech. */
export async function studyCardIsLeech(
  studyCardId: number,
  userId: string,
): Promise<boolean> {
  const [row] = await db
    .select({ leech: isLeech })
    .from(flashcardStudy)
    .where(
      and(
        eq(flashcardStudy.id, studyCardId),
        eq(flashcardStudy.userId, userId),
      ),
    )
    .limit(1);
  return row?.leech ?? false;
}
