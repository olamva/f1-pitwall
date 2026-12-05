import { validSettings } from "../../shared/settings.ts";
import { SIZES, type Column, type Size } from "./layout.ts";

export type Layouts = Partial<Record<Size, Column[]>>;

export const KEYS: Record<Size, string> = {
  phone: "layoutPhone",
  tablet: "layoutTablet",
  desktop: "layoutDesktop",
  display: "layoutDisplay",
};

const CODES: Record<Size, string> = {
  phone: "p",
  tablet: "t",
  desktop: "d",
  display: "x",
};

const PINS: Record<string, string> = { true: "+", false: "-" };
const PINNED: Record<string, boolean> = { "+": true, "-": false };

export const encode = (layouts: Layouts) =>
  SIZES.filter((s) => layouts[s])
    .map(
      (s) =>
        `${CODES[s]}=${layouts[s]!.map(
          (c) =>
            `${c.w}:${c.tiles.map((t) => `${t.h === null ? t.id : `${t.id}.${t.h}`}${PINS[`${t.pin}`] ?? ""}`).join(",")}`,
        ).join("|")}`,
    )
    .join(";");

const parse = (text: string): Layouts =>
  Object.fromEntries(
    text
      .trim()
      .split(";")
      .map((part) => {
        const [code, columns = ""] = part.split("=");
        return [
          SIZES.find((s) => CODES[s] === code),
          columns.split("|").map((c) => {
            const [w, tiles = ""] = c.split(":");
            return {
              w: Number(w),
              tiles: tiles.split(",").map((t) => {
                const pin = PINNED[t.at(-1)!];
                const [id, h] = t
                  .slice(0, pin === undefined ? undefined : -1)
                  .split(".");
                const tile = { id, h: h === undefined ? null : Number(h) };
                return pin === undefined ? tile : { ...tile, pin };
              }),
            };
          }),
        ];
      }),
  );

export const decode = (text: string) => {
  const layouts = parse(text);
  const sizes = Object.keys(layouts) as Size[];
  const runs = (s: Size) => {
    const last = new Map<string, number>();
    return layouts[s]!.every((c, i) =>
      c.tiles.every((t) => {
        const ok = (last.get(t.id) ?? i - 1) === i - 1;
        last.set(t.id, i);
        return ok;
      }),
    );
  };
  return sizes.every((s) => SIZES.includes(s)) &&
    sizes.every(runs) &&
    validSettings(Object.fromEntries(sizes.map((s) => [KEYS[s], layouts[s]])))
    ? layouts
    : null;
};
