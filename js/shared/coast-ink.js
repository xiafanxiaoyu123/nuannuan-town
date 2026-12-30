import { coastSubject } from './coast-sketches.js';

const edgeKey = (a,b) => Math.min(a,b)*20+Math.max(a,b);

export function sketchEdges(id) {
  const line=coastSubject(id)?.line || [];
  return line.slice(1).map((to,i)=>[line[i],to]);
}

// 剩余图的奇点由当前位置和终点确定，走遍全部边还需所有未画笔画相连。
function connected(edges,start) {
  const seen=new Set([start]);
  let changed=true;
  while(changed) {
    changed=false;
    for (const [a,b] of edges) {
      if (seen.has(a)===seen.has(b)) continue;
      seen.add(a); seen.add(b);
      changed=true;
    }
  }
  return edges.every(([a])=>seen.has(a));
}

export function inkStatus(id,trail) {
  const edges=sketchEdges(id);
  if (!edges.length || !Array.isArray(trail) || !trail.length || trail.length>edges.length+1 ||
      trail[0]!==edges[0][0] || !trail.every(n=>Number.isInteger(n) && n>=0 && n<20)) return null;
  const left=new Map(edges.map(pair=>[edgeKey(...pair),pair]));
  for (let i=1;i<trail.length;i++) {
    if (!left.delete(edgeKey(trail[i-1],trail[i]))) return null;
  }
  const at=trail.at(-1);
  const remaining=Array.from(left.values());
  const steps=remaining.filter(([a,b])=>a===at || b===at);
  const next=pair=>pair[0]===at ? pair[1] : pair[0];
  const choices=steps.map(next);
  const good=steps.filter(pair=>connected(remaining.filter(p=>p!==pair),next(pair))).map(next);
  return {at,choices,good,done:left.size===0,left:left.size};
}
