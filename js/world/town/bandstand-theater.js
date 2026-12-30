// 舞台原件常驻街角，开演时镜头只看这一层。天幕、侧灯和纸花在第一次开演时才装配。
import { THREE, cyl, group } from '../../core/kit.js';
import { PAINT as P, bead, curve, fuse, rod, star } from '../../models/bandstand-kit.js';
import { BANDSTAND } from '../../shared/bandstand-site.js';

export const SHOW_LAYER = 28;

const MOODS = {
  peach: ['#b95771','#ffe4ad','#b84e66','#ffb98f','#fff1ca','#ffc3c4'],
  sea: ['#245882','#c7fff0','#166d80','#72d6c8','#d4fffc','#89dff8'],
  night: ['#221845','#7b72ba','#282454','#695ca1','#ffe4b0','#d5a0ff'],
};

export function makeTheater() {
  const root = group(BANDSTAND.x, 0, BANDSTAND.z);
  root.name = 'bandstand-theater';
  root.userData.noMerge = true;
  const colors = MOODS.peach.map(c => ({ value: new THREE.Color(c) }));
  const time = { value: 0 }, pulse = { value: 0 };
  const hemi = new THREE.HemisphereLight(0xfff7ee, 0xffb697, 1.95);
  const key = new THREE.DirectionalLight(0xfff1cc, 2.11);
  key.position.set(-3, 6, 5);
  const rim = new THREE.DirectionalLight(0xffdbfa, 2.04);
  rim.position.set(2, 4, -4);
  for (const light of [key, rim]) {
    light.target.position.y = 1.2;
    root.add(light.target, light);
  }
  const sparkle = confetti(), notes = singingNotes();
  root.add(hemi, sky(colors, time, pulse), stageFloor(colors, time), wings(), curtains(colors), notes.mesh, sparkle.mesh);
  root.traverse(node => node.layers.set(SHOW_LAYER));
  let theme;
  function animate(score, progress, reduced) {
    const next = Object.hasOwn(MOODS, score.theme) ? score.theme : 'peach';
    if (theme !== next) {
      theme = next;
      colors.forEach((c, i) => c.value.set(MOODS[next][i]));
      hemi.color.copy(colors[4].value).lerp(WHITE, .47);
      hemi.groundColor.copy(colors[3].value).lerp(WHITE, .41);
      rim.color.copy(colors[5].value);
    }
    time.value = reduced ? 0 : score.time;
    pulse.value = reduced ? 0 : score.power;
    rim.intensity = 1.9 + .61 * pulse.value;
    key.intensity = 2.01 + .18 * pulse.value;
    notes.update(score, reduced);
    sparkle.update(time.value, score, !reduced && progress.count >= 15);
  }
  return { root, animate };
}

const WHITE = new THREE.Color('#ffffff');

