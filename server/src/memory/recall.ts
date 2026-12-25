/** 判断用户是否在询问“关于自己”的记忆类问题。 */
const MEMORY_QUERY_RE =
  /(你还记得|记得我|我叫什么|我是谁|我的名字|我喜欢什么|我最爱|我最近在|我之前说|我告诉过你|你知道我是谁)/;

export function isMemoryQuery(query: string): boolean {
  return MEMORY_QUERY_RE.test(query);
}
