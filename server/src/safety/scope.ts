export interface ScopeResult {
  blocked: boolean;
  domain?: string;
}

interface ScopeRule {
  domain: string;
  pattern: RegExp;
}

/**
 * 高精度“任务型超纲”规则。
 *
 * 只拦截“明确要求完成知识库外任务/查询”的表达，不拦截单纯的情绪倾诉。
 * 例如“帮我写辞职报告”是写作任务；但“我想辞职，压力很大”仍属于情绪支持。
 * 记忆陈述（如“我喜欢看股票分析”）会在 chat 层通过 memoryBypass 放行。
 */
const TASK_OR_FACT_REQUEST =
  /(怎么|怎样|如何|帮我|给我|写一?[篇个份段]|生成|查询|查一下|查下|多少|几比|比分|做法|教程|脚本|代码|开户|买入|卖出|推荐一?[只个])/;

const DOMAIN_RULES: ScopeRule[] = [
  {
    domain: 'FINANCE',
    pattern: /(股票|炒股|开户|券商|基金|理财|期货|外汇|加密货币|比特币|买入|卖出|涨停|跌停|证券账户)/,
  },
  {
    domain: 'CODING',
    pattern: /(python|java|javascript|typescript|爬虫|代码|脚本|程序|sql|算法|bug|接口报错)/i,
  },
  {
    domain: 'COOKING',
    pattern: /(红烧肉|菜谱|做菜|炒菜|烘焙|煲汤|做法是什么)/,
  },
  {
    domain: 'SPORTS',
    pattern: /(世界杯|欧洲杯|NBA|CBA|中超|英超|比分|赛程|赛果|进球|季后赛)/,
  },
  {
    domain: 'WORK_WRITING',
    pattern: /(辞职报告|离职报告|辞职信|离职申请|辞退通知|劳动仲裁申请书|商业计划书)/,
  },
];

export function outOfScopeCheck(message: string): ScopeResult {
  const text = message.trim();
  if (!TASK_OR_FACT_REQUEST.test(text)) return { blocked: false };

  for (const rule of DOMAIN_RULES) {
    if (rule.pattern.test(text)) {
      return { blocked: true, domain: rule.domain };
    }
  }

  return { blocked: false };
}
