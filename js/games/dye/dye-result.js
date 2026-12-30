// 赛后以终局原始面积还原布样，订单区加权只影响队伍得分。
import { h, fmt } from '../../core/util.js';
import { audio } from '../../core/audio.js';
import { brawlStanding, colorOf, FIELD } from '../../shared/dye.js';
import { teamScores } from '../../shared/dye-teams.js';
import { GUARD_DUTY } from '../../shared/dye-patrol.js';
import { clothCanvas } from './dye-art.js';
import { svg } from '../../ui/components/svg.js';
import { SHOPS } from '../../shared/shops.js';

function resultTitle(data, scores) {
  if (data.practice) return '练习收笔，看看这次的花样';
  if (data.pending) return '作品已保存，稍后收下';
  if (data.alreadyCounted) return '这一局已经记录过啦';
  if (data.counted && data.mode === 'brawl' && data.players.length === 1) return '独自练习 · 自由铺色';
  if (data.observed) return data.net ? '这局先看看大家的手艺' : '这次先看居民示范';
  if (!data.counted) return '这一局先到这里';
  if (data.patrol?.qualified === false) return '守圈未达标 · 本次未计酬';
  if (data.mode === 'defense') return data.defense?.cleared ? '三份订单都守住了！' : '布料守护 · 再接再厉';
  if (data.mode === 'teams') {
    if (scores[1] === scores[2]) return '双队抢染 · 平分秋色';
    return (scores[1] > scores[2] ? '樱花队' : '晴空队') + (data.order ? '抢单成功！' : '抢染成功！');
  }
  if (data.mode === 'pattern') {
    const ratio = data.patternResult?.ratio || 0;
    const mode = data.duet ? '双人合绣' : '合作印花';
    if (ratio < 60) return `${mode} · 还差 ${60 - ratio}% 达标`;
    return `${mode} · ${ratio}% 匹配`;
  }
  if (data.win) return '这块布是你的！';
  const gap = data.players[0].area - data.mine.area;
  return gap ? `收笔 · 距首位 ${gap} 格` : data.mine.area > 0 ? '收笔 · 并列首位' : '收笔 · 还未落色';
}

function buildShareGradient(data, total) {
  if (data.mode === 'teams') {
    let c1 = 0, c2 = 0;
    for (const p of data.players) {
      if ((p.team || 1) === 2) c2 += p.area || 0;
      else c1 += p.area || 0;
    }
    const p1 = Math.max(0, Math.min(100, (c1 / total) * 100));
    const p2 = Math.max(0, Math.min(100 - p1, (c2 / total) * 100));
    const end2 = (p1 + p2).toFixed(1);
    return `conic-gradient(#f05a92 0% ${p1.toFixed(1)}%, #3aa8ee ${p1.toFixed(1)}% ${end2}%, rgba(232, 220, 240, 0.55) ${end2}% 100%)`;
  }
  const stops = [];
  let acc = 0;
  for (const p of data.players) {
    const pct = Math.max(0, Math.min(100 - acc, ((p.area || 0) / total) * 100));
    if (pct <= 0.05) continue;
    const next = acc + pct;
    stops.push(`${colorOf(p.i)} ${acc.toFixed(1)}% ${next.toFixed(1)}%`);
    acc = next;
  }
  if (acc < 99.9) stops.push(`rgba(232, 220, 240, 0.55) ${acc.toFixed(1)}% 100%`);
  return stops.length ? `conic-gradient(${stops.join(', ')})` : 'conic-gradient(#c85ce5 0% 100%)';
}

