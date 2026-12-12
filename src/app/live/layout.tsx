import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Codrill Live",
  description: "A practice remote coding interview with an AI interviewer, a shared Python editor, tests and feedback.",
};

export default function LiveLayout({ children }: LayoutProps<"/live">) {
  return children;
}
