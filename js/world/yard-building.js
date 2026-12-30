// Renderer-free building rules shared by placement, save validation and movement.
import { BUILD_LEVEL_HEIGHT, MAX_BUILD_LEVEL, MAX_BUILD_FLOOR } from './build-constants.js';
import { BUILD_SLOPED_ROOF_IDS } from './build-roof-profiles.js';
export const YARD_LEVEL_HEIGHT = BUILD_LEVEL_HEIGHT;
export const MAX_YARD_LEVEL = MAX_BUILD_LEVEL;
export const maxBuildBaseLevel = id => id === 'yard_foundation' ? 0 : isBuildRoof(id) ? MAX_YARD_LEVEL : id === 'yard_stairs' ? MAX_BUILD_FLOOR - 1 : MAX_BUILD_FLOOR;
export const MAX_BUILD_SPAN = 5;
export const BUILD_STEP_HEIGHT = 0.25;
export const BUILD_STAIRS_STEPS = 15;
const ROOFS = new Set(['yard_roof','yard_roof_flat',...BUILD_SLOPED_ROOF_IDS]);
const STRUCTURES = new Set(['yard_foundation','yard_column','yard_slab','yard_stairs','yard_wall','yard_door','yard_window','yard_railing',...ROOFS]);
const WALLS = new Set(['yard_wall','yard_door','yard_window']);
const EDGES = new Set([...WALLS,'yard_railing']);
const WALKABLE_SURFACES = new Set(['yard_slab','yard_foundation','yard_stairs','yard_roof_flat']);
const YARD_ONLY_IDS = new Set(['plot','bigplot','pond']);
const CARDINAL_DIRS = Object.freeze([[1,0],[-1,0],[0,1],[0,-1]]);
const SEAM_DIRS = Object.freeze([[1,0],[0,1]]);
const STAIR_EDGES = Object.freeze([-1,1]);
export const isBuildStructure = id => STRUCTURES.has(id);
export const isYardStructure = isBuildStructure;
export const isBuildEdge = id => EDGES.has(id);
export const isBuildRoof = id => ROOFS.has(id);
export const yardLevel = e => Number.isInteger(e?.level) ? e.level : 0;
export const yardCellKey = (x,z,level=0) => `${x},${z},${level}`;
const cell = (x,z) => `${x},${z}`;
export function yardFootprint(e,defs) {
  const size=defs[e?.id]?.size;if(!size)return null;
  const [w,d]=(e.rot||0)%2?[size[1],size[0]]:size;
  return {x0:e.gx,x1:e.gx+w,z0:e.gz,z1:e.gz+d,w,d};
}
export function buildCells(e,defs) {
  const f=yardFootprint(e,defs),cells=[];if(!f)return cells;
  for(let x=f.x0;x<f.x1;x++)for(let z=f.z0;z<f.z1;z++)cells.push([x,z]);return cells;
}
export function buildEdges(e) {
  const {gx:x,gz:z}=e,l=yardLevel(e),r=e.rot||0;
  if(r===0)return [`h,${x},${z},${l}`,`h,${x+1},${z},${l}`];
  if(r===1)return [`v,${x},${z},${l}`,`v,${x},${z+1},${l}`];
  if(r===2)return [`h,${x},${z+1},${l}`,`h,${x+1},${z+1},${l}`];
  return [`v,${x+1},${z},${l}`,`v,${x+1},${z+1},${l}`];
}
function crossedEdge(x,z,dx,dz,l) {return dx?`v,${x+(dx>0?1:0)},${z},${l}`:`h,${x},${z+(dz>0?1:0)},${l}`;}
function addWallAnchors(anchors,e) {
  // A load-bearing edge supports floor cells on either side of that edge.
  for(const edge of buildEdges(e)){
    const [axis,xText,zText]=edge.split(','),x=Number(xText),z=Number(zText);
    anchors.add(cell(x,z));anchors.add(axis==='h'?cell(x,z-1):cell(x-1,z));
  }
}
function roomIndex(records,defs) {
  const covers=new Set(),tops=new Map(),walls=new Set();
  for(const e of records){
    const level=yardLevel(e);
    if(ROOFS.has(e.id)||e.id==='yard_slab')for(const [x,z]of buildCells(e,defs)){
      covers.add(yardCellKey(x,z,level));
      tops.set(cell(x,z),Math.max(tops.get(cell(x,z))||0,level));
    }
    if(WALLS.has(e.id))for(const k of buildEdges(e))walls.add(k);
  }
  return {covers,tops,walls,closed:new Map()};
}
function interiorFrom(index,e,defs) {
  const level=yardLevel(e),footprint=buildCells(e,defs);
  for(const [sx,sz]of footprint){
    const start=yardCellKey(sx,sz,level);
    if(!index.closed.has(start)){
      const queue=[[sx,sz,level]],seen=new Set([start]);let closed=true;
      const visit=(x,z,l)=>{
        const k=yardCellKey(x,z,l);if(seen.has(k))return;
        seen.add(k);queue.push([x,z,l]);
      };
      for(let i=0;i<queue.length;i++){
        const [x,z,l]=queue[i];
        // An uncovered column leads outside. This also bounds the flood fill.
        if((index.tops.get(cell(x,z))||0)<=l){closed=false;continue;}
        for(const [dx,dz]of CARDINAL_DIRS)if(!index.walls.has(crossedEdge(x,z,dx,dz,l)))visit(x+dx,z+dz,l);
        // Upper floors are ceilings below. Open stairwells can connect rooms
        // across storeys, provided the whole connected space remains enclosed.
        if(!index.covers.has(yardCellKey(x,z,l+1)))visit(x,z,l+1);
        if(l>0&&!index.covers.has(yardCellKey(x,z,l)))visit(x,z,l-1);
      }
      for(const k of seen)index.closed.set(k,closed);
    }
    if(!index.closed.get(start))return false;
  }
  return footprint.length>0;
}
export function isBuildInterior(records,defs,e) {return interiorFrom(roomIndex(records,defs),e,defs);}
export function buildInteriorChecker(records,defs) {
  const index=roomIndex(records,defs);
  return e=>interiorFrom(index,e,defs);
}
function spread(cells,seeds) {
  const distances=new Map(),queue=[];
  for(const k of seeds)if(cells.has(k)){distances.set(k,0);queue.push(k);}
  for(let i=0;i<queue.length;i++){
    const k=queue[i],d=distances.get(k);if(d>=MAX_BUILD_SPAN)continue;
    const [x,z]=k.split(',').map(Number);
    for(const [dx,dz]of CARDINAL_DIRS){const n=cell(x+dx,z+dz);if(cells.has(n)&&!distances.has(n)){distances.set(n,d+1);queue.push(n);}}
  }
  return distances;
}
// 诊断直接读取承重扩散的结果。构件的记录顺序和宽度不决定第一个断点。
function spanIssue(cells, distances, level, material) {
  let closest = null;
  for (const key of cells) {
    if (distances.has(key)) continue;
    const [x, z] = key.split(',').map(Number);
    const touches = (dx, dz) => distances.has(cell(x + dx, z + dz));
    const edge = CARDINAL_DIRS.some(([dx, dz]) => touches(dx, dz));
    const across = CARDINAL_DIRS.some(([dx, dz]) => touches(dx * 2, dz * 2));
    const corner = [-1, 1].some(dx => touches(dx, -1) || touches(dx, 1));
    const rank = edge ? 0 : across ? 1 : corner ? 2 : 3;
    const best = closest && (rank - closest.rank || z - closest.z || x - closest.x);
    if (!closest || best < 0) closest = { rank, x, z };
  }
  const { rank, x, z } = closest;
  const what = material === 'roof' ? '屋顶' : '楼板';
  const reason = [
    [ 'span', `到了第 ${MAX_BUILD_SPAN + 1} 格，超过 ${MAX_BUILD_SPAN} 格。请在下方补连续落地的柱或墙。` ],
    [ 'gap', '中间隔了一格，先接上断开的边，或在下方补承重柱。' ],
    [ 'corner', '仅斜角相接，移到共用一条边的位置才能传递支撑。' ],
    [ 'base', material === 'roof' ? '没有支撑，先接到下层墙顶或落地柱上。' : '没有支撑，请从地面逐层接柱或墙，再铺板。' ]
  ][rank];
  return { kind: 'support', reason: reason[0], material, highlight: { x, z, level },
    text: `${planeName(level)} · (${x}, ${z}) ${what}${reason[1]}` };
}

