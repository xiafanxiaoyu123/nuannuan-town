// 单层水色折射与三维浮游物。远景轮廓仅作水体层次，不混入观察鱼种。
import { THREE, mergeGeometries } from '../core/kit.js';

const COLORS = {
  sunlit: ['#fff3ba','#64dfd5','#1989ad','#106e92'],
  reef: ['#b1fff2','#42d6e1','#1373ad','#204690'],
  moon: ['#b8d4ff','#364ca9','#182868','#161746'],
};
const TAU = Math.PI*2;

function waterMaterial(habitat, pane = false) {
  const tones = COLORS[habitat].map(color=>new THREE.Color(color));
  return new THREE.ShaderMaterial({
    depthTest:pane,depthWrite:pane,toneMapped:false,
    uniforms:{ upper:{value:tones[0]},mid:{value:tones[1]},lower:{value:tones[2]},deep:{value:tones[3]},time:{value:0},moon:{value:habitat==='moon'?1:0} },
    vertexShader:pane ? `
      varying vec2 v;
      void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    ` : `
      varying vec2 v;
      void main(){v=uv;gl_Position=vec4(position.xy,.999,1.);}
    `,
    fragmentShader:`
      uniform vec3 upper,mid,lower,deep;
      uniform float time,moon; varying vec2 v;
      float ridge(float x){return .204+.063*sin(x*5.87)+.052*cos(x*13.1)+.039*sin(x*24.7)+.015*sin(x*62.);}
      void main(){
        float x=v.x,y=v.y,t=time*.46;
        vec3 sea=mix(lower,mid,smoothstep(.11,.953,y));
        vec2 source=vec2(.29+.23*moon,1.143);
        float distance=length((v-source)*vec2(1.34,1.));
        float f=(x-source.x)/max(.16,1.37-y);
        float a=sin(20.*f+.66*sin(t+4.*f))*.48+.52;
        float b=sin(47.*f+.91*sin(t*.77-6.*f))*.48+.52;
        float c=sin(95.*f+.96*cos(7.*f+t))*.48+.52;
        float beam=(.23*pow(a,2.)+.072*b+.027*c)*smoothstep(.02,.95,y);
        float glint=clamp(1.-distance*1.01,0.,1.);
        sea=mix(sea,upper,clamp(beam*(.29+glint)+glint*glint*.63,.0,1.));
        float surf=sin(x*54.+1.59*cos(y*121.+t+x*17.))+sin(x*21.+y*53.-t);
        float crest=smoothstep(.79,1.,y);
        sea+=upper*crest*(.052+.12*pow(1.-smoothstep(.0,.61,abs(surf)),2.));
        float farBank=1.-smoothstep(.0,.02,y-.16-ridge(x));
        float closeBank=1.-smoothstep(.0,.02,y-.03-ridge(x+.86));
        sea=mix(sea,deep,farBank*.23+closeBank*.27);
        sea*=1.-.48*pow(abs(x-.5)*2.,2.);
        sea+=.12*upper*pow(b,3.)*glint*smoothstep(.11,.85,y);
        sea=mix(sea,deep,.52*moon*(1.-smoothstep(.06,.88,y)));
        gl_FragColor=vec4(sea,1.);
        #include <colorspace_fragment>
      }
    `,
  });
}

function water(habitat) {
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(2,2),waterMaterial(habitat));
  screen.renderOrder=-100; screen.frustumCulled=false;
  return screen;
}

// 四块朝向缸内的单面水色。绕到背后时仍能透过最近的玻璃看鱼，不封住视线。
export function createTankWater(habitat) {
  const panes=[];
  for (const side of [-1,1]) {
    panes.push(new THREE.PlaneGeometry(1.63,.665).rotateY(side>0 ? Math.PI : 0).translate(0,.794,side*.293));
    panes.push(new THREE.PlaneGeometry(.586,.665).rotateY(-side*Math.PI*.5).translate(side*.815,.794,0));
  }
  const geometry=mergeGeometries(panes);
  for (const pane of panes) pane.dispose();
  const material=waterMaterial(COLORS[habitat] ? habitat : 'sunlit',true);
  geometry.userData.shared=material.userData.shared=true;
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name='aquarium-personal-water';mesh.userData.noMerge=true;
  return {
    mesh,update(time){material.uniforms.time.value=time;},
    dispose(){geometry.dispose();material.dispose();},
  };
}

