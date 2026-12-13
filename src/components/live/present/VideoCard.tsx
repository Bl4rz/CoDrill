"use client";

import { useState } from "react";
import { embedUrl, type VideoResource } from "@/lib/live/present/resources";

/**
 * A curated video. Nothing is requested from YouTube until the learner presses Play: the page itself loads no
 * thumbnail and no player. The video is shown with YouTube's own embedded player, in a sandboxed frame, from
 * the privacy-enhanced domain, and we always show who made it and link to the original.
 */
export function VideoCard({ video, active = true }: { video: VideoResource; active?: boolean }) {
  const [playing, setPlaying] = useState(false);
  // Leaving the tab stops the video and its sound. Coming back shows the Play button again.
  const showPlayer = playing && active;
  return (
    <div className="flex flex-col gap-3">
      <div className="relative aspect-video w-full border-[3px] border-line bg-shade">
        {showPlayer ? (
          <iframe
            src={embedUrl(video)}
            title={`${video.title}, by ${video.attribution.author}`}
            className="absolute inset-0 h-full w-full"
            allow="fullscreen; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox"
          />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center">
            <p className="font-medium">{video.title}</p>
            <p className="text-sm text-mute">by {video.attribution.author}</p>
            <button type="button" onClick={() => setPlaying(true)} className="min-h-11 border-[3px] border-amber bg-amber px-5 font-bold text-ink hover:bg-amber-l">
              Play video
            </button>
          </div>
        )}
      </div>
      <p className="text-sm text-mute" role="note">
        Pressing Play loads the video from YouTube (youtube-nocookie.com). YouTube then sees your IP address and browser details, as with any video you watch. Nothing from your interview is sent. If you have your microphone on, it may hear the video, so mute it first.
      </p>
      <p className="text-sm">
        <a href={video.url} target="_blank" rel="noopener noreferrer" className="text-amber underline">
          Open on YouTube
        </a>{" "}
        <span className="text-mute">· Made by {video.attribution.author}. Not made by Codrill. We checked on {video.availability.checkedAt} that it is public and can be embedded; a person has not reviewed it.</span>
      </p>
    </div>
  );
}
