'use strict';
// Query fragments contain fixed SQL only. Every value is validated and bound.
const DAY=86400000;
const fail=m=>{throw Object.assign(new Error(m),{status:400,code:'ADMIN_FILTER_INVALID'});};
function allowed(url,keys){for(const key of url.searchParams.keys())if(!keys.includes(key)||url.searchParams.getAll(key).length!==1)fail('不支持或重复的查询参数：'+key);}
function pick(url,key,values,fallback='all'){const v=url.searchParams.get(key)??fallback;if(!values.includes(v))fail(key+' 筛选值不正确');return v;}
function integer(url,key,min=0,max=Number.MAX_SAFE_INTEGER,fallback=null){const raw=url.searchParams.get(key);if(raw===null)return fallback;if(!/^\d+$/.test(raw))fail(key+' 必须是整数');const v=Number(raw);if(!Number.isSafeInteger(v)||v<min||v>max)fail(key+' 超出范围');return v;}
function text(url,key,max=120){const v=(url.searchParams.get(key)||'').trim();if(v.length>max)fail(key+' 内容过长');return v;}
function fragment(){return {conditions:[],params:[],add(sql,...values){this.conditions.push(sql);this.params.push(...values);}};}
function range(url,f,column){const from=integer(url,'from'),to=integer(url,'to');if(from!==null&&to!==null&&from>to)fail('开始日期不能晚于结束日期');if(from!==null)f.add(column+'>=?',from);if(to!==null)f.add(column+'<=?',to);}
const accountKeys=['entitlement','source','expiry','note','session','sync','houseMin','yardMin','coinsMin','from','to'];
function accounts(url,now,free){
  const f=fragment(),feature=pick(url,'entitlement',['all','member','cloud_sync','auto_update','none']);
  const source=pick(url,'source',['all','admin','payment','redeem','test','free_public']);
  const expiry=pick(url,'expiry',['all','7d','30d','expired','permanent']);
  const note=pick(url,'note',['all','yes','no']),session=pick(url,'session',['all','yes','no']),sync=pick(url,'sync',['all','1d','7d','30d','stale']);
  range(url,f,'u.created_at');
  if(note!=='all')f.add(note==='yes'?"length(trim(u.note))>0":"length(trim(u.note))=0");
  if(session!=='all')f.add((session==='no'?'NOT ':'')+'EXISTS (SELECT 1 FROM sessions ss WHERE ss.user_id=u.id AND ss.expires_at>?)',now);
  if(sync!=='all'){const days=sync==='stale'?30:Number(sync.slice(0,-1));f.add(sync==='stale'?'s.server_updated_at<?':'s.server_updated_at>=?',now-days*DAY);}
  for(const [key,json,max]of [['houseMin','house',12],['yardMin','yardLv',5],['coinsMin','coins',Number.MAX_SAFE_INTEGER]]){
    const v=integer(url,key,0,max);if(v!==null)f.add(`CASE WHEN json_valid(s.payload) THEN CAST(json_extract(s.payload,'$.${json}') AS INTEGER) END >=?`,v);
  }
  if(feature==='none'){
    f.add(free||source!=='all'||expiry!=='all'?'0':"NOT EXISTS (SELECT 1 FROM entitlements e WHERE e.user_id=u.id AND e.valid_from<=? AND (e.valid_until IS NULL OR e.valid_until>?))",...(free||source!=='all'||expiry!=='all'?[]:[now,now]));
  }else if(source==='free_public'){
    if(!free||feature==='member'||!['all','permanent'].includes(expiry))f.add('0');
  }else if(feature!=='all'||source!=='all'||expiry!=='all'){
    const virtual=free&&['cloud_sync','auto_update'].includes(feature)&&source==='all'&&expiry==='all';
    if(!virtual){
      const c=['e.user_id=u.id','e.valid_from<=?'],p=[now];
      if(feature==='member')c.push("e.feature='portal_member'");
      else if(['cloud_sync','auto_update'].includes(feature)){c.push("(e.feature=? OR (e.feature='portal_member' AND e.source IN ('payment','redeem')))");p.push(feature);}
      if(source!=='all'){c.push('e.source=?');p.push(source);}
      if(expiry==='expired'){c.push('e.valid_until IS NOT NULL AND e.valid_until<=?');p.push(now);}
      else if(expiry==='permanent')c.push('e.valid_until IS NULL');
      else{c.push('(e.valid_until IS NULL OR e.valid_until>?)');p.push(now);if(expiry!=='all'){c.push('e.valid_until IS NOT NULL AND e.valid_until<=?');p.push(now+Number(expiry.slice(0,-1))*DAY);}}
      f.add('EXISTS (SELECT 1 FROM entitlements e WHERE '+c.join(' AND ')+')',...p);
    }
  }
  return f;
}
const mailKeys=['audience','progress','from','to','sort'];
function mail(url){const f=fragment(),audience=pick(url,'audience',['all','broadcast','user']),progress=pick(url,'progress',['all','unread','unclaimed','none']);
  range(url,f,'m.created_at');if(audience!=='all')f.add('m.audience=?',audience==='broadcast'?'all':'user');
  if(progress==='unread')f.add('EXISTS (SELECT 1 FROM mail_deliveries d WHERE d.message_id=m.id AND d.read_at IS NULL)');
  if(progress==='unclaimed')f.add("m.kind='gift' AND EXISTS (SELECT 1 FROM mail_deliveries d WHERE d.message_id=m.id AND d.claimed_at IS NULL)");
  if(progress==='none')f.add('NOT EXISTS (SELECT 1 FROM mail_deliveries d WHERE d.message_id=m.id)');
  f.order={newest:'m.created_at DESC,m.id DESC',oldest:'m.created_at ASC,m.id ASC',expiry:'m.expires_at IS NULL,m.expires_at ASC,m.id DESC'}[pick(url,'sort',['newest','oldest','expiry'],'newest')];return f;}
