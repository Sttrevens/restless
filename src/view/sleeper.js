import * as T from 'three';
import {paintCharacter} from './character-paint.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {gunzipSync} from 'three/addons/libs/fflate.module.js';
import asset from '../assets/actors/sleeper.glb.gz?url&inline';
import hairAsset from '../assets/actors/zimo-hair.glb.gz?url&inline';
import hoodAsset from '../assets/actors/zimo-hood.glb.gz?url&inline';

function unpackGlb(url){
  const bytes=gunzipSync(Uint8Array.from(atob(url.slice(url.indexOf(',')+1)),c=>c.charCodeAt(0)));
  return new GLTFLoader().parseAsync(bytes.buffer,'');
}
function mount(bone){
  bone.updateWorldMatrix(true,false);
  const g=new T.Group();
  g.quaternion.copy(bone.getWorldQuaternion(new T.Quaternion())).invert();
  bone.add(g);
  return g;
}

function eyelids(root){
  let eyes;root.traverse(o=>{if(o.isMesh&&o.material.name==='Eyes')eyes=o;});
  const box=eyes.geometry.boundingBox,mid=box.getCenter(new T.Vector3());
  const radius=(box.max.y-box.min.y)/2,eyeX=box.max.x-radius;
  root.traverse(mesh=>{
    if(!mesh.isMesh||!['Skin','Eyes','Eyelashes'].includes(mesh.material.name))return;
    const g=mesh.geometry,attr=g.attributes.position,delta=new Float32Array(attr.count*3);
    for(let i=0;i<attr.count;i++){
      const x=attr.getX(i),y=attr.getY(i),z=attr.getZ(i),dx=Math.abs(Math.abs(x)-eyeX)/radius,dy=(y-mid.y)/radius;
      if(mesh.material.name==='Eyes'){
        delta[3*i+1]=-(dy+.22)*radius*.97;delta[3*i+2]=-.006;
      }else{
        if(z<mid.z||dx>1.34||Math.abs(dy)>1.22)continue;
        const falloff=1-T.MathUtils.smoothstep(Math.abs(dy),.45,1.22);
        const weight=(1-T.MathUtils.smoothstep(dx,.82,1.34))*falloff;
        delta[3*i+1]=-(dy+.22)*radius*weight;
        delta[3*i+2]=.0028*weight;
      }
    }
    g.morphTargetsRelative=true;g.morphAttributes.position=[new T.Float32BufferAttribute(delta,3)];mesh.updateMorphTargets();
  });
}
export async function loadSleeper(){
  const [gltf,hairGltf,hoodGltf]=await Promise.all([unpackGlb(asset),unpackGlb(hairAsset),unpackGlb(hoodAsset)]);
  const root=gltf.scene;
  root.updateMatrixWorld(true);
  root.traverse(o=>{if(o.isMesh&&o.material?.name==='Hair')o.visible=false;});
  const head=root.getObjectByName('Head');
  const spine2=root.getObjectByName('Spine2');
  for(const [bone,part] of [[head,hairGltf.scene],[spine2,hoodGltf.scene]]){
    if(!bone)continue;
    part.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;}});
    mount(bone).add(part);
  }
  paintCharacter(root);
  eyelids(root);
  return root;
}