function sky(colors, time, pulse) {
  const material = new THREE.ShaderMaterial({
    uniforms: { topColor: colors[0], horizon: colors[1], time, pulse },
    depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 v;
      void main() { v = uv; gl_Position = vec4(position.xy, .999, 1.); }`,
    fragmentShader: `uniform vec3 topColor, horizon;
      uniform float time, pulse;
      varying vec2 v;
      float seed(vec2 p) { return fract(sin(dot(p, vec2(41.63,103.37))) * 14537.34); }
      void main() {
        float dx = abs(v.x - .5);
        float fall = smoothstep(.075, 1.1, v.y + .42 * dx);
        vec3 c = mix(horizon, topColor, fall);
        float wave = .38 + .07 * cos(v.x * 15. + time * .13) + .1 * dx;
        c = mix(c, topColor, .15 * (1. - smoothstep(wave, wave + .01, v.y)));
        float rays = .5 + .5 * cos(atan(v.x-.5, max(.01,v.y-.22)) * 31. + .28 * sin(time * .45));
        c += horizon * (.026 + pulse * .021) * rays * (.3 + v.y);
        vec2 grid = v * vec2(21.,12.) + vec2(.15 * sin(time*.43), -.32*time);
        vec2 cell = floor(grid);
        float k = seed(cell);
        vec2 p = fract(grid) - vec2(.16 + k*.68, .24 + seed(cell+7.)*.51);
        float dust = 1.-smoothstep(.015, .035 + k*.135, length(p));
        c += vec3(1., .81, .55) * dust * pow(k, 4.) * (.13 + .11 * sin(time * 1.3 + k * 40.));
        gl_FragColor = vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  plane.frustumCulled = false;
  plane.renderOrder = -1000;
  return plane;
}

function stageFloor(colors, time) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { edge: colors[2], center: colors[3], time },
    transparent: true, depthWrite: false,
    vertexShader: `varying vec2 p;
      void main(){ p=position.xy; gl_Position=projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `uniform vec3 edge, center; uniform float time; varying vec2 p;
      void main(){
        float r = length(p*vec2(.68,1.));
        float shadow = smoothstep(1.51,2.34,r);
        vec3 c = mix(center, edge, smoothstep(0.,7.6,r));
        c *= .32 + .68 * shadow;
        float line = .5 + .5 * cos(r * 17. - time*.58);
        float rim = smoothstep(2.3,3.8,r) * (1.-smoothstep(4.,6.,r));
        c += pow(line,8.) * rim * center * .138;
        gl_FragColor = vec4(c,1.-smoothstep(3.,8.4,p.y));
        #include <colorspace_fragment>
      }`,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(31, 19), mat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -.01;
  return floor;
}

// 两侧的波浪绒幕使用弧形裁边，褶皱深度写入几何体，随演奏镜头产生视差。
function curtains(colors) {
  const coords = [], shades = [], indices = [];
  const cols = 48;
  for (const side of [-1,1]) {
    const start = coords.length / 3;
    for (let j = 0; j <= 18; j++) {
      const y = j * .385 - .12;
      const edge = 4.84 + 1.32 * Math.cos((y - 1.059) * .641);
      for (let i = 0; i <= cols; i++) {
        const a = i * Math.PI / 4, wave = Math.cos(a);
        coords.push(side * (edge + i * .115), y, 1.01 + .187 * wave);
        shades.push(i < 2 ? -1 : .34 + .162 * wave + .165 * Math.sin(a) + .07 * y);
        if (!j || !i) continue;
        const k = start + j * (cols+1) + i;
        indices.push(k-cols-2,k-cols-1,k, k-cols-2,k,k-1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(coords,3));
  geo.setAttribute('shade', new THREE.Float32BufferAttribute(shades,1));
  geo.setIndex(indices);
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { cloth: colors[2], hem: colors[4] },
    vertexShader: `attribute float shade; varying float v;
      void main(){ v=shade; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform vec3 cloth, hem; varying float v;
      void main(){
        vec3 c = v < -.55 ? hem * .72 : cloth * max(.07,v);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  });
  return new THREE.Mesh(geo, material);
}

function wings() {
  const g = group();
  for (const side of [-1,1]) {
    const line = [[1.501,3.337,-1.199],[3.12,2.98,-2.32],[4.46,2.82,-2.016],[6.613,3.486,.979]];
    const cord = new THREE.CatmullRomCurve3(line.map(([x,y,z]) => new THREE.Vector3(side*x,y,z)));
    g.add(curve(P.cocoa,.028,line.map(([x,y,z]) => [side*x,y,z])));
    for (let j = 0; j < 5; j++) {
      const tip = cord.getPoint(.27 + j * .133);
      const x = tip.x, y = tip.y - (j % 2 ? .279 : .592), z = tip.z;
      g.add(rod(P.gold, .012, [x,y,z], tip.toArray()));
      if (j % 2) {
        g.add(star(P.lemon,x,y-.13,z,.22), bead(P.cream,x,y-.13,z+.04,.067));
      } else {
        g.add(cyl(.11,.13,.07,P.gold,x,y-.036,z),
          bead(P.cream,x,y-.197,z,.163,.217,.151),
          bead(P.gold,x,y-.43,z,.046,.067,.046));
      }
    }
    for (let j = 0; j < 3; j++) {
      const x = side * (3.03 + j * .625), z = -.527 - .375 * j, y = .665 + (j === 1 ? .615 : 0);
      g.add(curve(P.sea,.036,[[x+side*.241,0,z],[x+side*.11,.296,z],[x,y,z]]),
        bead(P.sea,x+side*.1,.026,z,.51,.057,.221));
      for (let k = 0; k < 5; k++) {
        const a = k * Math.PI * .4;
        g.add(bead([P.pink,P.lemon,P.cream][j],x + .194 * Math.sin(a), y + .194 * Math.cos(a),z,
          .156,.226,.059,-a));
      }
      g.add(bead(P.gold,x,y,z+.07,.16,.156,.071));
      for (const v of [-1,1]) g.add(bead(P.mint,x+v*.215+side*.07,.246,z,.15,.337,.069,-v*.897));
    }
  }
  return fuse(g, 'bandstand-wings');
}

function singingNotes() {
  const shape = new THREE.Shape();
  shape.moveTo(.019,.022);
  shape.bezierCurveTo(-.134,.062,-.156,-.121,-.02,-.061);
  shape.quadraticCurveTo(.062,-.034,.054,.035);
  shape.lineTo(.054,.163);
  shape.quadraticCurveTo(.094,.138,.104,.1);
  shape.quadraticCurveTo(.163,.189,.019,.253);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape,{ depth:.024, bevelEnabled:false,curveSegments:7 });
  const mesh = new THREE.InstancedMesh(geo,new THREE.MeshBasicMaterial(),4);
  mesh.name = 'bandstand-notes';
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const colors = ['#fff190','#88f3dc','#ffb2cd','#ffde72'];
  const start = [[-.867,1.411,.795],[-1.026,2.054,-.03],[1.046,2.074,.063],[.884,1.416,.827]];
  const note = new THREE.Object3D(), ink = new THREE.Color();
  colors.forEach((color,i) => mesh.setColorAt(i,ink.set(color)));
  function update(score, reduced) {
    let n = 0;
    for (let i = 0; !reduced && i < 4; i++) {
      const power = score.hits[i];
      if (power < .08) continue;
      const [x,y,z] = start[i], side = Math.sign(x);
      note.position.set(x - side * .127 * score.phase, y + .373 * score.phase, z);
      note.rotation.z = -side * .241 + .16 * Math.sin(score.phase * 5.71);
      note.scale.setScalar(.283 + .79 * power);
      note.updateMatrix();
      mesh.setMatrixAt(n,note.matrix);
      mesh.setColorAt(n++,ink.set(colors[i]));
    }
    mesh.count = n;
    if (!n) return;
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
  }
  return { mesh, update };
}

function confetti() {
  const n = 38, paint = [P.lemon, P.pink, P.pale, P.gold, P.cream];
  const mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial(), n);
  mesh.name = 'bandstand-confetti';
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < n; i++) mesh.setColorAt(i, new THREE.Color(paint[i % paint.length]));
  function update(time, score, active) {
    mesh.visible = active;
    if (!active) return;
    for (let i = 0; i < n; i++) {
      const s = ((score.beat + score.phase) * .5 + (i % 4) * .25) % 1;
      const side = i % 2 ? 1 : -1;
      const arc = 4 * s * (1-s), r = .041 * Math.sqrt(arc);
      dummy.position.set(side * (2.13 + s * (.862 + i % 9 * .28)), .9 + arc * (1.55 + i % 5 * .356) - .76 * s,
        -.365 + Math.sin(i * 1.641) * .9 + s * .537);
      dummy.rotation.set(i + time * 2.114, time + i, s * 10.23);
      dummy.scale.set(r,.023 + r * 1.36,r * .744);
      dummy.updateMatrix();
      mesh.setMatrixAt(i,dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  return { mesh, update };
}
