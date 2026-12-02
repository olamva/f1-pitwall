import type { Page } from "playwright-core";

export const hint = async (page: Page, selector: string) => {
  const all = await page
    .locator(selector)
    .count()
    .catch(() => -1);
  if (all < 0) return "The selector is not valid.";
  if (all) return `${all} matches, but none is visible.`;
  const text = /^text=(.+)$|name="([^"]+)"|has-text\("([^"]+)"\)/
    .exec(selector)
    ?.slice(1)
    .find(Boolean)
    ?.replace(/^"|"$/g, "");
  if (!text) return "No match.";
  const near = await page.evaluate((text) => {
    const distance = (a: string, b: string) => {
      let row = [...Array(b.length + 1).keys()];
      for (let i = 1; i <= a.length; i++) {
        const next = [i];
        for (let j = 1; j <= b.length; j++)
          next[j] = Math.min(
            row[j]! + 1,
            next[j - 1]! + 1,
            row[j - 1]! + Number(a[i - 1] !== b[j - 1]),
          );
        row = next;
      }
      return row[b.length]!;
    };
    const shown = (e: Element) => {
      const r = e.getBoundingClientRect();
      return (
        e.checkVisibility() &&
        !e.closest("[inert]") &&
        r.bottom > 0 &&
        r.right > 0 &&
        r.top < innerHeight &&
        r.left < innerWidth
      );
    };
    const labels = [
      ...new Set(
        [
          ...document.querySelectorAll<HTMLElement>(
            "button, a, [role], h1, h2, h3, label, summary",
          ),
        ]
          .filter(shown)
          .map((e) =>
            e.innerText
              .trim()
              .replace(/\s+/g, " ")
              .replace(/^(.+) \1$/, "$1"),
          )
          .filter((t) => t && t.length <= 40),
      ),
    ];
    const query = text.toLowerCase();
    return labels
      .map((t) => [t, distance(t.toLowerCase(), query)] as const)
      .sort((a, b) => a[1] - b[1])
      .slice(0, 5)
      .map(([t]) => t);
  }, text);
  return `No match. Closest visible labels: ${near.map((t) => JSON.stringify(t)).join(", ")}`;
};
