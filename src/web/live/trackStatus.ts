import { messages } from "./view.ts";

type Obj = Record<string, any>;

const YELLOW = "bg-yellow-500 text-black [--pulse:var(--color-yellow-200)]";

const TRACK_STATUS: Record<string, { label: string; tone: string }> = {
  "2": { label: "Yellow Flag", tone: YELLOW },
  "4": { label: "Safety Car", tone: YELLOW },
  "5": {
    label: "Red Flag",
    tone: "bg-red-700 text-white [--pulse:var(--color-red-500)]",
  },
  "6": { label: "VSC", tone: YELLOW },
  "7": {
    label: "VSC Ending",
    tone: "bg-yellow-400 text-black [--pulse:var(--color-yellow-100)]",
  },
};

export const trackStatus = (
  state: Obj,
  code: string | undefined = state.TrackStatus?.Status,
): { label: string; tone: string } | null => {
  if (!code || code === "1") return null;
  if (
    code === "4" &&
    /SAFETY CAR IN THIS LAP/i.test(
      messages(state).find((m) => /SAFETY CAR/i.test(m.text))?.text ?? "",
    )
  )
    return { label: "Safety Car Ending", tone: YELLOW };
  return (
    TRACK_STATUS[code] ?? {
      label: state.TrackStatus?.Message ?? code,
      tone: "bg-zinc-700 [--pulse:var(--color-zinc-500)]",
    }
  );
};
