import type { ReactNode } from "react";
import type { Margin as Gap, Tie } from "../../shared/clinch.ts";
import { logoSrc } from "../TeamLogo.tsx";
import type { Who } from "./derive.ts";

interface MarginProps {
  margins: Gap[];
  focus: string;
  who: Map<string, Who>;
  prize: string;
  event: string;
}

const Logo = ({ id, className }: { id: string; className: string }) => (
  <img
    src={logoSrc(id)}
    alt=""
    className={`object-contain drop-shadow-[0_1px_3px_rgb(0_0_0/0.6)] ${className}`}
  />
);

const tint = (color = "#888") => `color-mix(in srgb, ${color} 85%, white)`;

const glow = (color: string, y: number) =>
  `radial-gradient(circle at 90% ${y}%, color-mix(in srgb, ${color} 40%, transparent), transparent 70%)`;

const Card = ({
  glows,
  children,
}: {
  glows: string[];
  children: ReactNode;
}) => (
  <div
    className="font-f1 max-w-lg rounded-xl px-4 pt-3 pb-1 text-white uppercase scheme-dark"
    style={{
      background: `repeating-linear-gradient(-62deg, rgb(255 255 255 / 0.04) 0 1px, transparent 1px 9px), ${glows.join(", ")}, #15151e`,
    }}
  >
    {children}
  </div>
);

interface RowProps {
  id: string;
  who: Map<string, Who>;
  above?: string;
  below: string;
  value: string;
  unit?: string;
  color: string;
}

const Row = ({ id, who, above, below, value, unit, color }: RowProps) => (
  <li className="flex items-center gap-3 py-2.5">
    <Logo id={id} className="size-8 shrink-0" />
    <div className="min-w-0 flex-1 text-[10px] font-bold tracking-[0.15em] text-white/60 sm:text-xs">
      {above && <p className="mb-1">{above}</p>}
      <p
        className="truncate text-xl leading-none font-black tracking-normal sm:text-2xl"
        style={{ color: tint(who.get(id)?.color) }}
      >
        {who.get(id)?.name ?? id}
      </p>
      <p className="mt-1">{below}</p>
    </div>
    <p className="flex items-baseline gap-1">
      <span
        className="tabular min-w-[2ch] text-right text-5xl leading-none font-black sm:text-6xl"
        style={{ color: tint(color) }}
      >
        {value}
      </span>
      {unit && <span className="text-xs font-black">{unit}</span>}
    </p>
  </li>
);

export const Margin = ({ margins, focus, who, prize, event }: MarginProps) => {
  const color = who.get(focus)?.color ?? "#888";
  const name = (id: string) => who.get(id)?.name ?? id;
  const verb = (by: number) => (by > 0 ? "outscore" : "trail");
  const shared =
    new Set(margins.map(({ by }) => verb(by))).size === 1
      ? verb(margins[0]!.by)
      : "";
  return (
    <Card glows={[glow(color, 50)]}>
      <div className="flex items-center gap-2.5">
        <Logo id={focus} className="size-7 shrink-0 sm:size-8" />
        <p className="text-[10px] leading-snug font-bold tracking-[0.15em] text-balance text-white/70 sm:text-xs">
          {name(focus)} secure {prize} at the {event} if they {shared}
        </p>
      </div>
      <ul className="mt-2 divide-y divide-white/10">
        {margins.map(({ id, by }) => (
          <Row
            key={id}
            id={id}
            who={who}
            above={shared ? undefined : verb(by)}
            below={`by at ${by > 0 ? "least" : "most"}`}
            value={String(Math.abs(by))}
            unit={Math.abs(by) === 1 ? "pt" : "pts"}
            color={color}
          />
        ))}
      </ul>
    </Card>
  );
};

interface LevelProps {
  ties: { id: string; rival: string; tie: Tie }[];
  who: Map<string, Who>;
  prize: string;
  event: string;
}

const NEED: Record<Tie, (rival: string) => string> = {
  win: (r) => `Match or outscore ${r}`,
  lose: (r) => `Outscore ${r}`,
  depends: (r) => `Outscore ${r}, or tie and win the countback`,
};

export const Level = ({ ties, who, prize, event }: LevelProps) => {
  const color = (id: string) => who.get(id)?.color ?? "#888";
  return (
    <Card glows={ties.map(({ id }, i) => glow(color(id), 25 + 50 * i))}>
      <p className="text-[10px] leading-snug font-bold tracking-[0.15em] text-balance text-white/70 sm:text-xs">
        Level on points. {prize} at the {event} goes to
      </p>
      <ul className="mt-2 divide-y divide-white/10">
        {ties.map(({ id, rival, tie }) => (
          <Row
            key={id}
            id={id}
            who={who}
            below={NEED[tie](who.get(rival)?.name ?? rival)}
            value={tie === "win" ? "=" : "+1"}
            unit={tie === "win" ? undefined : "pt"}
            color={color(id)}
          />
        ))}
      </ul>
    </Card>
  );
};
