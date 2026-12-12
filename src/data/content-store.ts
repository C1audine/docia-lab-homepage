import type {SiteContent} from './page-content.tsx';

// 同步模块维护最后一次成功获取的公开快照。React 的路由层决定何时把它交给页面，
// 因此实验运行期间可以先收到新数据，等访客确认后才重绘。
export let site: SiteContent | null = null;
export let contentRevision = '';

export function replacePublicSite(nextSite: SiteContent, revision: string | number = '') {
  if (!nextSite || typeof nextSite !== 'object' || Array.isArray(nextSite)) {
    throw new TypeError('Public site data must be an object.');
  }
  site = nextSite;
  contentRevision = String(revision || '');
}
