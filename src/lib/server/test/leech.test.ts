/**
 * @jest-environment node
 */
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";

import {
  decks,
  flashcards,
  flashcardStudy,
  reviewLogs,
} from "@/db/schemas/schema";
import { createTestDb, TestDb } from "@/db/test/test-db";
import { emptyScheduledState, processReview } from "@/lib/fsrs";
import { ensureProfile } from "@/lib/server/ensure-profile";
import { studyCardIsLeech } from "@/lib/server/leech";
import { countDueAndNew } from "@/lib/server/stats";
import { Rating } from "@/types/fsrs";

let mockDb: TestDb;
jest.mock("@/db/connect", () => ({
  get db() {
    return mockDb;
  },
}));

beforeAll(async () => {
  mockDb = await createTestDb();
});
afterAll(() => mockDb.$client.close());

const DAY = 24 * 60 * 60 * 1000;

/** A fresh user with one card in their default deck; returns the study row. */
async function seedCard() {
  const userId = randomUUID();
  await ensureProfile(userId);
  const [deck] = await mockDb
    .select()
    .from(decks)
    .where(eq(decks.userId, userId));
  const [card] = await mockDb
    .insert(flashcards)
    .values({
      deckId: deck.id,
      front: "важный",
      back: { type: "phrase", translation: "wichtig" },
    })
    .returning();
  // Created by the `on_flashcard_created` trigger.
  const [study] = await mockDb
    .select()
    .from(flashcardStudy)
    .where(eq(flashcardStudy.flashcardId, card.id));
  return { userId, study };
}

async function review(studyId: number, rating: Rating, at: Date) {
  const { reviewLog } = processReview(emptyScheduledState(at), rating, at);
  await mockDb
    .insert(reviewLogs)
    .values({ ...reviewLog, flashcardStudyId: studyId });
}

async function again(studyId: number, times: number, at = new Date()) {
  for (let i = 0; i < times; i++) await review(studyId, "Again", at);
}

describe("leech detection", () => {
  it("flags a card at four Again ratings, not three", async () => {
    const { userId, study } = await seedCard();
    await again(study.id, 3);
    await review(study.id, "Good", new Date());
    expect(await studyCardIsLeech(study.id, userId)).toBe(false);

    await again(study.id, 1);
    expect(await studyCardIsLeech(study.id, userId)).toBe(true);
  });

  it("ignores Again ratings older than 30 days", async () => {
    const { userId, study } = await seedCard();
    await again(study.id, 3, new Date(Date.now() - 31 * DAY));
    await again(study.id, 3);
    expect(await studyCardIsLeech(study.id, userId)).toBe(false);
  });

  it("ignores Again ratings from before a reset", async () => {
    const { userId, study } = await seedCard();
    await again(study.id, 4, new Date(Date.now() - DAY));
    await mockDb
      .update(flashcardStudy)
      .set({ resetAt: new Date() })
      .where(eq(flashcardStudy.id, study.id));
    expect(await studyCardIsLeech(study.id, userId)).toBe(false);
  });

  it("never reports another user's card", async () => {
    const { study } = await seedCard();
    await again(study.id, 4);
    expect(await studyCardIsLeech(study.id, randomUUID())).toBe(false);
  });
});

describe("suspension", () => {
  it("removes a card from the due and new counts", async () => {
    const { userId, study } = await seedCard();
    expect(await countDueAndNew(userId)).toEqual({ due: 0, new: 1 });

    await mockDb
      .update(flashcardStudy)
      .set({ suspendedAt: new Date() })
      .where(eq(flashcardStudy.id, study.id));
    expect(await countDueAndNew(userId)).toEqual({ due: 0, new: 0 });
  });
});