export function validateYardLayout(records,defs,options={}) {
  let maxDistance=0;const supportMap={},roofSupportMap={};
  const fail=(error,issue)=>({ok:false,error,maxDistance,supportMap,roofSupportMap,...(issue?{issue}:{})});
  if(!Array.isArray(records))return fail('建造布局无效');
  const maxLevel=options.legacyHeight?4:MAX_YARD_LEVEL;
  const volume=new Map(),under=new Map(),edges=new Set(),foundation=new Set();
  const floors=Array.from({length:maxLevel+1},()=>new Set()),roofs=Array.from({length:maxLevel+1},()=>new Set());
  const columns=new Set(),rootColumns=new Set(),rootWalls=new Set(),rootWallEdges=new Set();
  for(const e of records){
    const def=defs[e?.id],level=yardLevel(e),rot=e?.rot??0;
    if(!def||!Number.isInteger(e.gx)||!Number.isInteger(e.gz)||!Number.isInteger(rot)||rot<0||rot>3||(e.level!==undefined&&!Number.isInteger(e.level))||level<0||level>maxLevel)return fail('家具位置或楼层无效');
    if(options.zone&&options.zone!=='build'&&isBuildStructure(e.id))return fail('建筑只能在独立建造岛搭建');
    if(e.id==='yard_foundation'&&level!==0)return fail('地基只能放在地面');
    if(options.legacyHeight){if((['yard_column','yard_stairs'].includes(e.id)||WALLS.has(e.id))&&level>=maxLevel)return fail('旧建筑支撑层级无效');}
    else if(level>maxBuildBaseLevel(e.id))return fail(e.id==='yard_stairs'?'房屋最多3楼：阶梯只能从1楼通往2楼，或从2楼通往3楼':'房屋最多3楼，三楼上方只可放置封顶屋顶');
    if(ROOFS.has(e.id)&&level===0)return fail('屋顶需盖在房间上一层，先在下面搭建承重柱或墙');
    if(YARD_ONLY_IDS.has(e.id))return fail('田地、果树田和池塘请放在原来的后院');
    const cells=buildCells(e,defs);
    if(!cells.length)return fail('建筑尺寸无效');
    for(const [x,z]of cells)if(options.inBounds&&!options.inBounds(x,z)||options.blocked?.has(cell(x,z)))return fail('物件超出建造岛范围或挡住入口');
    if(EDGES.has(e.id)){for(const k of buildEdges(e)){if(edges.has(k))return fail('同一条边不能重复搭墙、门窗或栏杆');edges.add(k);}}
    else for(const [x,z]of cells){
      const k=yardCellKey(x,z,level),c=cell(x,z);
      if(e.id==='yard_slab'){if(floors[level].has(c))return fail('同层楼板发生重叠');floors[level].add(c);}
      else if(ROOFS.has(e.id)){if(roofs[level].has(c))return fail('同层屋顶发生重叠');roofs[level].add(c);}
      else if(e.id==='yard_foundation'){if(foundation.has(c))return fail('地基发生重叠');foundation.add(c);}
      else {const layer=def.under?under:volume;if(layer.has(k))return fail('同层的家具、柱子或阶梯发生重叠');layer.set(k,e);if(e.id==='yard_column')columns.add(k);}
    }
  }
  for(const e of records){
    const def=defs[e.id];
    if(def.flat||def.under||EDGES.has(e.id)||ROOFS.has(e.id)||['yard_slab','yard_foundation'].includes(e.id))continue;
    const f=yardFootprint(e,defs),l=yardLevel(e);
    for(let x=f.x0+1;x<f.x1;x++)for(let z=f.z0;z<f.z1;z++)if(edges.has(`v,${x},${z},${l}`))return fail('墙、门窗或栏杆不能穿过家具和阶梯内部，请挪到物件外侧');
    for(let z=f.z0+1;z<f.z1;z++)for(let x=f.x0;x<f.x1;x++)if(edges.has(`h,${x},${z},${l}`))return fail('墙、门窗或栏杆不能穿过家具和阶梯内部，请挪到物件外侧');
  }
  // Only an unbroken vertical chain from ground creates a new load-bearing root.
  for(let l=0;l<maxLevel;l++)for(const k of columns){const [x,z,level]=k.split(',').map(Number);if(level===l&&(l===0||rootColumns.has(yardCellKey(x,z,l-1))))rootColumns.add(k);}
  for(let l=0;l<maxLevel;l++)for(const e of records)if(WALLS.has(e.id)&&yardLevel(e)===l){
    const wallEdges=buildEdges(e);
    if(l===0||wallEdges.every(k=>rootWallEdges.has(k.replace(/,\d+$/,`,${l-1}`)))){
      rootWalls.add(e);for(const k of wallEdges)rootWallEdges.add(k);
    }
  }
  const floorDistance=[];
  for(let l=0;l<=maxLevel;l++){
    const seeds=l===0?floors[0]:new Set([...rootColumns].filter(k=>Number(k.split(',')[2])===l-1).map(k=>k.split(',').slice(0,2).join(',')));
    if(l>0)for(const e of rootWalls)if(yardLevel(e)===l-1)addWallAnchors(seeds,e);
    const dist=spread(floors[l],seeds);floorDistance.push(dist);
    for (const [k, d] of dist) {
      maxDistance = Math.max(maxDistance, d);
      supportMap[`${k},${l}`] = d;
    }
    if (dist.size !== floors[l].size) {
      const issue = spanIssue(floors[l], dist, l, 'floor');
      return fail(issue.text, issue);
    }
  }
  // Edge pieces can be placed from either face of a floor perimeter. Their
  // storage footprint must not make an identical physical wall lose support.
  const supported=(e)=>yardLevel(e)===0||(EDGES.has(e.id)&&!options.legacyHeight
    ?buildEdges(e).every(k=>{const [axis,x0,z0]=k.split(','),x=Number(x0),z=Number(z0),dist=floorDistance[yardLevel(e)];return dist.has(cell(x,z))||dist.has(axis==='h'?cell(x,z-1):cell(x-1,z));})
    :buildCells(e,defs).every(([x,z])=>floorDistance[yardLevel(e)].has(cell(x,z))));
  for(const e of records){
    if(e.id==='yard_slab'||ROOFS.has(e.id)||e.id==='yard_foundation')continue;
    if(e.id==='yard_column'&&rootColumns.has(yardCellKey(e.gx,e.gz,yardLevel(e))))continue;
    if(rootWalls.has(e))continue;
    if (!supported(e)) {
      const level = yardLevel(e);
      const name = defs[e.id].name || '上层构件';
      const remedy = EDGES.has(e.id) || e.id === 'yard_column' ? '从地面连续接柱墙，或放在完整的楼板上。' : '在下方铺满相连的楼板。';
      const text = `${level + 1}F · (${e.gx}, ${e.gz}) ${name}没有支撑。请${remedy}`;
      return fail(text, { kind: 'support', reason: 'base', text, highlight: { x: e.gx, z: e.gz, level } });
    }
  }
  for(let l=1;l<=maxLevel;l++){
    const anchors=new Set();
    for(const k of rootColumns){const [x,z,base]=k.split(',').map(Number);if(base===l-1)anchors.add(cell(x,z));}
    for(const e of records)if(WALLS.has(e.id)&&yardLevel(e)===l-1&&(rootWalls.has(e)||supported(e)))addWallAnchors(anchors,e);
    const dist=spread(roofs[l],anchors);
    for (const [k, d] of dist) roofSupportMap[`${k},${l}`] = d;
    if (dist.size !== roofs[l].size) {
      const issue = spanIssue(roofs[l], dist, l, 'roof');
      return fail(issue.text, issue);
    }
  }
  if(!options.legacyHeight&&!options.allowBlockedStairs&&buildStairObstructions(records,defs).length)return fail('楼板或屋顶挡住了楼梯通道：请留出楼梯上方的开口，楼板接在最高一级的外沿');
  let rooms;
  for(const e of records){const def=defs[e.id];if(def.indoor!==true&&!def.indoorOnly)continue;rooms??=roomIndex(records,defs);if(!interiorFrom(rooms,e,defs))return fail('室内家具需要墙、门窗和楼板或屋顶围合；楼梯井可连通封闭的上层，拆开外墙或天花前请先收回受影响的室内家具');}
  return {ok:true,maxDistance,supportMap,roofSupportMap};
}
// Check the centre walking corridor, including player radius and headroom.
// A correctly adjacent landing is outside these swept stair tread rectangles.
export function buildStairObstructions(records,defs) {
  const blockers=records.filter(e=>e.id==='yard_slab'||ROOFS.has(e.id)),result=[];
  for(const stairs of records){
    if(stairs.id!=='yard_stairs')continue;
    const f=yardFootprint(stairs,defs),base=yardLevel(stairs)*YARD_LEVEL_HEIGHT,a=(stairs.rot||0)*Math.PI/2,c=Math.cos(a),s=Math.sin(a);
    for(const blocker of blockers){
      // A pitched roof on the stair's own storey also occupies its low treads.
      // Only these two levels can intersect this stair and the player's head.
      if(yardLevel(blocker)<yardLevel(stairs)||yardLevel(blocker)>yardLevel(stairs)+1)continue;
      const b=yardFootprint(blocker,defs),cap=yardLevel(blocker)*YARD_LEVEL_HEIGHT,walkable=blocker.id==='yard_slab'||blocker.id==='yard_roof_flat',bottom=cap-(blocker.id==='yard_slab'?.16:blocker.id==='yard_roof_flat'?.14:0),top=cap+(walkable?0:1.1);
      let blocked=false;
      for(let i=0;i<BUILD_STAIRS_STEPS&&!blocked;i++){
        const foot=base+(i+1)*YARD_LEVEL_HEIGHT/BUILD_STAIRS_STEPS;
        if(foot+1.65<=bottom+.03||foot>=top-(walkable?.25:.03))continue;
        const run=-1.5+(i+.5)*3/BUILD_STAIRS_STEPS,cx=f.x0+f.w/2+s*run,cz=f.z0+f.d/2+c*run;
        const rx=Math.abs(s)*(.1+.36)+Math.abs(c)*.36,rz=Math.abs(c)*(.1+.36)+Math.abs(s)*.36;
        blocked=cx+rx>b.x0+1e-6&&cx-rx<b.x1-1e-6&&cz+rz>b.z0+1e-6&&cz-rz<b.z1-1e-6;
      }
      if(blocked)result.push({stairs,blocker});
    }
  }
  return result;
}
export function yardSurfaceAt(records,defs,x,z,currentY=0) {
  let height=0,blocker=0;
  for(const e of records){
    if(!WALKABLE_SURFACES.has(e.id))continue;
    const size=defs[e?.id]?.size;if(!size)continue;
    const odd=(e.rot||0)%2,w=odd?size[1]:size[0],d=odd?size[0]:size[1];
    const x0=e.gx,x1=x0+w,z0=e.gz,z1=z0+d;
    if(x<x0-1e-7||x>=x1-1e-7||z<z0-1e-7||z>=z1-1e-7)continue;
    const base=yardLevel(e)*YARD_LEVEL_HEIGHT;
    let top=base;
    if(e.id==='yard_stairs'){
      const dx=x-x0-w/2,dz=z-z0-d/2,a=(e.rot||0)*Math.PI/2,localZ=dx*Math.sin(a)+dz*Math.cos(a);
      const step=Math.max(1,Math.min(BUILD_STAIRS_STEPS,Math.floor((localZ+1.5)/3*BUILD_STAIRS_STEPS+1e-7)+1));
      top+=step*YARD_LEVEL_HEIGHT/BUILD_STAIRS_STEPS;
      if(top>currentY+BUILD_STEP_HEIGHT&&base<currentY+1.65&&top>currentY)blocker=Math.max(blocker,top);
    }
    if(top<=currentY+BUILD_STEP_HEIGHT)height=Math.max(height,top);
  }
  return Math.max(height,blocker);
}
export function yardStepAllowed(from,to) {return Number.isFinite(from)&&Number.isFinite(to)&&Math.abs(to-from)<=BUILD_STEP_HEIGHT+1e-7;}
function stairTreadAt(e,defs,x,z) {
  const size=defs[e?.id]?.size;if(!size)return null;
  const odd=(e.rot||0)%2,w=odd?size[1]:size[0],d=odd?size[0]:size[1];
  const x0=e.gx,x1=x0+w,z0=e.gz,z1=z0+d;
  if(x<x0||x>=x1||z<z0||z>=z1)return null;
  const a=(e.rot||0)*Math.PI/2,run=(x-x0-w/2)*Math.sin(a)+(z-z0-d/2)*Math.cos(a);
  const step=Math.max(1,Math.min(BUILD_STAIRS_STEPS,Math.floor((run+1.5)/3*BUILD_STAIRS_STEPS+1e-7)+1));
  return yardLevel(e)*YARD_LEVEL_HEIGHT+step*YARD_LEVEL_HEIGHT/BUILD_STAIRS_STEPS;
}
// Low treads are not sideways ramps. Enter/leave through the stair ends until
// reaching the top landing. Adjacent stair runs may join across equal treads;
// ground beside a low tread is not a matching stair surface.
export function yardMoveAllowed(records,defs,from,to) {
  if(!yardStepAllowed(from.y,to.y))return false;
  for(const e of records){
    if(e.id!=='yard_stairs')continue;
    const base=yardLevel(e)*YARD_LEVEL_HEIGHT,top=base+YARD_LEVEL_HEIGHT;
    if(Math.max(from.y,to.y)+1.65<=base+.03||Math.min(from.y,to.y)>=top-BUILD_STEP_HEIGHT)continue;
    const size=defs[e?.id]?.size;if(!size)continue;
    const odd=(e.rot||0)%2,w=odd?size[1]:size[0],d=odd?size[0]:size[1];
    const a=(e.rot||0)*Math.PI/2,c=Math.cos(a),s=Math.sin(a),cx=e.gx+w/2,cz=e.gz+d/2;
    const pu=(from.x-cx)*c-(from.z-cz)*s,pv=(from.x-cx)*s+(from.z-cz)*c;
    const qu=(to.x-cx)*c-(to.z-cz)*s,qv=(to.x-cx)*s+(to.z-cz)*c;
    const du=qu-pu;
    if(Math.abs(du)<1e-9)continue;
    for(const edge of STAIR_EDGES){
      const at=(edge-pu)/du;
      if(at<0||at>1)continue;
      const run=pv+(qv-pv)*at;
      if(run>-1.5+1e-7&&run<1.5-1e-7){
        const inside=edge-Math.sign(edge)*1e-5,outside=edge+Math.sign(edge)*1e-5;
        const h=stairTreadAt(e,defs,cx+inside*c+run*s,cz-inside*s+run*c);
        const ox=cx+outside*c+run*s,oz=cz-outside*s+run*c;
        let joined=false;
        if(h!==null){
          for(const other of records){
            if(other!==e&&other.id==='yard_stairs'&&Math.abs((stairTreadAt(other,defs,ox,oz)??-Infinity)-h)<1e-7){joined=true;break;}
          }
        }
        if(!joined)return false;
      }
    }
  }
  return true;
}
// World-space rectangles. Floors are thin ceilings below and walkable above;
// the door has two jambs and an overhead lintel, leaving a real passage.
export function buildCollisionRects(e,defs,lot={x0:0,z0:0}) {
  if(!isBuildStructure(e.id))return [];
  const f=yardFootprint(e,defs),a=(e.rot||0)*Math.PI/2,c=Math.cos(a),s=Math.sin(a),cx=(lot.x0||0)+e.gx+f.w/2,cz=(lot.z0||0)+e.gz+f.d/2,base=yardLevel(e)*YARD_LEVEL_HEIGHT;
  const rect=(x,z,w,d,y0,y1,walkable=false)=>{
    const hw=w/2,hd=d/2;
    const xA=cx+(x-hw)*c+(z-hd)*s,zA=cz-(x-hw)*s+(z-hd)*c;
    const xB=cx+(x-hw)*c+(z+hd)*s,zB=cz-(x-hw)*s+(z+hd)*c;
    const xC=cx+(x+hw)*c+(z-hd)*s,zC=cz-(x+hw)*s+(z-hd)*c;
    const xD=cx+(x+hw)*c+(z+hd)*s,zD=cz-(x+hw)*s+(z+hd)*c;
    return {x0:Math.min(xA,xB,xC,xD),x1:Math.max(xA,xB,xC,xD),z0:Math.min(zA,zB,zC,zD),z1:Math.max(zA,zB,zC,zD),y0:base+y0,y1:base+y1,walkable};
  };
  if(e.id==='yard_column')return [rect(0,0,.3,.3,0,3)];
  if(e.id==='yard_slab')return [rect(0,0,2,2,-.16,0,true)];
  if(e.id==='yard_roof_flat')return [rect(0,0,2,2,-.14,0,true)];
  if(e.id==='yard_foundation')return [rect(0,0,2,2,-.22,0,true)];
  if(e.id==='yard_wall'||e.id==='yard_window')return [rect(0,-.5,2,.16,0,3)];
  if(e.id==='yard_railing')return [rect(0,-.5,2,.13,0,1.05)];
  if(e.id==='yard_door'){
    const parts=[rect(-.88,-.5,.24,.18,0,3),rect(.88,-.5,.24,.18,0,3)];
    for(let i=0;i<12;i++){const x0=-.76+i*1.52/12,x1=x0+1.52/12,y=2+Math.sqrt(Math.max(0,.76**2-Math.max(x0*x0,x1*x1)));parts.push(rect((x0+x1)/2,-.5,x1-x0,.18,y,3));}
    return parts;
  }
  if(ROOFS.has(e.id))return [rect(0,0,2,2,0,1.1)];
  return [];
}

