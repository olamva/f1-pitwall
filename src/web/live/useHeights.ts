import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { height } from "./widgets.ts";

const natural = (el: HTMLDivElement) => {
  const { height } = el.style;
  const inner = el.firstElementChild;
  const top = inner?.scrollTop ?? 0;
  el.style.height = "";
  delete el.dataset.fill;
  const value = el.offsetHeight;
  el.style.height = height;
  el.dataset.fill = "true";
  if (inner) inner.scrollTop = top;
  return value;
};

export const useHeights = (
  contents: RefObject<Map<string, HTMLDivElement>>,
  probe: RefObject<HTMLDivElement | null>,
  skip: (id: string) => boolean,
  deps: unknown[],
) => {
  const frozen = useRef(new Map<string, number>());
  const [px, setPx] = useState<Record<string, number>>({});
  const [avail, setAvail] = useState(Infinity);
  useLayoutEffect(() => {
    const seen = new WeakSet<Element>();
    const observer = new ResizeObserver(() => read());
    const watch = (el: Element) => {
      if (!seen.has(el)) observer.observe(el);
      seen.add(el);
    };
    const read = () => {
      setAvail(probe.current!.offsetHeight);
      contents.current.forEach((el, id) => {
        watch(el);
        if (height(id) === "shrink")
          [...(el.firstElementChild?.children ?? [])].forEach(watch);
      });
      setPx((old) => {
        let next = old;
        contents.current.forEach((el, id) => {
          const stuck = frozen.current.has(id);
          if (skip(id) || (stuck && height(id) !== "shrink")) return;
          const value = stuck ? natural(el) : el.offsetHeight;
          if (Math.abs((old[id] ?? -99) - value) > 1)
            next = { ...next, [id]: value };
        });
        return next;
      });
    };
    read();
    observer.observe(probe.current!);
    return () => observer.disconnect();
  }, deps);
  return { px, avail, frozen };
};