const codeKeys=['q','type','usage','minDays','maxDays','from','to','sort'];
const effectiveCodeStatus="CASE WHEN status='disabled' THEN 'disabled' WHEN valid_until IS NOT NULL AND valid_until<=? THEN 'expired' WHEN redeemed_count>=max_redemptions THEN 'exhausted' ELSE 'available' END";
function codes(url,now){const f=fragment();range(url,f,'created_at');const q=text(url,'q');if(q)f.add('(instr(lower(label),lower(?))>0 OR instr(id,?)>0)',q,q);
  const status=pick(url,'status',['all','active','available','expired','exhausted','disabled']);
  if(status==='active')f.add("status='active'");else if(status!=='all')f.add(effectiveCodeStatus+'=?',now,status);
  const type=pick(url,'type',['all','member','items','mixed']);
  if(type==='member')f.add('days>0 AND ops_json IS NULL');if(type==='items')f.add('days=0 AND ops_json IS NOT NULL');if(type==='mixed')f.add('days>0 AND ops_json IS NOT NULL');
  const usage=pick(url,'usage',['all','unused','partial','full']);
  if(usage==='unused')f.add('redeemed_count=0');if(usage==='partial')f.add('redeemed_count>0 AND redeemed_count<max_redemptions');if(usage==='full')f.add('redeemed_count>=max_redemptions');
  const min=integer(url,'minDays',0,3650),max=integer(url,'maxDays',0,3650);if(min!==null&&max!==null&&min>max)fail('会员天数下限不能大于上限');if(min!==null)f.add('days>=?',min);if(max!==null)f.add('days<=?',max);
  f.order={newest:'created_at DESC,id DESC',oldest:'created_at ASC,id ASC',expiry:'valid_until IS NULL,valid_until ASC,id DESC',used:'redeemed_count DESC,id DESC',days:'days DESC,id DESC'}[pick(url,'sort',['newest','oldest','expiry','used','days'],'newest')];return f;}
const supportKeys=['public','minAmount','maxAmount','from','to','dateBy','sort'];
function support(url){const f=fragment(),pub=pick(url,'public',['all','yes','no']),dateBy=pick(url,'dateBy',['submitted','paid'],'submitted');
  range(url,f,dateBy==='paid'?'r.paid_at':'r.submitted_at');if(pub!=='all')f.add('r.public_thanks=?',pub==='yes'?1:0);
  const min=integer(url,'minAmount',0,1000000000),max=integer(url,'maxAmount',0,1000000000);if(min!==null&&max!==null&&min>max)fail('金额下限不能大于上限');if(min!==null)f.add('r.amount_fen>=?',min);if(max!==null)f.add('r.amount_fen<=?',max);
  f.order={newest:'r.submitted_at DESC,r.id DESC',oldest:'r.submitted_at ASC,r.id ASC',amountDesc:'r.amount_fen DESC,r.id DESC',amountAsc:'r.amount_fen ASC,r.id DESC',paid:'r.paid_at DESC,r.id DESC'}[pick(url,'sort',['newest','oldest','amountDesc','amountAsc','paid'],'newest')];return f;}
const auditKeys=['group','ip','sort'];
function audit(url){const f=fragment(),group=pick(url,'group',['all','account','mail','gift','gift_template','service','support','redeem']),ip=text(url,'ip',80);
  if(group!=='all')f.add('instr(a.action,?)=1',group+'.');if(ip)f.add('instr(lower(a.ip),lower(?))>0',ip);
  f.order=pick(url,'sort',['newest','oldest'],'newest')==='oldest'?'a.created_at ASC,a.id ASC':'a.created_at DESC,a.id DESC';return f;}
module.exports={allowed,pick,integer,text,accounts,accountKeys,mail,mailKeys,codes,codeKeys,support,supportKeys,audit,auditKeys};
