// shops.plays 是打烊回执数。只扣新版真正观察到的零分局，旧档没有这个计数，原有进度保持不变。
export const emptyShiftKey = id => 'empty_shift_' + id;

export function completedShifts(state, id) {
  const attempts = state?.shops?.[id]?.plays || 0;
  const empty = state?.stats?.[emptyShiftKey(id)] || 0;
  return Math.max(0, attempts - empty);
}

export function totalShifts(state) {
  return Object.keys(state?.shops || {}).reduce((n, id) => n + completedShifts(state, id), 0);
}
