import * as T from 'three';

// Shade the characters as painted shapes. The face and finger joints share the
// skin palette, while the outlines of brows, hair and clothing retain their UVs.
export function paintCharacter(scene){
  let eyes;scene.traverse(o=>{if(o.isMesh&&o.material.name==='Eyes')eyes=o;});
  const bounds=eyes.geometry.boundingBox,mid=bounds.getCenter(new T.Vector3());
  const radius=(bounds.max.y-bounds.min.y)*.5;
  const eyeFrame=new T.Vector4(bounds.max.x-radius,mid.y,mid.z,radius);
  const painted=new Map();
  scene.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const old=mesh.material;
    if(painted.has(old)){mesh.material=painted.get(old);return;}
    const m=old.clone(),kind=m.name;
    const skin=kind==='Skin',eye=kind==='Eyes',hair=kind==='Hair'||kind==='ZimoHair';
    const hood=kind==='ZimoHood',shirt=kind==='Uniform shirt',pants=kind==='Trousers';
    const ink=kind==='Eyebrows'||kind==='Eyelashes';
    m.roughness=1;m.metalness=0;m.normalMap=null;
    if(eye||shirt||pants||hood||hair)m.map=null;
    if(skin||eye||shirt||pants||hood||hair)m.color.set(0xffffff);
    m.onBeforeCompile=shader=>{
      shader.uniforms.eyeFrame={value:eyeFrame};
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 paperRest;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\npaperRest=position;');
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
        varying vec3 paperRest;
        uniform vec4 eyeFrame;
        float dab(vec2 p,vec2 centre,vec2 size){vec2 d=(p-centre)/size;return exp(-1.8*dot(d,d));}
        float weave(vec3 p,float freq){return sin(p.x*freq+p.z*freq*.7)*cos(p.y*freq*1.15-p.x*freq*.4);}`);
      let pigment='';
      if(skin)pigment=`
        vec2 face=vec2((abs(paperRest.x)-eyeFrame.x)/eyeFrame.w,(paperRest.y-eyeFrame.y)/eyeFrame.w);
        float front=smoothstep(eyeFrame.z-.010,eyeFrame.z+.008,paperRest.z);
        vec3 textureTone=texture2D(map,vMapUv,1.5).rgb;
        vec3 peach=mix(vec3(.81,.475,.335),textureTone,.38);
        float browY=.72+.15*(1.-face.x*face.x)-.065*face.x;
        float brow=(1.-smoothstep(.08,.20,abs(face.y-browY)))*(1.-smoothstep(.68,1.26,abs(face.x)));
        peach=mix(peach,vec3(.115,.065,.055),brow*front*.75);
        float blush=dab(face,vec2(.62,-1.26),vec2(1.2,.77))*front;
        peach=mix(peach,vec3(.80,.322,.263),blush*.74);
        float lips=dab(vec2(paperRest.x/eyeFrame.w,face.y),vec2(0.,-3.24),vec2(1.37,.39))*front;
        peach=mix(peach,vec3(.51,.215,.191),lips*.91);
        float bridge=dab(vec2(paperRest.x/eyeFrame.w,face.y),vec2(0.,-.94),vec2(.52,1.1))*front;
        diffuseColor.rgb=peach+vec3(.078,.044,.025)*bridge;
      `;
      else if(eye)pigment=`
        vec2 iris=vec2((abs(paperRest.x)-eyeFrame.x)/eyeFrame.w,(paperRest.y-eyeFrame.y)/eyeFrame.w);
        float edge=length((iris-vec2(-.04,-.075))*vec2(1.,.85));
        vec3 irisColor=mix(vec3(.066,.045,.052),vec3(.18,.091,.056),smoothstep(.22,.64,edge));
        diffuseColor.rgb=mix(irisColor,vec3(.79,.68,.59),smoothstep(.52,.61,edge));
        diffuseColor.rgb+=vec3(.47,.39,.30)*dab(iris,vec2(-.14,.07),vec2(.10,.085));
      `;
      else if(hair)pigment=`
        float strand=.5+.5*sin(paperRest.x*95.+sin(paperRest.y*38.)*2.2+paperRest.z*45.);
        diffuseColor.rgb=mix(vec3(.018,.019,.025),vec3(.052,.055,.068),strand*.65);
      `;
      else if(ink)pigment='diffuseColor.rgb=vec3(.04,.032,.038);';
      else if(hood)pigment=`
        // Sculpted 3D hood & cowl collar (matches washed charcoal-grey hoodie fleece)
        float grain=weave(paperRest,130.)*.007+weave(paperRest,42.)*.005;
        diffuseColor.rgb=vec3(.108,.116,.136)+grain;
      `;
      else if(shirt)pigment=`
        // Washed charcoal-grey cotton pullover hoodie (matching Zimo's real hoodie)
        float grain=weave(paperRest,130.)*.007+weave(paperRest,42.)*.005;
        vec3 fleece=vec3(.108,.116,.136)+grain;
        vec2 p=paperRest.xy;float ax=abs(p.x),front=smoothstep(.02,.085,paperRest.z);
        // Darker ribbed hem & cuffs + subtle front kangaroo pocket seam
        float ribHem=1.-smoothstep(.855,.895,p.y);
        float ribCuff=smoothstep(.39,.435,ax);
        float pocketBox=step(.895,p.y)*step(p.y,1.035)*step(ax,.115)*front;
        float pocketTop=(1.-smoothstep(.002,.006,abs(p.y-1.035)))*step(ax,.095)*front;
        float pocketSide=(1.-smoothstep(.003,.007,abs(ax-(.095+(1.035-p.y)*.18))))*step(.895,p.y)*step(p.y,1.035)*front;
        fleece=mix(fleece,vec3(.054,.060,.076),clamp((ribHem+ribCuff)*.55+pocketBox*.12,0.,1.));
        fleece=mix(fleece,vec3(.036,.040,.052),clamp(pocketTop+pocketSide,0.,1.)*.75);
        diffuseColor.rgb=fleece;
      `;
      else if(pants)pigment=`
        // Relaxed washed vintage blue denim jeans (matching Zimo's real jeans)
        float twill=weave(paperRest,160.)*.008+weave(paperRest,36.)*.006;
        vec3 indigo=vec3(.068,.125,.215)+twill;
        float frontFade=smoothstep(-.01,.095,paperRest.z)*smoothstep(.26,.46,paperRest.y)*(1.-smoothstep(.68,.84,paperRest.y));
        vec3 washed=vec3(.165,.248,.348)+twill;
        vec3 denim=mix(indigo,washed,frontFade*.72);
        // Subtle outseam & hip pocket line
        float outseam=(1.-smoothstep(.004,.010,abs(paperRest.z)))*smoothstep(.12,.18,abs(paperRest.x));
        float hem=1.-smoothstep(.105,.135,paperRest.y);
        denim=mix(denim,vec3(.042,.080,.145),clamp(outseam*.45+hem*.4,0.,1.));
        diffuseColor.rgb=denim;
      `;
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+pigment);
      // Retain the scene's light direction with a soft, coloured shadow and two broad tones.
      const floor=skin?'vec3(.40,.30,.36)':eye?'vec3(.52,.46,.49)':'vec3(.23,.235,.31)';
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 lightRatio=outgoingLight/max(diffuseColor.rgb,vec3(.006));
        float value=dot(clamp(lightRatio,0.,2.),vec3(.30,.52,.18));
        float tone=smoothstep(.10,.52,value)*.37+smoothstep(.54,1.12,value)*.27;
        vec3 wash=mix(${floor},vec3(1.15,1.015,.94),tone);
        outgoingLight=diffuseColor.rgb*wash;
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey=()=> 'storybook-v2-'+kind;
    mesh.material=m;painted.set(old,m);
  });
  const head=scene.getObjectByName('Head');
  head.scale.set(1.105,1.072,1.065);
  for(const side of ['Left','Right'])scene.getObjectByName(side+'Hand').scale.setScalar(.90);
}
