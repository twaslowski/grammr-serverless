import { FlashcardList } from "@/components/flashcard";
import { PageLayout } from "@/components/page-header";

export default async function FlashcardsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  const initialStatus =
    status === "leech" || status === "suspended" ? status : undefined;

  return (
    <PageLayout
      header={{
        title: "Flashcards",
        description:
          "Review and manage your flashcards. Add new cards from translations or inflection tables.",
      }}
    >
      <div className="w-full">
        <FlashcardList initialStatus={initialStatus} />
      </div>
    </PageLayout>
  );
}
