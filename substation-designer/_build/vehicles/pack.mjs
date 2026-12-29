// A finished vehicle as small integers, meshopt-compressed: node pack.mjs in.glb out.glb
import {NodeIO,PropertyType} from '@gltf-transform/core';import {ALL_EXTENSIONS,EXTMeshoptCompression} from '@gltf-transform/extensions';import {dedup,weld,quantize,reorder} from '@gltf-transform/functions';import {MeshoptEncoder} from 'meshoptimizer';import fs from 'fs';
const [,,i,o]=process.argv;await MeshoptEncoder.ready;const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder});const d=await io.read(i);
for(const n of d.getRoot().listNodes())if(/^(steer|spin)/.test(n.getName())&&n.getMesh()){n.addChild(d.createNode('').setMesh(n.getMesh()));n.setMesh(null)}
await d.transform(dedup({propertyTypes:[PropertyType.ACCESSOR,PropertyType.MESH]}),weld(),reorder({encoder:MeshoptEncoder,target:'size'}),quantize({quantizePosition:14,quantizeNormal:12,quantizeTexcoord:14}));
d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.QUANTIZE});
await io.write(o,d);console.log(o.split('/').pop(),fs.statSync(o).size,'B',d.getRoot().listMeshes().map(m=>m.getName()+':'+m.listPrimitives().map(p=>p.getIndices().getCount()/3+'t/'+p.getAttribute('POSITION').getCount()+'v')).join(' '));
