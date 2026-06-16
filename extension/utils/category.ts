export const DEFAULT_CATEGORIES: Record<string, string[]> = {
  '技术/开发': ['前端', '后端', 'DevOps', 'AI', '工具'],
  '工作': ['文档', '邮件', '会议', '项目'],
  '学习': ['教程', '文章', '论文', '课程'],
  '新闻/资讯': ['科技', '财经', '社会'],
  '社交/社区': ['论坛', '社交媒体', '博客'],
  '购物': ['电商', '比价', '优惠'],
  '娱乐': ['视频', '音乐', '游戏', '阅读'],
  '其他': [],
};

export const CATEGORY_COLORS: Record<string, string> = {
  '技术/开发': '#3b82f6',
  '工作': '#f59e0b',
  '学习': '#10b981',
  '新闻/资讯': '#ef4444',
  '社交/社区': '#8b5cf6',
  '购物': '#ec4899',
  '娱乐': '#06b6d4',
  '其他': '#6b7280',
};

export function getCategoryColor(category: string): string {
  const mainCategory = category.split('/')[0];
  for (const [key, color] of Object.entries(CATEGORY_COLORS)) {
    if (key.startsWith(mainCategory)) return color;
  }
  return CATEGORY_COLORS['其他'];
}
