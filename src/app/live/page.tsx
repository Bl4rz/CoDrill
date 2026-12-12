import { AppHeader } from "@/components/AppHeader";
import { Lobby } from "@/components/live/Lobby";

const CRUMBS = [{ label: "Home", href: "/" }, { label: "Live" }];

export default function LivePage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6">
      <AppHeader crumbs={CRUMBS} />
      <Lobby />
    </main>
  );
}
