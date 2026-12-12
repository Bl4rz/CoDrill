import { PixelLink } from "@/components/pixel/PixelButton";

/** Entry to Codrill Live, the realistic remote-interview mode. Separate from the game: it never touches XP, coins or quests. */
export function LiveCard() {
  return (
    <section aria-labelledby="live-title" className="pixel-panel flex flex-col gap-3 p-5">
      <div>
        <h2 id="live-title" className="pixel-heading text-xl">
          Live interview
        </h2>
        <p className="mt-1 font-display text-sm font-medium uppercase tracking-widest text-green">Practice a remote interview</p>
      </div>
      <p className="text-base">
        Codrill Live: talk with an AI interviewer, write Python in a shared editor, run tests and get feedback. Separate from the game, so it doesn&apos;t change your level.
      </p>
      <PixelLink href="/live" variant="ghost" className="w-full sm:w-fit">
        Open Live
      </PixelLink>
    </section>
  );
}