// ═══════════ 第 22 组「海风岛自由建造」10 项（纯规则/纯数据，只复用既有构件 id，不改存档契约）═══════════

// 1) 基础构件收口：只建议用已有构件（yard_column / yard_railing / yard_roof），不新增 id。
export function buildTrimSuggestions(entries = []) {
  const list = Array.isArray(entries) ? entries : [];
  const cellsOf = (entry) => {
    const size = entry.size || [1, 1];
    const [w, d] = (entry.rot || 0) % 2 ? [size[1], size[0]] : size;
    const out = [];
    for (let x = 0; x < w; x++) for (let z = 0; z < d; z++) out.push({ x: entry.gx + x, z: entry.gz + z, level: yardLevel(entry) });
    return out;
  };
  const walls = list.filter((entry) => WALLS.has(entry.id));
  const columns = new Set(list.filter((entry) => entry.id === 'yard_column').map((entry) => yardCellKey(entry.gx, entry.gz, yardLevel(entry))));
  const corners = new Map();
  for (const wall of walls) {
    for (const cellRef of cellsOf(wall)) {
      const key = yardCellKey(cellRef.x, cellRef.z, cellRef.level);
      corners.set(key, (corners.get(key) || 0) + 1);
    }
  }
  const missing = [];
  const seenSeam = new Set();
  for (const [key] of corners) {
    const [x, z, level] = key.split(',').map(Number);
    for (const [dx, dz] of SEAM_DIRS) {
      const other = yardCellKey(x + dx, z + dz, level);
      if (!corners.has(other) || columns.has(key) || columns.has(other)) continue;
      const seam = [key, other].sort().join('|');
      if (seenSeam.has(seam)) continue;
      seenSeam.add(seam);
      missing.push({ x, z, level, suggestion: 'yard_column', why: '两面墙在此相接，补一根转角柱才不露缝' });
    }
  }
  const trimmed = missing.slice(0, 12);
  const roofs = list.filter((entry) => isBuildRoof(entry.id));
  const railings = list.filter((entry) => entry.id === 'yard_railing');
  return {
    corners: trimmed, roofs: roofs.length, railings: railings.length,
    line: trimmed.length ? `有 ${trimmed.length} 处墙角还缺转角柱` : '墙角都收好了',
    note: '收口只建议用现有构件（转角柱 / 栏杆 / 屋顶），不新增构件 id，也不改存档校验。',
  };
}

