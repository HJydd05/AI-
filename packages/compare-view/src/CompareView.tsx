import * as React from "react";

export interface CompareSegment {
  id: string;
  /** 原文（可能含 HTML/格式化标记，组件负责渲染） */
  source: string;
  /** 译文 */
  target: string;
  /** 段落层级（如标题/正文，用于控制字号） */
  level?: "h1" | "h2" | "h3" | "p";
}

export type CompareMode = "source" | "bilingual" | "target";

export interface CompareViewProps {
  segments: CompareSegment[];
  mode?: CompareMode;
  /** 左侧：source / bilingual / target */
  /** 比例 0-1，默认 0.5 */
  splitRatio?: number;
  onSplitRatioChange?: (ratio: number) => void;
  className?: string;
}

/**
 * 左右分栏对照组件 — MVP 占位骨架。
 *
 * Phase 2 Track A/B 将填充以下能力：
 *  - 段落级对齐（顺序映射，长文可虚拟滚动）
 *  - 滚动同步（IntersectionObserver + requestAnimationFrame）
 *  - 悬停段落高亮对侧
 *  - 模式切换（原文/双语/译文）
 *
 * Phase 0 阶段仅暴露类型与空壳，避免阻塞其他包的安装。
 */
export function CompareView(_props: CompareViewProps): React.ReactElement {
  return (
    <div data-component="compare-view" data-status="scaffold">
      <p style={{ color: "#888" }}>
        compare-view 骨架 — 待 Phase 2 实现
      </p>
    </div>
  );
}