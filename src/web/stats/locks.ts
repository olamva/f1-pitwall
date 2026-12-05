const SHADES = [
  "bg-emerald-600 font-semibold text-white",
  "bg-emerald-800 text-emerald-50 light:bg-emerald-200 light:text-emerald-900",
  "bg-emerald-950 text-emerald-300",
];

export const OPEN = "bg-zinc-800/50 text-zinc-400";

export const lockKeys = (
  locks: (number | null)[][],
  base: number,
  worst: number,
  a: string,
) => {
  const keys = locks.map((row) =>
    row.map((c) =>
      c === null ? null : base + c + 1 < worst ? `P${base + c + 1}` : "none",
    ),
  );
  const places = [...new Set(keys.flat())]
    .filter((k) => k && k !== "none")
    .map((k) => k!)
    .sort((x, y) => Number(x.slice(1)) - Number(y.slice(1)));
  const order = [...places, "none"];
  return {
    keys,
    order,
    found: places.length > 0,
    style: Object.fromEntries([
      ...places.map((k, i) => [k, SHADES[Math.min(i, SHADES.length - 1)]!]),
      ["none", OPEN],
    ]) as Record<string, string>,
    legend: Object.fromEntries(
      order.map((k) => [
        k,
        k === "none" ? `${a} can still finish P${worst}` : `${a} secures ${k}`,
      ]),
    ) as Record<string, string>,
  };
};
