"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { classifyMediaError, describeFailure, type DeviceFailure } from "./media";

export type DeviceState = "off" | "requesting" | "on" | "failed";

export interface DeviceStatus {
  state: DeviceState;
  failure: DeviceFailure | null;
  message: string | null;
}

const OFF: DeviceStatus = { state: "off", failure: null, message: null };

/**
 * The candidate's microphone and camera. Both start OFF and only turn on when the person clicks.
 *  - The microphone stream is used for a level meter and to confirm the device works. Nothing is recorded.
 *  - The camera stream is only ever shown back to the person in a <video>. It is never recorded,
 *    uploaded or sent to the AI.
 * Streams are stopped when switched off and when the page unmounts.
 */
export function useMediaDevices() {
  const [mic, setMic] = useState<DeviceStatus>(OFF);
  const [cam, setCam] = useState<DeviceStatus>(OFF);
  const [level, setLevel] = useState(0);
  const [videoStream, setVideoStream] = useState<MediaStream | null>(null);
  const audioRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const meterRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopMeter = useCallback(() => {
    if (meterRef.current) clearInterval(meterRef.current);
    meterRef.current = null;
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    setLevel(0);
  }, []);

  const disableMic = useCallback(() => {
    audioRef.current?.getTracks().forEach((t) => t.stop());
    audioRef.current = null;
    stopMeter();
    setMic(OFF);
  }, [stopMeter]);

  const disableCam = useCallback(() => {
    videoRef.current?.getTracks().forEach((t) => t.stop());
    videoRef.current = null;
    setVideoStream(null);
    setCam(OFF);
  }, []);

  const fail = (kind: "microphone" | "camera", failure: DeviceFailure): DeviceStatus => ({
    state: "failed",
    failure,
    message: describeFailure(kind, failure),
  });

  const unavailable = (kind: "microphone" | "camera"): DeviceFailure | null => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      return window.isSecureContext === false ? "insecure" : "unsupported";
    }
    void kind;
    return null;
  };

  const enableMic = useCallback(async () => {
    const blocked = unavailable("microphone");
    if (blocked) return setMic(fail("microphone", blocked));
    setMic({ state: "requesting", failure: null, message: null });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      audioRef.current = stream;
      setMic({ state: "on", failure: null, message: null });
      // A simple level meter so the person can see the microphone is picking them up.
      try {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new Ctor();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        ctx.createMediaStreamSource(stream).connect(analyser);
        audioCtxRef.current = ctx;
        const data = new Uint8Array(analyser.fftSize);
        meterRef.current = setInterval(() => {
          if (document.hidden) return;
          analyser.getByteTimeDomainData(data);
          let peak = 0;
          for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i] - 128));
          setLevel(Math.min(1, peak / 64));
        }, 100);
      } catch {
        // The mic works even if the meter can't start.
      }
      // If the device is unplugged or taken away, say so instead of showing a dead mic.
      stream.getAudioTracks()[0]?.addEventListener("ended", () => {
        audioRef.current = null;
        stopMeter();
        setMic(fail("microphone", "disconnected"));
      });
    } catch (err) {
      setMic(fail("microphone", classifyMediaError(err)));
    }
  }, [stopMeter]);

  const enableCam = useCallback(async () => {
    const blocked = unavailable("camera");
    if (blocked) return setCam(fail("camera", blocked));
    setCam({ state: "requesting", failure: null, message: null });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" } });
      videoRef.current = stream;
      setVideoStream(stream);
      setCam({ state: "on", failure: null, message: null });
      stream.getVideoTracks()[0]?.addEventListener("ended", () => {
        videoRef.current = null;
        setVideoStream(null);
        setCam(fail("camera", "disconnected"));
      });
    } catch (err) {
      setCam(fail("camera", classifyMediaError(err)));
    }
  }, []);

  const toggleMic = useCallback(() => (mic.state === "on" ? disableMic() : void enableMic()), [mic.state, disableMic, enableMic]);
  const toggleCam = useCallback(() => (cam.state === "on" ? disableCam() : void enableCam()), [cam.state, disableCam, enableCam]);

  const stopAll = useCallback(() => {
    disableMic();
    disableCam();
  }, [disableMic, disableCam]);

  useEffect(() => stopAll, [stopAll]);

  return { mic, cam, level, videoStream, toggleMic, toggleCam, enableMic, enableCam, disableMic, disableCam, stopAll };
}

export type MediaDevicesApi = ReturnType<typeof useMediaDevices>;
