import type { Metadata } from "next";
import { LiveRoomLoader } from "@/components/live/LiveRoom";

export const metadata: Metadata = {
  title: "Interview room · Codrill Live",
  robots: { index: false, follow: false },
};

export default function LiveRoomPage() {
  return <LiveRoomLoader />;
}
