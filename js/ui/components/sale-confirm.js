// 只有会动用备餐或已接委托材料的交易才额外确认，取消与关窗都不产生交易。
export function confirmMaterialSale(ui, sale) {
  const more = sale.conflicts.length - 2;
  const named = sale.conflicts.slice(0, 2).join('、') + (more > 0 ? '等 ' + sale.conflicts.length + ' 种原料' : '');
  return ui.confirm('要卖掉预留的原料吗？',
    '卖出后，' + named + ' 将不够用。你可以先保留需要的份数。', '仍卖 ' + sale.quantity + ' 份', { focusCancel: true });
}
