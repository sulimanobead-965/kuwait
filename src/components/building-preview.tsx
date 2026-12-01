import { useEffect, useState } from "react";
import * as THREE from "three";
import { buildingModel } from "@/game/three/models";
import type { Kind } from "@/game/catalog";
const cache = new Map<Kind,string>();
let renderer: THREE.WebGLRenderer | undefined;
function preview(kind: Kind) {
  const hit=cache.get(kind); if(hit) return hit;
  renderer ??= new THREE.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  renderer.setSize(240,180,false);
  renderer.setClearColor(0x000000,0);
  const scene=new THREE.Scene();
  const group=new THREE.Group();
  const model=buildingModel(kind,1,0);
  const materials: THREE.Material[]=[];
  for(const key of ["opaque","metal","glass","windows"] as const){
    const mat=new THREE.MeshStandardMaterial({vertexColors:!!model[key].getAttribute("color"),roughness:key==="glass"?0.22:0.65,metalness:key==="metal"?0.5:0.05});
    materials.push(mat);group.add(new THREE.Mesh(model[key],mat));
  }
  scene.add(group,new THREE.HemisphereLight(0xffffff,0x927653,2));
  const light=new THREE.DirectionalLight(0xffefd5,3);light.position.set(4,7,5);scene.add(light);
  const bounds=new THREE.Box3().setFromObject(group);
  const center=bounds.getCenter(new THREE.Vector3());
  const size=bounds.getSize(new THREE.Vector3()).length()*0.6 || 1;
  const camera=new THREE.OrthographicCamera(-size*4/3,size*4/3,size,-size,0.01,size*20);
  camera.position.copy(center).add(new THREE.Vector3(3,2.4,4).normalize().multiplyScalar(size*4));camera.lookAt(center);
  try {renderer.render(scene,camera);const url=renderer.domElement.toDataURL("image/png");cache.set(kind,url);return url;}
  finally {materials.forEach(m=>m.dispose());}
}
export function BuildingPreview({kind,className}:{kind:Kind;className:string}){
  const [url,setUrl]=useState<string>();
  useEffect(()=>{try{setUrl(preview(kind));}catch{setUrl(undefined);}},[kind]);
  return url?<img src={url} alt="" className={className}/>:<span className={className} aria-hidden="true">🏙️</span>;
}
