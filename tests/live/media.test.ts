import { describe, expect, it } from "vitest";
import { classifyMediaError, describeFailure } from "@/lib/live/media";

const named = (name: string) => Object.assign(new Error(name), { name });

describe("media errors", () => {
  it("maps browser errors to the right failure", () => {
    expect(classifyMediaError(named("NotAllowedError"))).toBe("blocked");
    expect(classifyMediaError(named("PermissionDeniedError"))).toBe("blocked");
    expect(classifyMediaError(named("NotFoundError"))).toBe("missing");
    expect(classifyMediaError(named("NotReadableError"))).toBe("busy");
    expect(classifyMediaError(named("SomethingElse"))).toBe("error");
    expect(classifyMediaError(undefined)).toBe("error");
  });

  it("explains each failure in plain words and always says the interview can continue or how to fix it", () => {
    expect(describeFailure("microphone", "blocked")).toMatch(/lock or site icon/);
    expect(describeFailure("camera", "blocked")).toMatch(/without it/);
    expect(describeFailure("camera", "missing")).toMatch(/No camera was found/);
    expect(describeFailure("microphone", "busy")).toMatch(/another app/);
    expect(describeFailure("microphone", "insecure")).toMatch(/https/);
  });
});
