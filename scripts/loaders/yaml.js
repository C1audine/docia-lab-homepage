import { parseDocument } from 'yaml';

function lineFromOffset(text, offset) {
  if (!Number.isInteger(offset) || offset < 0) return 0;
  return text.slice(0, offset).split('\n').length;
}

export function loadYaml(text, file, report) {
  let doc;
  try {
    doc = parseDocument(text, {
      prettyErrors: false,
      uniqueKeys: true,
      maxAliasCount: 100
    });
  } catch (error) {
    report.error(`YAML 读取失败：${error.message}`, { file });
    return null;
  }
  if (doc.errors.length) {
    for (const error of doc.errors) {
      const pos = Array.isArray(error.pos) ? error.pos[0] : null;
      const line = error.linePos?.[0]?.line || lineFromOffset(text, pos);
      report.error(`YAML 语法错误：${error.message}`, { file, line });
    }
    return null;
  }
  try {
    return doc.toJS({ maxAliasCount: 100 });
  } catch (error) {
    report.error(`YAML 转换为数据失败：${error.message}`, { file });
    return null;
  }
}

export function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
