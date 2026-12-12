// Plain-language messages for camera and microphone failures. Pure, so it can be tested without
// a browser: getUserMedia fails in many different ways and each needs a different instruction.
export type DeviceKind = "microphone" | "camera";
export type DeviceFailure = "blocked" | "missing" | "busy" | "disconnected" | "insecure" | "unsupported" | "error";

export function classifyMediaError(err: unknown): DeviceFailure {
  const name = err instanceof DOMException || (err && typeof err === "object" && "name" in err) ? String((err as { name: unknown }).name) : "";
  switch (name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
    case "SecurityError":
      return "blocked";
    case "NotFoundError":
    case "DevicesNotFoundError":
    case "OverconstrainedError":
      return "missing";
    case "NotReadableError":
    case "TrackStartError":
    case "AbortError":
      return "busy";
    default:
      return "error";
  }
}

export function describeFailure(kind: DeviceKind, failure: DeviceFailure): string {
  const noun = kind === "microphone" ? "microphone" : "camera";
  switch (failure) {
    case "blocked":
      return `Your browser is blocking the ${noun}. Click the lock or site icon next to the address bar, allow the ${noun} for this site, then try again. You can still do the whole interview without it.`;
    case "missing":
      return `No ${noun} was found on this device. Plug one in and try again, or continue without it.`;
    case "busy":
      return `The ${noun} is being used by another app or tab. Close that, then try again.`;
    case "disconnected":
      return `Your ${noun} was disconnected. You can keep going by typing in the chat. Plug it back in and turn the ${noun} on again to use it.`;
    case "insecure":
      return `The ${noun} only works on a secure (https) page.`;
    case "unsupported":
      return `This browser can't access the ${noun}. Try a recent Chrome, Edge, Safari or Firefox.`;
    default:
      return `Couldn't start the ${noun}. Try again, or continue without it.`;
  }
}