function motes(low,moon) {
  const points=[],tint=[];
  for (let i=0;i<(low?116:201);i++) {
    points.push(Math.sin(i*4.15)*8.3,(i*.572)%11-5.5,Math.cos(i*4.71)*3.1-1.51);
    tint.push(i*.633, i%7===0 ? 1 : 0, i%5===0 ? .91 : .49);
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(points,3));
  geom.setAttribute('mote',new THREE.Float32BufferAttribute(tint,3));
  const mat = new THREE.ShaderMaterial({
    toneMapped:false,transparent:true,depthWrite:false,
    uniforms:{time:{value:0},height:{value:412},moon:{value:moon?1:0}},
    vertexShader:`
      uniform float time,height,moon; attribute vec3 mote; varying vec3 dust;
      void main(){
        vec3 p=position;
        p.y=mod(position.y+5.5+time*(.154+.116*mote.z+.238*mote.y),11.)-5.5;
        p.x+=.242*sin(mote.x+p.y*.96+time*.46);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=max(1.88,height*(.009+.031*mote.y)*mote.z);
        dust=vec3(.46+.27*cos(time*1.9+mote.x),mote.y,mote.z);
      }`,
    fragmentShader:`
      varying vec3 dust; uniform float moon;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;float r=length(p);
        float dotA=1.-smoothstep(.08,.98,r);
        float rim=1.-smoothstep(.028,.155,abs(r-.79));
        float spark=1.-smoothstep(.02,.35,length(p+vec2(.32,.37)));
        float a=mix(dotA*dust.x,rim*.48+spark*.92,dust.y);
        gl_FragColor=vec4(mix(vec3(.88,.98,1.),vec3(.42,.91,1.),moon),a);
        #include <colorspace_fragment>
      }`,
  });
  const obj=new THREE.Points(geom,mat); obj.frustumCulled=false;
  return obj;
}

function ripple() {
  const mat = new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:false,toneMapped:false,
    uniforms:{age:{value:0},feeding:{value:0}},
    vertexShader:`
      varying vec2 coord;
      void main(){coord=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      uniform float age,feeding; varying vec2 coord;
      void main(){
        float r=length(coord);
        float t=clamp(age*.77,0.,1.);
        float wave=1.-smoothstep(.001,.031,abs(r-(.11+.82*sqrt(t))));
        float inner=1.-smoothstep(.001,.025,abs(r-(.057+.55*sqrt(t))));
        float rim=(wave+.61*inner)*pow(1.-t,1.42);
        float signal=.25*(1.-smoothstep(.006,.028,abs(r-.087-.026*sin(5.*age))))*(1.-smoothstep(1.35,2.31,age));
        gl_FragColor=vec4(mix(vec3(.77,1.,1.),vec3(1.,.71,.22),feeding),rim+signal);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2,2),mat);
  mesh.renderOrder=4;
  return mesh;
}

export function createAquariumWater(habitat,low) {
  const group = new THREE.Group(), screen = water(habitat);
  const mist = motes(low,habitat==='moon'), rings = ripple();
  const crumbs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),new THREE.MeshBasicMaterial({toneMapped:false}),16);
  const tint = [new THREE.Color('#ffb447'),new THREE.Color('#ffe289'),new THREE.Color('#f88d52')];
  for (let i=0;i<crumbs.count;i++) crumbs.setColorAt(i,tint[i%3]);
  crumbs.frustumCulled=false;
  group.name='aquarium-current'; group.add(screen,mist,rings,crumbs);
  const matrix = new THREE.Matrix4();
  function current(time,height) {
    screen.material.uniforms.time.value=time;
    mist.material.uniforms.time.value=time;
    mist.material.uniforms.height.value=height;
  }
  function signal(s,x,y,r) {
    rings.visible=!!s && s.age<2.31; crumbs.visible=!!s?.feeding;
    if (!s) return;
    const uniforms=rings.material.uniforms;
    uniforms.age.value=s.age; uniforms.feeding.value=s.feeding?1:0;
    rings.position.set(x,y,0); rings.scale.setScalar(r*1.22);
    if (!s.feeding) return;
    const fade=Math.min(1,(s.duration-s.age)*1.3), entry=Math.max(0,1-s.age*.89);
    for (let i=0;i<crumbs.count;i++) {
      const a=i*TAU/6.63+s.age*.47, spread=r*(.13+.066*(i%5));
      const t=(s.age*.42+.131*i)%1;
      const size=r*(.028+.006*(i%3))*fade*(.19+.81*Math.sin(t*Math.PI));
      matrix.makeScale(size,size*.9,size);
      matrix.setPosition(x+Math.sin(a)*spread,y+entry*entry*5.1+r*(.36-.61*t)+Math.cos(a)*.21*spread,.21+.065*Math.cos(a));
      crumbs.setMatrixAt(i,matrix);
    }
    crumbs.instanceMatrix.needsUpdate=true;
  }
  function dispose() {
    group.removeFromParent(); crumbs.dispose();
    for (const obj of group.children) {obj.geometry.dispose();obj.material.dispose();}
    group.clear();
  }
  return {group,current,signal,dispose};
}
