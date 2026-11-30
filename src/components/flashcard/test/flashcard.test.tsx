import "@testing-library/jest-dom";

import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { Flashcard } from "@/components/flashcard/flashcard";
import { FlashcardWithDeck, ParadigmFlashcardBack } from "@/types/flashcards";

import {
  analysisFlashcardFixture,
  simpleFlashcardFixture,
  wordFlashcardFixture,
} from "./flashcard.fixture";

jest.mock("@/components/flashcard/update-flashcard-dialog", () => ({
  UpdateFlashcardDialog: () => null,
}));
jest.mock("@/components/translation/word-details-dialog", () => ({
  WordDetailsDialog: ({ trigger }: { trigger: React.ReactNode }) => trigger,
}));

const withDeck = (card: typeof simpleFlashcardFixture): FlashcardWithDeck => ({
  ...card,
  deck: { id: 1, name: "Default", userId: "user-1" },
});

const renderCard = (card: typeof simpleFlashcardFixture) =>
  render(
    <Flashcard
      flashcard={withDeck(card)}
      isOwner
      onDelete={jest.fn()}
      onUpdate={jest.fn()}
    />,
  );

describe("Flashcard", () => {
  /**
   * The inconsistency this replaces: only `word` cards got a "View
   * Inflections" button, so an `analysis` card's per-token breakdown was
   * unreachable from the list even though it was right there in the data.
   */
  it("offers the same disclosure for a paradigm card and an analysis card", async () => {
    const user = userEvent.setup();

    const { unmount } = renderCard(wordFlashcardFixture);
    const forms = screen.getByRole("button", { name: /Forms \(2\)/ });
    expect(forms).toHaveAttribute("aria-expanded", "false");
    await user.click(forms);
    expect(forms).toHaveAttribute("aria-expanded", "true");
    unmount();

    renderCard(analysisFlashcardFixture);
    const breakdown = screen.getByRole("button", { name: /Breakdown \(2\)/ });
    expect(breakdown).toHaveAttribute("aria-expanded", "false");
    await user.click(breakdown);
    expect(breakdown).toHaveAttribute("aria-expanded", "true");
  });

  /**
   * A noun's gender is inherent to the lexeme, so it appears on none of the
   * forms behind the disclosure — and the table is rendered without its own
   * header here. The card has to say it, or the list never does.
   */
  it("states the part of speech and inherent gender of a word card", () => {
    renderCard(wordFlashcardFixture);

    expect(screen.getByText("Noun · Masculine")).toBeInTheDocument();
  });

  it("names the part of speech alone when the lexeme has no gender", () => {
    renderCard({
      ...wordFlashcardFixture,
      back: {
        ...wordFlashcardFixture.back,
        type: "word",
        paradigm: {
          ...(wordFlashcardFixture.back as ParadigmFlashcardBack).paradigm,
          lemma: "ножницы",
          lemmaFeatures: [],
        },
      },
    });

    expect(screen.getByText("Noun")).toBeInTheDocument();
  });

  it("says nothing about a phrase card, which has no lexeme behind it", () => {
    renderCard(simpleFlashcardFixture);

    expect(screen.queryByText(/Noun|Verb|Masculine/)).not.toBeInTheDocument();
  });

  it("renders no disclosure for a phrase card, which has nothing behind it", () => {
    renderCard(simpleFlashcardFixture);

    expect(
      screen.queryByRole("button", { name: /Forms|Breakdown/ }),
    ).not.toBeInTheDocument();
  });

  it("no longer shows the old paradigm-only button", () => {
    renderCard(wordFlashcardFixture);

    expect(
      screen.queryByRole("button", { name: /View Inflections/i }),
    ).not.toBeInTheDocument();
  });

  /**
   * The table is not cheap and a page holds twenty-five of these, so it must
   * not be mounted merely because the card is on screen.
   */
  it("keeps the detail unmounted until it is asked for", async () => {
    const user = userEvent.setup();
    renderCard(wordFlashcardFixture);

    expect(screen.queryByRole("table")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Forms/ }));

    expect(screen.getByRole("table")).toBeInTheDocument();
  });

  it("hides the owner controls on someone else's card", () => {
    render(
      <Flashcard
        flashcard={withDeck(wordFlashcardFixture)}
        isOwner={false}
        onDelete={jest.fn()}
        onUpdate={jest.fn()}
      />,
    );

    expect(
      screen.queryByRole("button", { name: /Delete flashcard/i }),
    ).not.toBeInTheDocument();
    // The detail is still reachable; it is not an owner-only affordance.
    expect(screen.getByRole("button", { name: /Forms/ })).toBeInTheDocument();
  });

  it("flags a struggling card and offers suspend and reset", async () => {
    const user = userEvent.setup();
    const onToggleSuspend = jest.fn();
    const onReset = jest.fn();
    const card = {
      ...withDeck(simpleFlashcardFixture),
      studyCard: 9,
      leech: true,
    };

    render(
      <Flashcard
        flashcard={card}
        isOwner={false}
        onDelete={jest.fn()}
        onUpdate={jest.fn()}
        onToggleSuspend={onToggleSuspend}
        onReset={onReset}
      />,
    );

    expect(screen.getByText("Struggling")).toBeInTheDocument();
    // Study state is the caller's own, so non-owners get these too.
    await user.click(screen.getByRole("button", { name: "Suspend card" }));
    await user.click(
      screen.getByRole("button", { name: "Reset learning progress" }),
    );
    expect(onToggleSuspend).toHaveBeenCalledWith(card);
    expect(onReset).toHaveBeenCalledWith(card);
  });

  it("hides study controls for a card that is not being studied", () => {
    render(
      <Flashcard
        flashcard={withDeck(simpleFlashcardFixture)}
        isOwner
        onDelete={jest.fn()}
        onUpdate={jest.fn()}
        onToggleSuspend={jest.fn()}
        onReset={jest.fn()}
      />,
    );

    expect(
      screen.queryByRole("button", { name: "Suspend card" }),
    ).not.toBeInTheDocument();
  });
});
