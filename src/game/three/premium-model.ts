import * as THREE from "three";
import data from "./premium-data.json";
const assets = data as Record<string,{p:number[];c:number[];i:number[]}>;
export function premiumModel(kind:string,level:number,detail:number){
 if(detail>2 && !['kuwait','liberation','mosque','palace','hamra','opera','stadium'].includes(kind))return undefined;
 const key=level>=4?({apartments:"residentialTower",shop:"commercialTower",tower:"skyscraper"} as Record<string,string>)[kind]??kind:kind;
 const a=assets[key];if(!a)return undefined;
 const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(a.p,3));
 const c=a.c.map(v=>v<=0.04045?v/12.92:Math.pow((v+0.055)/1.055,2.4));
 g.setAttribute("color",new THREE.Float32BufferAttribute(c,3));g.setAttribute("uv",new THREE.Float32BufferAttribute(new Float32Array(a.p.length/3*2),2));g.setIndex(a.i);g.computeVertexNormals();g.computeBoundingSphere();
 const empty=()=>{const e=new THREE.BufferGeometry();e.setAttribute('position',new THREE.Float32BufferAttribute([],3));e.setAttribute('normal',new THREE.Float32BufferAttribute([],3));e.setAttribute('color',new THREE.Float32BufferAttribute([],3));e.setAttribute('uv',new THREE.Float32BufferAttribute([],2));return e;};
 return {opaque:g,metal:empty(),glass:empty(),windows:empty()};
}
