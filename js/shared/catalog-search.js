// 清单按多个关键词取交集，顺序不限。字段间保留空格，避免名称尾字连着分类首字误命中。
export const catalogText = value => String(value ?? '').normalize('NFKC').toLowerCase().trim();

export function catalogTerms(query) {
  const terms = catalogText(query).split(/[\s·、,]+/u);
  return [...new Set(terms.filter(Boolean))];
}

export const matchesCatalog = (text, terms) => terms.every(word => text.includes(word));