// 2) 批量与对称：框选、复制、镜像
export function buildSelectionRect(a, b) {
  if (!a || !b) return null;
  const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), z0 = Math.min(a.z, b.z), z1 = Math.max(a.z, b.z);
  return { x0, x1, z0, z1, cols: x1 - x0 + 1, rows: z1 - z0 + 1, cells: (x1 - x0 + 1) * (z1 - z0 + 1) };
}
export function buildSelection(entries = [], rect = null) {
  if (!rect) return [];
  return (Array.isArray(entries) ? entries : []).filter((entry) => entry.gx >= rect.x0 && entry.gx <= rect.x1 && entry.gz >= rect.z0 && entry.gz <= rect.z1);
}
export function buildMirror(entries = [], { axis = 'x', origin = 0 } = {}) {
  return (Array.isArray(entries) ? entries : []).map((entry) => {
    const size = entry.size || [1, 1];
    const [w, d] = (entry.rot || 0) % 2 ? [size[1], size[0]] : size;
    if (axis === 'x') return { ...entry, gx: origin * 2 - entry.gx - (w - 1), rot: entry.rot || 0 };
    return { ...entry, gz: origin * 2 - entry.gz - (d - 1), rot: entry.rot || 0 };
  });
}
export function buildCopy(entries = [], { dx = 0, dz = 0, dlevel = 0 } = {}) {
  return (Array.isArray(entries) ? entries : []).map((entry) => ({
    ...entry, gx: entry.gx + dx, gz: entry.gz + dz, level: Math.max(0, Math.min(MAX_YARD_LEVEL, yardLevel(entry) + dlevel)),
  }));
}

