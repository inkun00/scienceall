// Build from NASA SVS 4720 LOLA gridded elevations, uncompressed uint16 TIFFs.
// Input directory must contain nasa-4.tif (ldem_4_uint.tif) and either the
// 64 px/deg TIFF or its inclusive byte range 381081608–404582407 in nasa-tycho.bin.
// Extracted grids store signed half-metres relative to 1737.4 km, little endian.
// https://svs.gsfc.nasa.gov/4720/ (NASA/GSFC, LOLA Science Team, E. Wright)
import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import path from 'node:path';
import {lunarSites,lunarPoint} from '../app/physics/lunarTerrain.js';

const source=process.argv[2]??'.',out=process.argv[3]??'public/art/solar';
mkdirSync(out,{recursive:true});
for(const [id,site] of Object.entries(lunarSites)){
  const high=id==='Crater',ppd=high?64:4,width=ppd*360;
  const cropped=high&&existsSync(path.join(source,'nasa-tycho.bin'));
  const input=readFileSync(path.join(source,cropped?'nasa-tycho.bin':high?'ldem_64_uint.tif':'nasa-4.tif'));
  if(cropped&&input.length!==23500800)throw Error('Incomplete Tycho range');
  if(!cropped&&(input.readUInt32LE(0)!==0x002a4949||input.readUInt32LE(4)!==8+width**2))throw Error('Unexpected TIFF layout');
  const grid=Buffer.alloc(2*site.n*site.n);
  const point=(x,y)=>{
    const offset=(cropped?0:8)+2*((y-(cropped?8270:0))*width+x);
    return input.readUInt16LE(offset)-20000;
  };
  let min=Infinity,max=-Infinity;
  for(let j=0;j<site.n;j++)for(let i=0;i<site.n;i++){
    const {lat,lon}=lunarPoint(site,i/(site.n-1),j/(site.n-1));
    const a=(lon+180)*ppd-.5,b=(90-lat)*ppd-.5;
    const x=Math.floor(a),y=Math.floor(b);
    const sample=row=>point(x,row)*(1-a+x)+point(x+1,row)*(a-x);
    const h=Math.round(sample(y)*(1-b+y)+sample(y+1)*(b-y));
    min=Math.min(h,min);max=Math.max(h,max);
    grid.writeInt16LE(h,2*(j*site.n+i));
  }
  writeFileSync(path.join(out,id+'.i16'),grid);
  console.log(id,site.n,min/2000,max/2000);
}
