"use client";

import * as React from "react";

export interface CompareSegment {
  id: string;
  /** 原文 */
  source: string;
  /** 译文 */
  target: string;
  /** 段落层级 */
  level?: "h1" | "h2" | "h3" | "p";
}

export type CompareMode = "source" | "bilingual" | "target";

export interface CompareViewProps {
  segments: CompareSegment[];
  mode?: CompareMode;
  splitRatio?: number;
  onSplitRatioChange?: (ratio: number) => void;
  className?: string;
}

const LEVEL_STYLES: Record<string, string> = {
  h1: "text-lg font-bold",
  h2: "text-base font-semibold",
  h3: "text-sm font-semibold",
  p: "text-sm",
};

/**
 * 左右分栏双语对照组件 — 支持原文/双语/译文三种模式。
 *
 * - side-by-side: 左右双栏，滚动同步，悬停高亮对侧
 * - bilingual: 内联模式，原文段下方紧接译文
 * - source/target: 单栏显示
 *
 * 段落级对齐：source[i] ↔ target[i]，按顺序映射。
 */
export function CompareView(props: CompareViewProps): React.ReactElement {
  const {
    segments,
    mode = "bilingual",
    splitRatio,
    onSplitRatioChange,
    className,
  } = props;

  const [activeMode, setActiveMode] = React.useState<CompareMode>(mode);
  const [hoveredIndex, setHoveredIndex] = React.useState<number | null>(null);

  // Sync with prop changes
  React.useEffect(() => {
    setActiveMode(mode);
  }, [mode]);

  // Scroll sync refs
  const leftScrollRef = React.useRef<HTMLDivElement>(null);
  const rightScrollRef = React.useRef<HTMLDivElement>(null);
  const isSyncing = React.useRef(false);
  const leftItemRefs = React.useRef<(HTMLDivElement | null)[]>([]);
  const rightItemRefs = React.useRef<(HTMLDivElement | null)[]>([]);

  // Split ratio state (for side-by-side resizable panels)
  const [ratio, setRatio] = React.useState(splitRatio ?? 0.5);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const isDragging = React.useRef(false);

  React.useEffect(() => {
    if (splitRatio !== undefined) setRatio(splitRatio);
  }, [splitRatio]);

  // Scroll sync: when one side scrolls, sync the other
  const handleScroll = React.useCallback(
    (side: "left" | "right") => {
      if (isSyncing.current) return;
      isSyncing.current = true;

      const source = side === "left" ? leftScrollRef.current : rightScrollRef.current;
      const target = side === "left" ? rightScrollRef.current : leftScrollRef.current;
      if (!source || !target) {
        isSyncing.current = false;
        return;
      }

      // Proportional scroll sync
      const sourceMax = source.scrollHeight - source.clientHeight;
      const targetMax = target.scrollHeight - target.clientHeight;

      if (sourceMax <= 0) {
        isSyncing.current = false;
        return;
      }

      const ratio = source.scrollTop / sourceMax;
      target.scrollTop = Math.round(ratio * targetMax);

      requestAnimationFrame(() => {
        isSyncing.current = false;
      });
    },
    [],
  );

  // Drag to resize split
  const handleMouseDown = React.useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    isDragging.current = true;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  }, []);

  React.useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging.current || !containerRef.current) return;

      const rect = containerRef.current.getBoundingClientRect();
      const newRatio = (e.clientX - rect.left) / rect.width;
      const clamped = Math.max(0.2, Math.min(0.8, newRatio));
      setRatio(clamped);
      onSplitRatioChange?.(clamped);
    };

    const handleMouseUp = () => {
      if (isDragging.current) {
        isDragging.current = false;
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
      }
    };

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, [onSplitRatioChange]);

  // Scroll to hovered paragraph on the other side
  React.useEffect(() => {
    if (hoveredIndex === null) return;
    if (activeMode !== "bilingual") return; // only in side-by-side

    const targetRef = rightItemRefs.current[hoveredIndex];
    if (targetRef && rightScrollRef.current) {
      const container = rightScrollRef.current;
      const rect = targetRef.getBoundingClientRect();
      const containerRect = container.getBoundingClientRect();
      if (rect.top < containerRect.top || rect.bottom > containerRect.bottom) {
        targetRef.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    }
  }, [hoveredIndex, activeMode]);

  if (!segments.length) {
    return (
      <div
        data-component="compare-view"
        className={`flex min-h-[200px] items-center justify-center rounded-xl border border-dashed border-gray-300 dark:border-gray-700 ${className || ""}`}
      >
        <p className="text-sm text-gray-400">暂无翻译内容</p>
      </div>
    );
  }

  const modeButtons: { mode: CompareMode; label: string }[] = [
    { mode: "source", label: "原文" },
    { mode: "bilingual", label: "双语对照" },
    { mode: "target", label: "译文" },
  ];

  return (
    <div
      data-component="compare-view"
      ref={containerRef}
      className={`flex flex-col ${className || ""}`}
    >
      {/* Mode switcher */}
      <div className="mb-3 flex items-center justify-between">
        <div className="flex gap-1 rounded-lg bg-gray-100 p-0.5 dark:bg-gray-800">
          {modeButtons.map((btn) => (
            <button
              key={btn.mode}
              onClick={() => setActiveMode(btn.mode)}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                activeMode === btn.mode
                  ? "bg-white text-brand-700 shadow-sm dark:bg-gray-700 dark:text-brand-300"
                  : "text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content area */}
      {activeMode === "bilingual" && (
        <div className="flex gap-0 overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700" style={{ height: "500px" }}>
          {/* Left panel — Source */}
          <div
            ref={leftScrollRef}
            onScroll={() => handleScroll("left")}
            className="overflow-y-auto scrollbar-thin"
            style={{ width: `${ratio * 100}%` }}
          >
            <div className="sticky top-0 z-10 border-b border-gray-200 bg-gray-50 px-4 py-2 text-xs font-medium text-gray-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
              原文
            </div>
            {segments.map((seg, i) => (
              <div
                key={seg.id}
                ref={(el) => { leftItemRefs.current[i] = el; }}
                onMouseEnter={() => setHoveredIndex(i)}
                onMouseLeave={() => setHoveredIndex(null)}
                className={`border-b border-gray-100 px-4 py-3 transition-colors dark:border-gray-800 ${
                  hoveredIndex === i ? "bg-brand-50 dark:bg-brand-950/30" : ""
                }`}
              >
                <p className={`leading-relaxed text-gray-800 dark:text-gray-200 ${LEVEL_STYLES[seg.level || "p"]}`}>
                  {seg.source}
                </p>
              </div>
            ))}
          </div>

          {/* Drag handle */}
          <div
            onMouseDown={handleMouseDown}
            className="flex w-1 cursor-col-resize items-center justify-center bg-gray-200 transition-colors hover:bg-brand-300 dark:bg-gray-700 dark:hover:bg-brand-700"
          >
            <div className="h-8 w-0.5 rounded-full bg-gray-400 dark:bg-gray-500" />
          </div>

          {/* Right panel — Target */}
          <div
            ref={rightScrollRef}
            onScroll={() => handleScroll("right")}
            className="flex-1 overflow-y-auto scrollbar-thin"
          >
            <div className="sticky top-0 z-10 border-b border-gray-200 bg-gray-50 px-4 py-2 text-xs font-medium text-brand-600 dark:border-gray-700 dark:bg-gray-800 dark:text-brand-400">
              译文
            </div>
            {segments.map((seg, i) => (
              <div
                key={seg.id}
                ref={(el) => { rightItemRefs.current[i] = el; }}
                onMouseEnter={() => setHoveredIndex(i)}
                onMouseLeave={() => setHoveredIndex(null)}
                className={`border-b border-gray-100 px-4 py-3 transition-colors dark:border-gray-800 ${
                  hoveredIndex === i ? "bg-brand-50 dark:bg-brand-950/30" : ""
                }`}
              >
                <p className={`leading-relaxed text-gray-800 dark:text-gray-200 ${LEVEL_STYLES[seg.level || "p"]}`}>
                  {seg.target}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Source only */}
      {activeMode === "source" && (
        <div className="overflow-y-auto rounded-xl border border-gray-200 scrollbar-thin dark:border-gray-700" style={{ height: "500px" }}>
          {segments.map((seg) => (
            <div key={seg.id} className="border-b border-gray-100 px-4 py-3 dark:border-gray-800">
              <p className={`leading-relaxed text-gray-800 dark:text-gray-200 ${LEVEL_STYLES[seg.level || "p"]}`}>
                {seg.source}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Target only */}
      {activeMode === "target" && (
        <div className="overflow-y-auto rounded-xl border border-gray-200 scrollbar-thin dark:border-gray-700" style={{ height: "500px" }}>
          {segments.map((seg) => (
            <div key={seg.id} className="border-b border-gray-100 px-4 py-3 dark:border-gray-800">
              <p className={`leading-relaxed text-gray-800 dark:text-gray-200 ${LEVEL_STYLES[seg.level || "p"]}`}>
                {seg.target}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