// 3) 楼层与屋顶独立显隐
export function buildLayers(entries = []) {
  const list = Array.isArray(entries) ? entries : [];
  const floors = new Map(), roofs = [];
  for (const entry of list) {
    if (isBuildRoof(entry.id)) { roofs.push(entry); continue; }
    const level = yardLevel(entry);
    floors.set(level, (floors.get(level) || 0) + 1);
  }
  return {
    floors: [...floors.entries()].sort((a, b) => a[0] - b[0]).map(([level, count]) => ({ level, count, name: `${level + 1} 楼` })),
    roofs: roofs.length,
    line: `楼层：${[...floors.entries()].sort((a, b) => a[0] - b[0]).map(([level, count]) => `${level + 1}F ${count} 件`).join(' · ') || '暂无可数楼层'} · 屋顶 ${roofs.length} 件`,
  };
}
export function buildVisible(entries = [], { floors = null, roofs = true } = {}) {
  const keep = floors ? new Set(floors) : null;
  return (Array.isArray(entries) ? entries : []).filter((entry) => {
    if (isBuildRoof(entry.id)) return roofs;
    return !keep || keep.has(yardLevel(entry));
  });
}

// 4) 结构错误可视化：缺支撑 / 堵门 / 布局校验原因都映射到格点高亮，并附带零 GC 承重预览轮廓提示
const SUPPORT_CONTOUR_PRESET = Object.freeze({
  validColor: '#7be0b8',
  warnColor: '#f6c36b',
  dangerColor: '#f07167',
  spanLimit: MAX_BUILD_SPAN,
  outlineWidth: 0.045,
  pulseHz: 1.6,
});
export function buildIssueHighlights(entries = [], defs = null, options = {}) {
  const list = Array.isArray(entries) ? entries : [];
  const validation = defs ? validateYardLayout(list, defs, { zone: 'build', freeBuild: true, ...options }) : null;
  const issues = [];
  if (!validation) issues.push({ kind: 'other', text: '缺少构件尺寸，暂时无法检查承重', highlight: null });
  if (validation && !validation.ok) {
    issues.push(validation.issue || { kind: 'other', text: validation.error, highlight: null });
  }
  const blockers = new Set(list.filter((entry) => ['yard_wall', 'yard_window'].includes(entry.id)).map((entry) => yardCellKey(entry.gx, entry.gz, yardLevel(entry))));
  for (const door of list.filter((entry) => entry.id === 'yard_door')) {
    const level = yardLevel(door);
    const around = CARDINAL_DIRS.map(([dx, dz]) => yardCellKey(door.gx + dx, door.gz + dz, level));
    if (around.every((key) => blockers.has(key))) issues.push({ text: `门口四面都被挡住：${door.gx},${door.gz}`, highlight: { x: door.gx, z: door.gz, level }, kind: 'door' });
  }
  return {
    ok: issues.length === 0, issues,
    supportMap: validation?.supportMap || {}, roofSupportMap: validation?.roofSupportMap || {},
    contour: SUPPORT_CONTOUR_PRESET,
    line: issues.length ? issues.map((issue) => issue.text).slice(0, 2).join(' ') : '结构检查通过',
    note: issues.some(issue => issue.highlight) ? '请检查高亮的 × 和对应楼层' : issues.length ? '请调整布局' : '结构检查通过',
  };
}

