"use client";

import React from "react";
import { Loader2, Search } from "lucide-react";
import toast from "react-hot-toast";

import { useProfile } from "@/components/dashboard/profile-provider";
import {
  FlashcardStatusFilter,
  useFlashcardPages,
} from "@/components/flashcard/use-flashcard-pages";
import { TranslitToggle } from "@/components/translit/translit-toggle";
import { useTranslit } from "@/components/translit/use-translit";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirmation-provider";
import { InfiniteScrollSentinel } from "@/components/ui/infinite-scroll-sentinel";
import { Input } from "@/components/ui/input";
import {
  deleteFlashcard,
  resetFlashcardSchedule,
  setFlashcardSuspended,
} from "@/lib/flashcards";
import { FlashcardWithDeck } from "@/types/flashcards";

import { Flashcard } from "./flashcard";

const STATUS_FILTERS: { value: FlashcardStatusFilter; label: string }[] = [
  { value: undefined, label: "All" },
  { value: "leech", label: "Struggling" },
  { value: "suspended", label: "Suspended" },
];

interface FlashcardListProps {
  initialStatus?: FlashcardStatusFilter;
}

export function FlashcardList({ initialStatus }: FlashcardListProps = {}) {
  const profile = useProfile();
  const confirm = useConfirm();
  const {
    items,
    hasMore,
    isLoading,
    isLoadingMore,
    error,
    loadMore,
    search,
    setSearch,
    status,
    setStatus,
    remove,
    replace,
  } = useFlashcardPages(initialStatus);
  const translit = useTranslit();

  const handleDelete = (id: number) => {
    confirm({
      title: "Delete flashcard",
      description:
        "This removes the card and its review history. It cannot be undone.",
      confirmText: "Delete",
      confirmVariant: "destructive",
      onConfirm: async () => {
        try {
          await deleteFlashcard(id);
          remove(id);
          toast.success("Flashcard deleted");
        } catch (err) {
          const message =
            err instanceof Error ? err.message : "Failed to delete flashcard";
          toast.error(message);
        }
      },
    });
  };

  // A card that no longer matches the active filter leaves the list.
  const applyStudyChange = (card: FlashcardWithDeck) => {
    const matches =
      status === undefined ||
      (status === "leech" && card.leech) ||
      (status === "suspended" && card.suspended);
    if (matches) replace(card);
    else remove(card.id);
  };

  const handleToggleSuspend = async (card: FlashcardWithDeck) => {
    const suspended = !card.suspended;
    try {
      await setFlashcardSuspended(card.id, suspended);
      applyStudyChange({ ...card, suspended });
      toast.success(suspended ? "Card suspended" : "Card resumed");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update card");
    }
  };

  const handleReset = (card: FlashcardWithDeck, description?: string) => {
    confirm({
      title: "Reset learning progress",
      description:
        description ??
        "The card goes back to new and is scheduled from scratch. Review history is kept.",
      confirmText: "Reset",
      onConfirm: async () => {
        try {
          await resetFlashcardSchedule(card.id);
          applyStudyChange({ ...card, leech: false, suspended: false });
          toast.success("Card reset");
        } catch (err) {
          toast.error(
            err instanceof Error ? err.message : "Failed to reset card",
          );
        }
      },
    });
  };

  const handleUpdate = (card: FlashcardWithDeck) => {
    replace(card);
    // Its difficulty was earned by the old wording, so offer a fresh start.
    if (card.leech) {
      handleReset(
        card,
        "You rewrote a struggling card. Reset its progress so it is scheduled from scratch?",
      );
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2" role="group" aria-label="Filter flashcards">
        {STATUS_FILTERS.map((filter) => (
          <Button
            key={filter.label}
            size="sm"
            variant={status === filter.value ? "default" : "outline"}
            aria-pressed={status === filter.value}
            onClick={() => setStatus(filter.value)}
          >
            {filter.label}
          </Button>
        ))}
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          placeholder="Search your cards..."
          value={search}
          onChange={(e) => setSearch(translit.convert(search, e.target.value))}
          aria-label="Search flashcards"
          className="h-11 pl-9 pr-12"
        />
        <TranslitToggle
          enabled={translit.enabled}
          onToggle={translit.toggle}
          className="absolute right-1 top-1/2 -translate-y-1/2"
        />
      </div>

      {error && (
        <Card className="border-destructive">
          <CardContent className="pt-6">
            <p className="text-destructive">{error}</p>
          </CardContent>
        </Card>
      )}

      {isLoading && (
        <div className="flex justify-center py-8">
          <Loader2
            className="h-8 w-8 animate-spin text-muted-foreground"
            aria-label="Loading flashcards"
          />
        </div>
      )}

      {!isLoading && items.length === 0 && !error && (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-muted-foreground">
              {search
                ? `No cards match "${search}".`
                : status === "leech"
                  ? "No struggling cards. Nice."
                  : status === "suspended"
                    ? "No suspended cards."
                    : "No cards yet. Add them from the dictionary or while translating."}
            </p>
          </CardContent>
        </Card>
      )}

      {items.length > 0 && (
        <div className="space-y-3">
          {items.map((flashcard) => (
            <Flashcard
              key={flashcard.id}
              flashcard={flashcard}
              isOwner={profile.id === flashcard.deck?.userId}
              onDelete={handleDelete}
              onUpdate={handleUpdate}
              onToggleSuspend={handleToggleSuspend}
              onReset={handleReset}
            />
          ))}
        </div>
      )}

      {!isLoading && hasMore && (
        <InfiniteScrollSentinel
          onLoadMore={loadMore}
          isLoading={isLoadingMore}
        />
      )}
    </div>
  );
}
