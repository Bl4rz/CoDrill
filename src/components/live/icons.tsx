import type { ReactNode } from "react";

// Small square-capped line icons for the control bar. 24px grid, drawn to match the pixel look
// (no rounded joins). Decorative: every button that uses one also has a text label.
function Svg({ children, size = 20 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

type P = { size?: number };
export const MicIcon = (p: P) => (
  <Svg {...p}>
    <rect x="9" y="3" width="6" height="11" />
    <path d="M5 11v1a7 7 0 0 0 14 0v-1M12 19v3M8 22h8" />
  </Svg>
);
export const MicOffIcon = (p: P) => (
  <Svg {...p}>
    <path d="M9 9V6a3 3 0 0 1 6 0v6M15 13a3 3 0 0 1-5.5 1.5M5 11v1a7 7 0 0 0 11 5.7M19 11v1M12 19v3M8 22h8M3 3l18 18" />
  </Svg>
);
export const VideoIcon = (p: P) => (
  <Svg {...p}>
    <rect x="2" y="6" width="14" height="12" />
    <path d="M16 10l6-3v10l-6-3" />
  </Svg>
);
export const VideoOffIcon = (p: P) => (
  <Svg {...p}>
    <path d="M16 10l6-3v10l-6-3M2 6h9M2 6v12h13V14M3 3l18 18" />
  </Svg>
);
export const ShareIcon = (p: P) => (
  <Svg {...p}>
    <rect x="3" y="4" width="18" height="12" />
    <path d="M8 21h8M12 16v5M9 10l3-3 3 3M12 7v6" />
  </Svg>
);
export const CaptionsIcon = (p: P) => (
  <Svg {...p}>
    <rect x="3" y="5" width="18" height="14" />
    <path d="M7 11h3M7 15h5M14 15h3M13 11h4" />
  </Svg>
);
export const ChatIcon = (p: P) => (
  <Svg {...p}>
    <path d="M3 4h18v13H9l-5 4v-4H3z" />
  </Svg>
);
export const BoardIcon = (p: P) => (
  <Svg {...p}>
    <rect x="3" y="4" width="18" height="13" />
    <path d="M7 13l3-4 3 3 4-5M8 21l2-4M16 21l-2-4" />
  </Svg>
);
export const CodeIcon = (p: P) => (
  <Svg {...p}>
    <path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16" />
  </Svg>
);
export const BookIcon = (p: P) => (
  <Svg {...p}>
    <path d="M4 4h7a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4zM20 4h-7v16a2 2 0 0 1 2-2h5z" />
  </Svg>
);
export const FullscreenIcon = (p: P) => (
  <Svg {...p}>
    <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
  </Svg>
);
export const ExitFullscreenIcon = (p: P) => (
  <Svg {...p}>
    <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
  </Svg>
);
export const EndIcon = (p: P) => (
  <Svg {...p}>
    <path d="M3 14c5-5 13-5 18 0l-3 3-3-2v-3c-3-1-6-1-6 0v3l-3 2z" />
  </Svg>
);
export const PlayIcon = (p: P) => (
  <Svg {...p}>
    <path d="M7 4v16l13-8z" />
  </Svg>
);
export const CheckTestsIcon = (p: P) => (
  <Svg {...p}>
    <path d="M4 12l5 5L20 6M4 20h16" />
  </Svg>
);
export const BulbIcon = (p: P) => (
  <Svg {...p}>
    <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10c1 1 1 2 1 3h6c0-1 0-2 1-3a6 6 0 0 0-4-10z" />
  </Svg>
);
export const SendIcon = (p: P) => (
  <Svg {...p}>
    <path d="M3 12L21 4l-6 16-3-7z" />
  </Svg>
);
export const SpeakerIcon = (p: P) => (
  <Svg {...p}>
    <path d="M4 9h4l5-4v14l-5-4H4zM17 8a5 5 0 0 1 0 8" />
  </Svg>
);
export const SpeakerOffIcon = (p: P) => (
  <Svg {...p}>
    <path d="M4 9h4l5-4v14l-5-4H4zM17 9l5 6M22 9l-5 6" />
  </Svg>
);
export const PenIcon = (p: P) => (
  <Svg {...p}>
    <path d="M4 20l1-5L16 4l4 4L9 19zM14 6l4 4" />
  </Svg>
);
export const EraserIcon = (p: P) => (
  <Svg {...p}>
    <path d="M4 15l9-9 7 7-6 6H8zM9 20h11" />
  </Svg>
);
export const UndoIcon = (p: P) => (
  <Svg {...p}>
    <path d="M9 5L4 10l5 5M4 10h10a6 6 0 0 1 0 12h-3" />
  </Svg>
);
export const TrashIcon = (p: P) => (
  <Svg {...p}>
    <path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14" />
  </Svg>
);
export const ClockIcon = (p: P) => (
  <Svg {...p}>
    <rect x="4" y="4" width="16" height="16" />
    <path d="M12 8v5l3 2" />
  </Svg>
);
export const MoreIcon = (p: P) => (
  <Svg {...p}>
    <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="4" />
  </Svg>
);
export const RefreshIcon = (p: P) => (
  <Svg {...p}>
    <path d="M20 8A9 9 0 0 0 5 6L3 8M3 4v4h4M4 16a9 9 0 0 0 15 2l2-2M21 20v-4h-4" />
  </Svg>
);
