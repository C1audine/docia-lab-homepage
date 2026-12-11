import { iconPaths } from '../ui.ts';

// 图标路径由本地固定字典提供，页面只选择图标名，CMS 文案仍然由 React 进行文本转义。
export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" dangerouslySetInnerHTML={{ __html: iconPaths(name) }} />
  );
}