// 5) 楼层锁定与当前工作平面（含承重轮廓与水体微光高度衰减系数）
function planeName(level) {
  return level >= MAX_YARD_LEVEL ? '屋顶' : `${level + 1}F`;
}
export function buildWorkPlane(level = 0) {
  const locked = Math.max(0, Math.min(MAX_YARD_LEVEL, Math.floor(Number(level) || 0)));
  return {
    name: planeName(locked), level: locked, y: locked * BUILD_LEVEL_HEIGHT, ghostY: locked * BUILD_LEVEL_HEIGHT + 0.02,
    label: locked >= MAX_YARD_LEVEL ? '屋顶（顶层，只能封顶）' : `${locked + 1}F 工作平面`,
    lock: true,
    contourColor: locked === 0 ? '#7be0b8' : locked >= MAX_YARD_LEVEL ? '#f6c36b' : '#8ecae6',
    waterShimmer: locked === 0 ? 1 : Math.max(0.35, 1 - locked * 0.22),
    line: `点「选本层」将选区锁定在 ${planeName(locked)} 的可见构件上。示例蓝图从地面搭建。`,
  };
}

// 6) 材料色系：三套完整建筑语言（走既有 swatch 字段，不新增构件；附带墙/顶/梯/露台/泳池 3D 光感与水体微光参数）
export const BUILD_MATERIAL_SETS = Object.freeze([
  Object.freeze({
    id: 'oak', name: '原木小屋', swatch: 2, parts: ['yard_wall', 'yard_slab', 'yard_roof'], color: '#c9a273',
    finish: Object.freeze({ roughness: 0.68, metalness: 0.04, sheen: 0.24, warmRim: '#ffe5b4', waterCaustics: '#7fd8be' }),
  }),
  Object.freeze({
    id: 'stone', name: '白石回廊', swatch: 3, parts: ['yard_foundation', 'yard_column', 'yard_railing'], color: '#e9e2da',
    finish: Object.freeze({ roughness: 0.46, metalness: 0.08, sheen: 0.32, warmRim: '#fff3d6', waterCaustics: '#89e0f4' }),
  }),
  Object.freeze({
    id: 'brick', name: '砖红工坊', swatch: 4, parts: ['yard_wall', 'yard_foundation', 'yard_stairs'], color: '#c4705a',
    finish: Object.freeze({ roughness: 0.72, metalness: 0.05, sheen: 0.18, warmRim: '#ffd2a6', waterCaustics: '#76c7d2' }),
  }),
]);
export function buildMaterialFor(id) {
  return BUILD_MATERIAL_SETS.find((set) => set.parts.includes(id)) || BUILD_MATERIAL_SETS[0];
}
export function buildMaterialPatch(entry, setId) {
  const set = BUILD_MATERIAL_SETS.find((item) => item.id === setId);
  if (!set || !entry) return null;
  return { ...entry, swatch: set.swatch };
}
export function buildMaterialSummary(entries = []) {
  const counts = {};
  for (const entry of entries) {
    const set = BUILD_MATERIAL_SETS.find((item) => item.swatch === (entry.swatch || 2)) || BUILD_MATERIAL_SETS[0];
    counts[set.id] = (counts[set.id] || 0) + 1;
  }
  return {
    rows: BUILD_MATERIAL_SETS.map((set) => ({ id: set.id, name: set.name, color: set.color, finish: set.finish, count: counts[set.id] || 0 })),
    line: BUILD_MATERIAL_SETS.map((set) => (counts[set.id] ? `${set.name}×${counts[set.id]}` : '')).filter(Boolean).join(' · ') || '还没选材料色系',
  };
}

