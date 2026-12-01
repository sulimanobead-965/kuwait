import fs from 'node:fs';
import assert from 'node:assert/strict';
const assets=JSON.parse(fs.readFileSync(new URL('../src/game/three/premium-data.json',import.meta.url),'utf8'));
assert.equal(Object.keys(assets).length,38);
for(const [name,{p,c,i}] of Object.entries(assets)){
 assert.ok(p.length>0 && p.length%3===0,name+' positions');
 assert.equal(c.length,p.length,name+' colors');
 assert.ok(p.every(Number.isFinite),name+' finite positions');
 assert.ok(c.every(x=>Number.isFinite(x)&&x>=0&&x<=1),name+' color range');
 assert.ok(i.length>0&&i.length%3===0&&i.every(x=>Number.isInteger(x)&&x>=0&&x<p.length/3),name+' indices');
}
console.log('Validated 38 premium assets');
