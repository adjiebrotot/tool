// Fewer triangles for vg.py's simplify(): its points and faces in, the faces kept out
import fs from 'fs';import {MeshoptSimplifier as M} from 'meshoptimizer';
const [,,n,err,ratio,nw]=process.argv;await M.ready;const b=fs.readFileSync(n+'.v'),v=new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length)),c=fs.readFileSync(n+'.i'),i=new Uint32Array(c.buffer.slice(c.byteOffset,c.byteOffset+c.length)),k=v.length/6,P=new Float32Array(k*3),N=new Float32Array(k*3);
for(let j=0;j<k;j++)for(let q=0;q<3;q++){P[j*3+q]=v[j*6+q];N[j*3+q]=v[j*6+3+q]}
const T=Math.max(3,Math.floor(i.length*ratio/3)*3),w=+nw;const [o,e]=M.simplifyWithAttributes(i,P,3,N,3,[w,w,w].map(x=>x*.01),null,T,+err,['ErrorAbsolute']);
console.log('simplify',i.length/3,'->',o.length/3,e.toFixed(5));fs.writeFileSync(n+'.o',Buffer.from(o.buffer,o.byteOffset,o.byteLength));
