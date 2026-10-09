import React, { useEffect, useRef } from "react";
import { continueRender, delayRender, useCurrentFrame } from "remotion";
import type { Bounds } from "./camera";
/** QA-only wrapper: measure rendered target/text bounds after fonts settle. */
export const DomProbe: React.FC<{
  children: React.ReactNode;
  safeArea: Bounds;
}> = ({ children, safeArea }) => {
  const ref = useRef<HTMLDivElement>(null);
  const frame = useCurrentFrame();
  useEffect(() => {
    const handle = delayRender("DOM motion bounds");
    let disposed = false;
    document.fonts.ready
      .then(() => {
        if (disposed) return;
        const root = ref.current!;
        const outer = root.getBoundingClientRect();
        const issues: string[] = [];
        const visible = (element: Element) => {
          let e: Element | null = element;
          while (e && e !== root) {
            const s = getComputedStyle(e);
            if (
              Number(s.opacity) < 0.01 ||
              s.display === "none" ||
              s.visibility === "hidden"
            )
              return false;
            e = e.parentElement;
          }
          return true;
        };
        const elements = [
          ...root.querySelectorAll(
            "[data-motion-target], svg text, pre, [data-motion-text]",
          ),
        ];
        let checked = 0;
        for (const el of elements) {
          if (!visible(el)) continue;
          const rect = el.getBoundingClientRect();
          if (!rect.width || !rect.height) continue;
          const x = rect.x - outer.x,
            y = rect.y - outer.y;
          const label =
            el.getAttribute("data-motion-target") ??
            el.textContent?.slice(0, 70) ??
            el.tagName;
          // Persistent header/watermark are outside the scene content safe area.
          if (y < safeArea.y && !el.hasAttribute("data-motion-target"))
            continue;
          checked++;
          if (
            x < safeArea.x - 2 ||
            y < safeArea.y - 2 ||
            x + rect.width > safeArea.x + safeArea.width + 2 ||
            y + rect.height > safeArea.y + safeArea.height + 2
          )
            issues.push(`Outside safe area: ${label}`);
          if (
            el instanceof HTMLElement &&
            (el.scrollWidth > el.clientWidth + 2 ||
              el.scrollHeight > el.clientHeight + 2)
          )
            issues.push(`Overflow: ${label}`);
        }
        console.log(
          "MOTION_DOM_QA " + JSON.stringify({ frame, checked, issues }),
        );
        continueRender(handle);
      })
      .catch((error) => {
        console.log(
          "MOTION_DOM_QA " +
            JSON.stringify({ frame, checked: 0, issues: [String(error)] }),
        );
        continueRender(handle);
      });
    return () => {
      disposed = true;
      continueRender(handle);
    };
  }, [frame, safeArea]);
  return (
    <div ref={ref} style={{ position: "absolute", inset: 0 }}>
      {children}
    </div>
  );
};
