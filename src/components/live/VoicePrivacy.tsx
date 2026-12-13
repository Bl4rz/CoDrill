/**
 * What happens to your voice and camera, in plain words. Every line here describes what the code actually does;
 * if a speech provider or the AI provider is ever changed, change this too (see src/lib/voice/stt.ts).
 */
export function VoicePrivacy({ compact = false }: { compact?: boolean }) {
  const body = (
    <div className="flex flex-col gap-3 text-sm leading-relaxed">
      <section aria-label="Stays on your device">
        <h3 className="font-display text-xs font-bold uppercase tracking-widest text-green">Stays on your device</h3>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-mute">
          <li>
            <b className="text-paper">Camera:</b> shown only to you. It is never recorded, uploaded or sent to the AI, and nothing analyses your face, expression, eye contact or appearance.
          </li>
          <li>
            <b className="text-paper">Microphone audio:</b> Codrill never receives, records or stores it. The level meter runs in your browser.
          </li>
          <li>
            <b className="text-paper">&quot;Better voice&quot;</b> (optional, about 330 MB): the interviewer&apos;s voice is made on your own device. Nothing about it leaves.
          </li>
          <li>Your interview, code and whiteboard are saved in this browser only, so a reload can bring you back.</li>
        </ul>
      </section>

      <section aria-label="Sent to other services">
        <h3 className="font-display text-xs font-bold uppercase tracking-widest text-amber">Sent to other services</h3>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-mute">
          <li>
            <b className="text-paper">Turning your speech into text</b> is done by your browser&apos;s built-in recognition. In Chrome and Edge your audio is sent to Google&apos;s or Microsoft&apos;s speech service, and in Safari to Apple&apos;s.
            Codrill does not control that service. In hands-free mode the microphone is listening the whole time you are unmuted (except while the interviewer speaks), and Mute stops it. If you don&apos;t want that, stay muted and type instead.
          </li>
          <li>
            <b className="text-paper">The text of what you say or type</b>, and your code while the editor is shared, is sent to Codrill&apos;s server and on to its AI provider to write the interviewer&apos;s reply. Codrill does not save it on its server. The AI provider handles it under its own terms.
          </li>
          <li>
            <b className="text-paper">The interviewer&apos;s spoken voice</b> (unless you use Better voice or your browser&apos;s own voice) is made by a text-to-speech service that receives only the interviewer&apos;s words, never yours.
          </li>
          <li>
            <b className="text-paper">A video in the Learn tab</b> is loaded from YouTube only when you press Play. YouTube then sees your IP address and browser details, like any video. Nothing from your interview is sent to it. The demonstrations, illustrations and code examples are part of Codrill and contact nothing.
          </li>
        </ul>
      </section>

      <section aria-label="What is never done">
        <h3 className="font-display text-xs font-bold uppercase tracking-widest">What is never done</h3>
        <p className="mt-1 text-mute">
          Your voice and camera are never scored. Nothing judges your accent, how you look, your emotions, your eye contact or your personality. Feedback is based on what you said and typed, your code, and your test results.
        </p>
      </section>

      <p className="text-mute">
        <b className="text-paper">You can do the whole interview without a microphone or camera.</b> Type in the chat; everything works the same.
      </p>
    </div>
  );
  if (compact) {
    return (
      <details className="border-t-[3px] border-line pt-3 text-xs text-mute">
        <summary className="cursor-pointer font-medium text-paper hover:text-amber">What happens to your voice and camera</summary>
        <div className="mt-3">{body}</div>
      </details>
    );
  }
  return body;
}
