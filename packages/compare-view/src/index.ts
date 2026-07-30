/**
 * @ai-translation/compare-view
 *
 * 左右分栏对照组件 — 在浏览器插件侧边栏与官网文档翻译页复用。
 * 详见 PRD §5.1.3 / §5.2.3 与 评审材料 §1 / §6（设计稿待补）。
 *
 * MVP 必含能力：
 *  - 左右分栏，比例可拖拽
 *  - 段落级对齐 + 滚动同步
 *  - 三态切换：原文 / 双语 / 译文
 *  - 悬停段落高亮对侧
 */
export { CompareView } from "./CompareView";
export type { CompareViewProps, CompareSegment, CompareMode } from "./CompareView";