// 7) 示例蓝图 + 渐进步骤（可拆解，坐标相对原点）
export const BUILD_BLUEPRINTS = Object.freeze([
  // 坐标按构件的真实占地排：楼板/屋顶 2×2、墙与门窗 2×1、柱 1×1、台阶 2×3。
  // 柱与墙必须从地面竖直连续（level 0），屋顶只能盖在墙顶上一层，否则 validateYardLayout 会拒绝。
  Object.freeze({ id: 'hut', name: '3×3 原木小屋', difficulty: 1,
    steps: ['四角立柱', '四面砌墙，南面留门', '盖上一层平屋顶', '想加高就再立柱墙、铺楼板'],
    parts: [
      { id: 'yard_column', dx: 0, dz: 0, level: 0 }, { id: 'yard_column', dx: 3, dz: 0, level: 0 },
      { id: 'yard_column', dx: 0, dz: 3, level: 0 }, { id: 'yard_column', dx: 3, dz: 3, level: 0 },
      { id: 'yard_wall', dx: 0, dz: 0, level: 0, rot: 0 }, { id: 'yard_wall', dx: 2, dz: 0, level: 0, rot: 0 },
      { id: 'yard_wall', dx: 0, dz: 0, level: 0, rot: 1 }, { id: 'yard_wall', dx: 0, dz: 2, level: 0, rot: 1 },
      { id: 'yard_wall', dx: 3, dz: 0, level: 0, rot: 3 }, { id: 'yard_wall', dx: 3, dz: 2, level: 0, rot: 3 },
      { id: 'yard_door', dx: 0, dz: 3, level: 0, rot: 0 }, { id: 'yard_wall', dx: 2, dz: 3, level: 0, rot: 0 },
      { id: 'yard_slab', dx: 0, dz: 0, level: 0 }, { id: 'yard_slab', dx: 2, dz: 0, level: 0 },
      { id: 'yard_slab', dx: 0, dz: 2, level: 0 }, { id: 'yard_slab', dx: 2, dz: 2, level: 0 },
      { id: 'yard_roof_flat', dx: 0, dz: 0, level: 1 }, { id: 'yard_roof_flat', dx: 2, dz: 0, level: 1 },
      { id: 'yard_roof_flat', dx: 0, dz: 2, level: 1 }, { id: 'yard_roof_flat', dx: 2, dz: 2, level: 1 },
    ] }),
  Object.freeze({ id: 'porch', name: '台阶小前廊', difficulty: 1,
    steps: ['先摆一级台阶', '台阶后接一块楼板', '两侧加栏杆'],
    parts: [
      { id: 'yard_stairs', dx: 0, dz: 0, level: 0 },
      { id: 'yard_slab', dx: 0, dz: 3, level: 0 },
      { id: 'yard_railing', dx: 0, dz: 3, level: 0, rot: 3 },
      { id: 'yard_railing', dx: 2, dz: 3, level: 0, rot: 1 },
    ] }),
]);
export function blueprintEntries(id, origin = { x: 0, z: 0 }) {
  const blueprint = BUILD_BLUEPRINTS.find((item) => item.id === id);
  if (!blueprint) return [];
  return blueprint.parts.map((part) => ({ id: part.id, gx: origin.x + part.dx, gz: origin.z + part.dz, rot: part.rot || 0, level: part.level }));
}
export function blueprintSteps(id) {
  const blueprint = BUILD_BLUEPRINTS.find((item) => item.id === id);
  if (!blueprint) return null;
  return { ...blueprint, line: `${blueprint.name}：${blueprint.steps.join(' → ')}`, note: '示例蓝图可以整体摆上去再逐块拆掉，用来学结构而不是替玩家完成作品。' };
}

