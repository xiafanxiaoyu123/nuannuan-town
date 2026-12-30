// 只移除分组用的空白和连字符。保留前导零，整段检查，粘贴超长号码不能截成另一个房间。
export function readRoomCode(value) {
  if (typeof value !== 'string' || value.length > 64) return '';
  const digits = value.replace(/[０-９]/g, c => String(c.charCodeAt(0) - 65296)).replace(/[\s-]/g, '');
  return /^\d{6}$/.test(digits) ? digits : '';
}
