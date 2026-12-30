// 将192格布料映射到已有模型的UV，不添加服装/家具模型，不缓存跨角色材质。
import { THREE } from '../core/kit.js';
import { PALETTE } from '../shared/dye.js';
const fabricStates=new WeakMap();

export function applyFabric(root, thumb, accept) {
  const value=typeof thumb==='string'&&/^[0-8]{192}$/.test(thumb)?thumb:'';
  const previous=fabricStates.get(root);
  if(previous?.value===value)return;
  if(previous) {
    for(const [mesh,base,material]of previous.materials){mesh.material=base;material.dispose();}
    previous.texture?.dispose();
  }
  fabricStates.set(root,{value,materials:[],texture:null});
  if(!value)return;
  const pixels=new Uint8Array(16*12*4);
  for(let i=0;i<192;i++) {
    const hex=(PALETTE[Number(value[i])]||'#fdf7ef').slice(1);
    const n=parseInt(hex,16);pixels[i*4]=n>>16;pixels[i*4+1]=(n>>8)&255;pixels[i*4+2]=n&255;pixels[i*4+3]=255;
  }
  const texture=new THREE.DataTexture(pixels,16,12,THREE.RGBAFormat);
  texture.colorSpace=THREE.SRGBColorSpace;texture.magFilter=THREE.NearestFilter;texture.minFilter=THREE.NearestFilter;
  texture.flipY=true;texture.needsUpdate=true;
  const materials=[];
  root.traverse(mesh=>{
    if(!mesh.isMesh||!mesh.geometry?.getAttribute('uv')||Array.isArray(mesh.material)||!accept(mesh))return;
    const base=mesh.material,material=base.clone();material.map=texture;material.color.set('#ffffff');material.needsUpdate=true;
    mesh.material=material;materials.push([mesh,base,material]);
  });
  if(!materials.length){texture.dispose();return;}
  fabricStates.set(root,{value,texture,materials});
}

export function applyDecorFabric(root, entry) {
  const selected=entry.fabric||root.userData.fabricDefault;
  const printed=typeof selected==='string'&&/^[0-8]{192}$/.test(selected);
  applyFabric(root,printed?selected:'',mesh=>mesh.name==='dye-textile-surface'||mesh.name==='frame-sky');
  root.traverse(node=>{
    if(node.name==='dye-textile-surface')node.visible=printed;
    if(node.name==='frame-hill'||node.name==='frame-sun'||node.name==='dye-textile-detail')node.visible=!printed;
  });
  return printed;
}
