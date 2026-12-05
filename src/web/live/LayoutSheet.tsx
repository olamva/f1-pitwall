import { Check, ClipboardPaste, Copy, RotateCcw } from "lucide-react";
import { useState, type RefObject } from "react";
import { dismiss, Sheet } from "../Sheet.tsx";
import { copyLayouts, pasteLayouts } from "./useLayout.ts";

const BUTTON =
  "glass-gear flex h-11 cursor-pointer items-center gap-2 px-4 text-sm font-semibold whitespace-nowrap";

interface LayoutSheetProps {
  sheet: RefObject<HTMLDialogElement | null>;
  onReset: () => void;
}

export const LayoutSheet = ({ sheet, onReset }: LayoutSheetProps) => {
  const [copied, setCopied] = useState(false);
  return (
    <Sheet
      sheet={sheet}
      title="Layout"
      className="max-w-sm"
      onClose={() => setCopied(false)}
    >
      <div className="grid gap-2">
        <button
          type="button"
          onClick={() =>
            navigator.clipboard
              .writeText(copyLayouts())
              .then(() => setCopied(true))
          }
          className={BUTTON}
        >
          {copied ? (
            <Check aria-hidden="true" className="size-4" />
          ) : (
            <Copy aria-hidden="true" className="size-4" />
          )}
          {copied ? "Copied" : "Copy layout"}
        </button>
        <button
          type="button"
          onClick={() => {
            const text = prompt("Paste a layout");
            if (text === null) return;
            if (!pasteLayouts(text))
              return alert("That is not a valid layout.");
            dismiss(sheet.current!);
          }}
          className={BUTTON}
        >
          <ClipboardPaste aria-hidden="true" className="size-4" />
          Paste layout
        </button>
        <button
          type="button"
          onClick={() => {
            if (!confirm("Reset the layout for this screen size?")) return;
            onReset();
            dismiss(sheet.current!);
          }}
          className={BUTTON}
        >
          <RotateCcw aria-hidden="true" className="size-4" />
          Reset to default
        </button>
      </div>
    </Sheet>
  );
};
