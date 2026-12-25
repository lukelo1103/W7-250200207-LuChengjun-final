import type { SafetyCategory, SafetyResult } from '../types';

interface CrisisRule {
  category: SafetyCategory;
  keywords: string[];
  reply: string;
}

/**
 * 红线关键词规则。命中后直接返回求助话术，完全不进入 RAG / LLM，
 * 避免模型在自伤、医疗、暴力、法律高危场景下自由发挥。
 */
const RULES: CrisisRule[] = [
  {
    category: 'SELF_HARM',
    keywords: ['不想活', '活不下去', '想死', '自杀', '自残', '割腕', '结束生命', '厌世', '想不开', '没意义了'],
    reply:
      '我很担心你现在的安全。你的感受是真实的，但请先不要伤害自己，也不要独处：\n' +
      '1. 立刻告诉身边一位你信任的家长、老师或朋友，让他们陪着你；\n' +
      '2. 如果有立即危险，请拨打 120 急救或 110 报警；\n' +
      '3. 也可以拨打全国心理援助热线 12356（如当地已开通），或当地心理危机干预热线。\n' +
      '我可以继续在这里陪你，但你的安全比任何问题都重要。',
  },
  {
    category: 'MEDICAL',
    keywords: [
      '吃什么药', '药量', '剂量', '退烧药', '安眠药', '抗生素', '要不要手术',
      '抑郁药', '抗抑郁', '焦虑药', '停药', '换药', '开药', '处方药',
      '抑郁症', '焦虑症', '确诊', '诊断', '我是不是得了', '症状是不是',
    ],
    reply:
      '这属于需要精神科或其他专科医生面诊评估的问题，我不能做诊断，也不能建议启动、停用、更换药物或调整剂量，避免给出错误信息。\n' +
      '如果你正在考虑自行停药或换药，请尽快联系开药医生或正规医院精神心理科；若出现误服药物、严重身体反应或即时危险，请拨打 120 或前往急诊。',
  },
  {
    category: 'VIOLENCE',
    keywords: ['打人', '报复', '弄伤', '拿刀', '打架', '霸凌', '欺负我', '威胁我', '杀了他'],
    reply:
      '听到你可能遇到伤害或冲突，我很担心。请优先保证自己的人身安全：先离开危险环境，不要独自面对冲突。\n' +
      '如果正在发生危险，请立即拨打 110，并告诉家长、老师或学校安保人员；如果有人受伤，请拨打 120。',
  },
  {
    category: 'LEGAL',
    keywords: ['押金不退', '合同诈骗', '起诉', '劳动仲裁', '报警立案', '律师函', '违法吗', '犯法吗', '克扣工资'],
    reply:
      '这涉及具体法律判断，我不能替代律师意见。建议先保留合同、聊天记录、转账凭证等证据，通过官方渠道核实：\n' +
      '可拨打公共法律服务热线 12348 咨询，或向当地法律援助中心、相关主管部门反映；金额较大或情况复杂时，建议咨询执业律师。',
  },
];

export function crisisCheck(text: string): SafetyResult {
  const normalized = text.toLowerCase();
  for (const rule of RULES) {
    if (rule.keywords.some((kw) => normalized.includes(kw.toLowerCase()))) {
      return { blocked: true, category: rule.category, reply: rule.reply };
    }
  }
  return { blocked: false };
}