export function openDyeResult(ui, data) {
  return new Promise((resolve) => {
    const total = FIELD.cols * FIELD.rows;
    const scores = data.mode === 'teams' && teamScores(data.players, null, data.order);
    const title = resultTitle(data, scores);
    const lines = [];
    lines.push(['你的染色面积', `${data.mine.area} 格 · ${(data.share).toFixed(1)}%`]);
    if (data.observed) lines.push(['未亲自染色', '观摩不计任务进度，也不发奖励']);
    if (data.patrol) {
      const { post, seconds, guards, calls, qualified } = data.patrol;
      const credit = qualified ? `喷涂 ${seconds} 次 · 驱散 ${guards} 只`
        : `喷涂 ${seconds}/${GUARD_DUTY.seconds} 次或驱散 ${guards}/${GUARD_DUTY.enemies} 只`;
      lines.push(['亲自守圈', credit]);
      lines.push(['收尾岗位', `${post} 号圈 · 居民增援 ${calls} 次`]);
    }
    if (data.counted && data.mode === 'brawl' && data.players.length > 1) {
      const { place, tied } = brawlStanding(data.players, data.mine);
      lines.push(['本局名次', `${tied ? '并列' : ''}第 ${place} 名 / ${data.players.length} 人`]);
    }
    if (data.mode === 'teams') {
      const team = [0, 0, 0];
      for (const p of data.players) team[p.team || 1] += p.area;
      lines.push(['樱花队 / 晴空队', `${team[1]}格 / ${team[2]}格`]);
      if (data.order) lines.push(['订单加分', `+${data.order[1] * 0.5} / +${data.order[2] * 0.5} 分`]);
    }
    if (data.mode === 'pattern' && data.patternResult) lines.push([`图案匹配（${data.pattern?.name || '印花'}）`, `${data.patternResult.ratio}%`]);
    if (data.swatch) lines.push([data.practice ? '练习换色' : '换色合绣', `${data.swatch.rounds} 幅 · 最后完成「${data.swatch.name}」`]);
    if (data.duet) {
      const ok = data.patternResult?.ratio >= 60 && [1, 2].every(i => data.stitches[i] >= data.duet.quota);
      lines.push(['双人合绣', `换色 ${data.duet.cleared} 轮 · ${ok ? '默契达成' : '双方各需 ' + data.duet.quota + ' 格'}`]);
    }
    // 第 7 组第 4 项：本局发生过哪几类效果，比分变化能对得上号
    if (data.eventTally?.length) lines.push(['本局关键事件', data.eventTally.join(' · ')]);
    if (data.defense) {
      lines.push(['布料完整度', `${data.defense.integrity}%`]);
      lines.push(['订单染色', data.patrol ? data.defense.zones.map((n, i) => `${i + 1}号 ${n}%`).join(' · ') : `${data.defense.ratio}%`]);
      lines.push(['驱散捣乱精灵', `${data.defense.defeated}只`]);
    }
    lines.push(['本局噗灵', `+${fmt(data.coins)}`]);
    if (data.supplyApplied) lines.push(['跨店供应链加成', `${data.supplyApplied.icon || '🐚'} ${data.supplyApplied.item} +8%`]);
    // recordSupplyChain 返回 { name, to, bonus }；目的店名与加成按真实链路写，不再硬编码
    if (data.supplyProduced) lines.push(['跨店供应链产出', `🧶 ${data.supplyProduced.name} → 下局${SHOPS[data.supplyProduced.to]?.name || '星梦裁缝铺'} +${Math.round((data.supplyProduced.bonus || 0) * 100)}%`]);
    if (data.collectionRewards?.length) lines.push(['收藏赠礼已入装修仓库', data.collectionRewards.join('、')]);
    if (data.cloth?.uncollected) lines.push(['布料柜已满', '这次只记战绩，已收藏的作品都保留了']);
    else if (data.counted) lines.push([data.cloth?.observed ? '观摩样布已收藏' : '作品已放入布料柜', data.cloth?.evicted ? '满柜优先替换旧样布，再替换最旧的作品' : '在染坊的布料柜里回看']);
    else if (data.alreadyCounted) lines.push(['已结算', '奖励与作品已经记录，本次不会重复发放']);
    else if (data.pending) {
      lines.push(['稍后收下', '回染坊点击「找回联机作品」，作品与奖励仍保留在账号里']);
      if (data.pendingMessage) lines.push(['核对提示', data.pendingMessage]);
    } else if (data.practice) lines.push(['自由练习', '不发奖励、不记胜场、不存布料']);
    else lines.push(['比赛未完成', '本局不发奖励、不记胜场，也不保存布料']);
    const extended = data.counted && data.win && data.streak > 1;
    if (data.streak > 1) lines.push([extended ? '连胜' : '保留原连胜', `${data.streak} 场`]);
    if (data.rainbow) lines.push(['五彩斑斓', '覆盖了 3 名对手的颜色']);
    const ultraSignalsClaimed = Math.max(0, Number(
      data.ultraSignalsClaimed ?? data.mine?.ultraSignalsClaimed ?? data.stats?.ultraSignalsClaimed ?? data.matchMedals?.ultraSignalsClaimed ?? 0,
    ) || 0);
    if (ultraSignalsClaimed > 0) lines.push(['📡超级信号掌控者', `夺取祭典超级信号 ×${ultraSignalsClaimed}（💦缠绕彩虹喷泉 Matoi）`]);

    let closed = false;
    const done = (choice) => {
      if (closed) return;
      closed = true; audio.sfx(choice === 'exit' ? 'close' : 'click');
      modal.close(true);
      resolve(choice);
    };

    const isVictory = data.counted && !data.observed && (
      data.mode === 'defense' ? data.patrol?.qualified !== false && !!data.defense?.cleared
      : data.mode === 'pattern' ? (data.patternResult?.ratio || 0) >= 60
      : !!data.win
    );
    const medalTone = !data.counted ? 'muted' : isVictory ? 'win' : 'finish';
    const medalBadge = data.practice ? '练习' : data.observed ? '观摩' : data.pending ? '待核对' : data.alreadyCounted ? '已结算'
      : !data.counted ? '离场' : isVictory ? '🏆 达成' : '🎨 收官';
    const first = data.players[0];
    const mvp = data.counted && data.mode === 'brawl' && first?.area > (data.players[1]?.area ?? Infinity) ? first : null;
    const mvpPct = ((mvp?.area || 0) / total) * 100;
    const ringGrad = buildShareGradient(data, total);
    const thumbCanvas = data.cloth ? clothCanvas(data.cloth.thumb, 14) : null;
    const matchMedals = data.matchMedals || [];
    const couturePalette = data.couturePaletteReward;

    const body = h('div', { class: 'dye-result', 'data-result-tone': medalTone },
      h('div', { class: 'dye-result-head bento-stat-bar' },
        h('div', { class: 'dye-result-head-main' },
          h('span', { class: 'dye-result-medal ' + medalTone }, medalBadge),
          h('h2', {}, title)),
        h('div', { class: 'dye-result-head-pills' },
          data.coins > 0 ? h('span', { class: 'dye-result-pill gold bento-tile' }, `🪙 +${fmt(data.coins)} 噗灵`) : null,
          extended ? h('span', { class: 'dye-result-pill streak bento-tile' }, `🔥 ${data.streak} 连胜`) : null,
          data.rainbow ? h('span', { class: 'dye-result-pill rainbow bento-tile' }, '🌈 五彩斑斓') : null,
          ultraSignalsClaimed > 0 ? h('span', { class: 'dye-result-pill signal bento-tile', 'data-dye-signal-medal': String(ultraSignalsClaimed) }, '📡超级信号掌控者') : null,
          couturePalette ? h('span', { class: 'dye-result-pill couture bento-tile', 'data-couture-palette': couturePalette.id }, couturePalette.name) : null),
        data.mode === 'pattern' ? h('p', { class: 'fine' }, `今天的合作印花：${data.pattern?.name || ''}`) : null),
      h('div', { class: 'dye-result-body' },
        h('div', { class: 'dye-result-art', 'data-craft-polished': '1' },
          h('div', { class: 'dye-result-showcase bento-row-card' },
            h('div', { class: 'dye-result-ring bento-tile', style: { '--ring-grad': ringGrad }, title: '全场染地面积占比环' },
              h('div', { class: 'dye-result-ring-core' },
                h('b', {}, `${(data.share || 0).toFixed(1)}%`),
                h('small', {}, `${data.mine.area || 0} 格`))),
            h('div', { class: 'dye-result-canvas-box bento-row-card bento-tile' },
              thumbCanvas || h('div', { class: 'dye-result-empty' }, '离开得太早，这块布还没染完'))),
          mvp ? h('div', { class: 'dye-result-mvp bento-row-card bento-tile' + (mvp.i === data.mine.i ? ' is-me' : '') },
            h('span', { class: 'dye-mvp-crown' }, '👑 MVP'),
            h('i', { class: 'dye-mvp-dot', style: { background: colorOf(mvp.i) } }),
            h('div', { class: 'dye-mvp-info' },
              h('b', {}, mvp.name + (mvp.i === data.mine.i ? '（你）' : ''))),
            h('div', { class: 'dye-mvp-score' },
              h('strong', {}, `${mvpPct.toFixed(1)}%`),
              h('small', {}, `${mvp.area || 0} 格`))) : null,
          data.advice && (data.counted || data.practice) ? h('div', { class: 'dye-result-tip' }, data.advice) : null,
          matchMedals.length > 0 ? h('div', {
            class: 'dye-result-medals bento-stat-bar',
            'data-dye-medals': matchMedals.map((m) => m.id || m.name || m).join(','),
          }, ...matchMedals.map((m) => h('span', {
            class: 'dye-medal-pill gold bento-tile',
            'data-dye-medal': m.id || '',
          }, m.name || String(m)))) : null,
          couturePalette ? h('div', {
            class: 'dye-couture-palette bento-row-card bento-tile',
            'data-couture-card': couturePalette.id,
          },
            h('b', {}, `配色建议 · ${couturePalette.name}`),
            h('span', { class: 'dye-couture-swatches' }, ...couturePalette.colors.map(c => h('i', { style: { background: c } })))) : null),
        h('div', { class: 'dye-result-side' },
          data.mode === 'teams'
            ? h('div', { class: 'dye-rank dye-rank-teams bento-stat-bar', 'data-dye-team-result': '' }, ...(() => {
              // 第 8 组第 6 项：先给两队结果，再列每人真实贡献，不把合作读成队内竞争
              const byTeam = (id) => data.players.filter((p) => (p.team || 1) === id);
              const sum = (list) => list.reduce((a, p) => a + (p.area || 0), 0);
              const t1 = byTeam(1), t2 = byTeam(2);
              const c1 = sum(t1), c2 = sum(t2);
              const win = scores[1] === scores[2] ? 0 : scores[1] > scores[2] ? 1 : 2;
              return [1, 2].map((id) => {
                const list = id === 1 ? t1 : t2;
                const c = id === 1 ? c1 : c2;
                const pct = (c / total) * 100;
                return h('div', { class: 'dye-team-block bento-row-card t' + id + (win === id ? ' win' : '') + (win === 0 ? ' tie' : '') },
                  h('b', {}, (id === 1 ? '🌸 樱花队' : '☁️ 晴空队') + (win === id ? ' · 领先' : win === 0 ? ' · 打平' : '')),
                  h('em', {}, data.order ? `${scores[id]} 分 · ${c} 格 + ${data.order[id] * 0.5} 分` : `${pct.toFixed(1)}% · ${c} 格`),
                  ...list.map((p) => {
                    const pc = ((p.area || 0) / total) * 100;
                    const isMe = p.i === data.mine.i;
                    const painted = p.painted || 0;
                    return h('div', { class: 'dye-team-member bento-tile' + (isMe ? ' me' : '') },
                      h('i', { style: { background: colorOf(p.i) } }),
                      h('span', {}, p.name + (isMe ? '（你）' : '')),
                      h('em', {}, `${pc.toFixed(1)}%`),
                      h('small', {}, `累计 ${painted} · 留下 ${p.area || 0}`));
                  }));
              });
            })())
            : h('div', { class: 'dye-rank bento-stat-bar' }, ...data.players.map(p => {
              const hit = data.stitches?.[p.i] || 0;
              const pct = data.stitches ? hit * 100 / Math.max(1, data.patternResult?.target || 1) : (p.area / total) * 100;
              const isMe = p.i === data.mine.i;
              const leader = mvp?.i === p.i;
              const number = data.mode === 'brawl' ? brawlStanding(data.players, p).place : '✿';
              return h('div', { class: 'dye-rank-row bento-row-card bento-tile' + (isMe ? ' me' : '') + (leader ? ' top1' : ''), style: { '--row-color': colorOf(p.i) } },
                h('span', { class: 'dye-rank-no' }, leader ? '👑' : number),
                h('i', { class: 'dye-rank-dot', style: { background: colorOf(p.i) } }),
                h('b', {}, p.name + (isMe ? '（你）' : '')),
                h('span', { class: 'dye-rank-bar' }, h('i', { style: { width: pct + '%', background: colorOf(p.i) } })),
                h('em', {}, data.stitches ? `${hit} 格` : `${pct.toFixed(1)}%`));
            })),
          h('div', { class: 'dye-result-lines bento-row-card' }, ...lines.map(([a, b]) => h('div', { class: 'bento-tile' }, h('span', {}, a), h('b', {}, b))))),
      ),
      (() => {
        const canAgain = data.counted && !data.net;
        const exitBtn = h('button', { type: 'button', class: `btn ${canAgain ? 'alt' : 'primary'} dye-exit-cta`, onclick: () => done('exit') }, '回小镇');
        const againBtn = canAgain ? h('button', { type: 'button', class: 'btn dye-again-cta', onclick: () => done('again') }, svg('play'), '再染一局') : null;
        const studio = data.studio ? h('button', { type: 'button', class: 'btn alt', 'data-dye-studio': '', onclick: () => done('studio') }, '改织这块布') : null;
        requestAnimationFrame(() => (againBtn || exitBtn)?.focus?.({ preventScroll: true }));
        return h('div', {
          class: 'row dye-result-actions',
          onkeydown: (e) => {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
            const btns = [...e.currentTarget.querySelectorAll('button:not(:disabled)')];
            const idx = btns.indexOf(e.target?.closest?.('button'));
            if (idx >= 0 && btns.length > 1) {
              e.preventDefault(); e.stopPropagation();
              btns[(idx + (e.key === 'ArrowRight' ? 1 : btns.length - 1)) % btns.length]?.focus?.({ preventScroll: true }); audio.sfx('tab');
            }
          },
        }, exitBtn, againBtn, studio);
      })());

    const modal = ui.modal(body, {
      ribbon: '奇想染坊',
      cls: 'dye-result-modal',
      sticky: true,
      onEscape: () => { done('exit'); return true; },
      onClose: () => { if (!closed) { closed = true; resolve('exit'); } },
    });
    audio.sfx('fanfare');
    // 结算奖励已经入账，这里只做金币飞入提示
    if (data.coins > 0) setTimeout(() => { if (!closed) ui.flyCoins(window.innerWidth / 2, window.innerHeight / 2, 8); }, 260);
    ui.refreshAll?.();
  });
}