// 8) 居民使用建筑：台阶/门/房间承载活动
export function buildResidentUse(entries = []) {
  const has = (id) => entries.some((entry) => entry.id === id);
  const rooms = new Set(entries.filter((entry) => entry.id === 'yard_slab' || entry.id === 'yard_wall').map((entry) => yardCellKey(entry.gx, entry.gz, yardLevel(entry))));
  const steps = has('yard_stairs'), door = has('yard_door'), roof = entries.some((entry) => isBuildRoof(entry.id));
  const uses = [];
  if (steps) uses.push({ npc: 'nuo', name: '小桃', act: '坐在台阶上等你回来', line: '台阶够宽，我能坐在这儿等你收工吗？' });
  if (door) uses.push({ npc: 'he', name: '青禾', act: '在门口放下花束', line: '门边有阴影，放一把花正好。' });
  if (roof && rooms.size >= 9) uses.push({ npc: 'shi', name: '石头', act: '在有屋顶的屋里避雨', line: '下雨了，你这里能躲一会儿。' });
  return { uses, line: uses.length ? uses.map((use) => `${use.name}${use.act}`).join(' · ') : '还没有能让居民真的用起来的结构', note: '居民只会用完整可通行的台阶、门与房间；数据来自当前布局。' };
}

// 9) 作品包与只读预览
export const BUILD_PACK_VERSION = 1;
export function buildWorkPack(entries = [], floors = {}, meta = {}) {
  return {
    version: BUILD_PACK_VERSION, kind: 'nikki-build-work',
    title: typeof meta.title === 'string' && meta.title.trim() ? meta.title.trim().slice(0, 24) : '海风岛作品',
    at: Number.isSafeInteger(meta.at) ? meta.at : 0,
    entries: (Array.isArray(entries) ? entries : []).map((entry) => ({ id: entry.id, gx: entry.gx, gz: entry.gz, rot: entry.rot || 0, level: yardLevel(entry), ...(entry.swatch !== undefined ? { swatch: entry.swatch } : {}) })),
    floors: { ...(floors || {}) },
    counts: { entries: (entries || []).length, floors: Object.keys(floors || {}).length },
  };
}
export function buildWorkPreview(pack) {
  if (!pack || pack.version !== BUILD_PACK_VERSION || pack.kind !== 'nikki-build-work' || !Array.isArray(pack.entries)) {
    return { ok: false, line: '这不是可预览的作品包', entries: [], readOnly: true };
  }
  return {
    ok: true, readOnly: true, title: pack.title,
    entries: pack.entries.map((entry) => ({ ...entry })),
    line: `只读预览：${pack.title} · ${pack.entries.length} 件构件`,
    note: '预览不会写入你的存档；想用的话需要自己重新搭一遍。',
  };
}

// 10) 竣工目标：主题挑战 / 拍照任务 / 来客反馈，延长作品寿命
export function buildCompletionGoals(entries = []) {
  const has = (id) => entries.some((entry) => entry.id === id);
  const roofs = entries.filter((entry) => isBuildRoof(entry.id)).length;
  const walls = entries.filter((entry) => entry.id === 'yard_wall').length;
  const goals = [
    { id: 'roof', name: '封顶', ok: roofs > 0, text: '给房子盖上屋顶' },
    { id: 'door', name: '通路', ok: has('yard_door'), text: '留一扇能进出的门' },
    { id: 'steps', name: '台阶', ok: has('yard_stairs'), text: '搭一段能上下的台阶' },
    { id: 'room', name: '成屋', ok: walls >= 6 && roofs > 0, text: '四周至少六面墙 + 屋顶' },
  ];
  const done = goals.filter((goal) => goal.ok).length;
  const complete = done === goals.length;
  return {
    goals, done, complete,
    line: complete ? '竣工：这栋房子已经能住人了' : `还差 ${goals.filter((goal) => !goal.ok).map((goal) => goal.text).join('、')}`,
    theme: complete ? { id: 'settled', name: '有人住的小屋', tip: '可以邀居民来坐一坐，再拍一张竣工照' } : null,
    photoTask: complete ? '竣工照：站到门口，把整栋房子拍进画面' : '封顶后解锁竣工照',
    visitor: complete ? '来客反馈：屋顶和门都齐了，居民会主动进来躲雨' : '结构齐全后居民才会使用',
    note: '竣工目标只给方向与一句反馈，不发噗灵、不改建造价格。',
  };
}
