// 小灯与气泡独立于鱼体网格。气泡离开嘴边后停在自己的水流里，不跟着鱼转身。
import { THREE } from '../core/kit.js';

const LAMP=1, MOON=2, BUBBLE=3, STAR=4;
const slots=32;

function glimmerMaterial() {
  return new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:false,toneMapped:false,
    uniforms:{dpi:{value:1}},
    vertexShader:`
      uniform float dpi;
      attribute vec3 detail;
      varying vec2 light;
      void main() {
        light=detail.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_PointSize=max(1.3,detail.z*dpi);
      }
    `,
    fragmentShader:`
      varying vec2 light;
      void main() {
        vec2 p=gl_PointCoord*2.-1.;
        float r=length(p);
        vec3 color=light.x==1. ? vec3(1.,.62,.12) : vec3(.5,.94,1.);
        float halo=pow(max(0.,1.-r),2.6);
        float alpha=halo*.67;
        if (light.x==3.) {
          float rim=1.-smoothstep(.013,.163,abs(r-.76));
          float shine=1.-smoothstep(.01,.316,length(p+vec2(.32,.36)));
          alpha=rim*.71+shine*.99+halo*.18;
          color=vec3(.88,.98,1.);
        }
        if (light.x==4.) {
          float star=1.-smoothstep(.012,.091,min(abs(p.x),abs(p.y)));
          alpha=star*(1.-smoothstep(.03,.96,r))+halo*.74;
          color=vec3(1.,.95,.78);
        }
        gl_FragColor=vec4(color,alpha*light.y);
        #include <colorspace_fragment>
      }
    `,
  });
}

export function createAquariumGlimmers() {
  const geometry=new THREE.BufferGeometry(), material=glimmerMaterial();
  const position=new THREE.BufferAttribute(new Float32Array(slots*3),3).setUsage(THREE.DynamicDrawUsage);
  const detail=new THREE.BufferAttribute(new Float32Array(slots*3),3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position',position);geometry.setAttribute('detail',detail);
  const mesh=new THREE.Points(geometry,material);
  mesh.frustumCulled=false;mesh.renderOrder=3;mesh.name='aquarium-glimmers';
  const point=new THREE.Vector3();
  const drops=Array.from({length:20},()=>({point:new THREE.Vector3(),age:2,width:0,cycle:0}));
  const nextAt=new Map();
  let count=0,cursor=0;

  function add(p,kind,alpha,size) {
    if (count>=slots || alpha<.01) return;
    position.setXYZ(count,p.x,p.y,p.z);
    detail.setXYZ(count,kind,alpha,size);
    count++;
  }
  function lamp(model,fish) {
    const obj=model.mesh,pulse=fish.tail+fish.phase;
    if (fish.id==='lantern') {
      point.set(.608+.028*Math.sin(pulse*.67),.325,0).applyMatrix4(obj.matrixWorld);
      add(point,LAMP,.84+.13*Math.sin(pulse),fish.length*.57);
    } else if (fish.id==='moon') {
      point.set(-.979+.042*Math.cos(2*pulse-.979),.085+.025*Math.cos(pulse-.979),
        (.15+fish.effort*.123)*Math.sin(pulse-.979*2.3)).applyMatrix4(obj.matrixWorld);
      add(point,MOON,.82,fish.length*.43);
    } else if (fish.id==='gold' || fish.id==='f_snow') {
      point.set(-.167,.111,.15).applyMatrix4(obj.matrixWorld);
      add(point,STAR,.47+.44*Math.sin(pulse*.71),fish.length*.154);
    }
  }
  function exhale(model,fish,time) {
    const interval=fish.feeding ? .83 : 4.35;
    if (fish.companion || time < (nextAt.get(fish) ?? (fish.phase%2)) + interval) return;
    const bubble=drops[cursor++ % drops.length];
    nextAt.set(fish,time);
    const mouth=fish.id==='puffer'||fish.id==='f_harvest' ? .411 : .593;
    bubble.point.set(mouth,.014,0).applyMatrix4(model.mesh.matrixWorld);
    bubble.age=0; bubble.width=fish.length*(fish.feeding ? .098 : .068);
    bubble.cycle=fish.phase+time;
  }
  function update(models,actors,time,dt,dpi) {
    count=0;
    material.uniforms.dpi.value=dpi;
    for (let i=0;i<models.length;i++) {
      const model=models[i],fish=actors[i];
      model.mesh.updateMatrixWorld();
      lamp(model,fish);
      if (dt) exhale(model,fish,time);
    }
    for (const bubble of drops) {
      if (bubble.age>=1.78) continue;
      bubble.age+=dt;
      const u=bubble.age/1.78;
      bubble.point.x+=Math.cos(bubble.cycle+u*7.8)*.36*dt;
      bubble.point.y+=(.62+.44*u)*dt;
      add(bubble.point,BUBBLE,Math.min(1,(1-u)*3.8),bubble.width*(.43+u));
    }
    mesh.visible=count>0;
    geometry.setDrawRange(0,count);
    if (count) position.needsUpdate=detail.needsUpdate=true;
  }
  function reset() {
    nextAt.clear();cursor=0;mesh.visible=false;
    for (const bubble of drops) bubble.age=2;
  }
  function dispose() {
    reset(); mesh.removeFromParent(); geometry.dispose(); material.dispose();
  }
  return { mesh,update,reset,dispose };
}
