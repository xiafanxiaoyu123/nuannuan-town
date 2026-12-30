// 替换进度前先验证可恢复的副本。只有明确未提交，且副本仍是自己写入的那份时才回退。
export function stageProgressCopy(key, text) {
  const previous = localStorage.getItem(key);
  localStorage.setItem(key, text);
  if (localStorage.getItem(key) !== text) throw new Error('本机备份已发生变化，请重新核对两份进度。');
  return () => {
    if (localStorage.getItem(key) !== text) return;
    if (previous === null) localStorage.removeItem(key);
    else localStorage.setItem(key, previous);
  };
}
