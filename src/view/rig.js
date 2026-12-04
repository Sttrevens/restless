import * as THREE from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';

// A jointed sleeper. Standing frame: +Y is up, +Z is where the body faces.
// Poses are joint angles plus a root placement; the rig eases toward the
// target pose every frame, so every change of pose is animated.

const JOINTS = ['spine', 'neck', 'shoulderL', 'elbowL', 'shoulderR', 'elbowR', 'hipL', 'kneeL', 'hipR', 'kneeR', 'ankleL', 'ankleR', 'wristL', 'wristR'];
const HIP_Y = 0.86;

const position=b=>b.getWorldPosition(new THREE.Vector3());

// Establish a relaxed standing frame once. Gameplay joint angles then rotate around
// the same body axes in every pose, regardless of the imported bones' local axes.
function anatomicalBody(template){
  const model=clone(template),body=new THREE.Group(),root=new THREE.Group(),bones={};
  root.add(body);body.add(model);model.updateMatrixWorld(true);
  const lids=[];
  model.traverse(o=>{
    if(o.isBone)bones[o.name]=o;
    if(o.isSkinnedMesh){o.frustumCulled=false;o.castShadow=true;if(o.morphTargetInfluences)lids.push(o);}
  });
  const q=new THREE.Quaternion(),world=new THREE.Quaternion(),e=new THREE.Euler();
  function aim(name,child,target){
    const b=bones[name],dir=position(bones[child]).sub(position(b)).normalize();
    const change=new THREE.Quaternion().setFromUnitVectors(dir,target.normalize());
    b.parent.getWorldQuaternion(world);q.copy(world).invert().multiply(change).multiply(world);
    b.quaternion.premultiply(q);b.updateWorldMatrix(false,true);
  }
  for(const [side,sign] of [['Left',1],['Right',-1]]){
    aim(side+'Arm',side+'ForeArm',new THREE.Vector3(sign*.075,-1,-.03));
    aim(side+'ForeArm',side+'Hand',new THREE.Vector3(sign*.055,-1,.12));
    const hand=bones[side+'Hand'],across=position(bones[side+'HandIndex1']).sub(position(bones[side+'HandPinky1']));
    const fingers=position(bones[side+'HandMiddle1']).sub(position(hand)).normalize();
    const turn=new THREE.Quaternion().setFromUnitVectors(fingers,new THREE.Vector3(sign*.02,-.995,.09).normalize());
    const parentWorld=hand.parent.getWorldQuaternion(new THREE.Quaternion());
    const acrossFlat=across.applyQuaternion(turn);acrossFlat.y=0;acrossFlat.normalize();
    const twist=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.atan2(-acrossFlat.x,acrossFlat.z));
    hand.quaternion.premultiply(q.copy(parentWorld).invert().multiply(twist).multiply(turn).multiply(parentWorld));hand.updateWorldMatrix(false,true);
  }
  const bind={};
  for(const b of Object.values(bones)){
    const basis=b.getWorldQuaternion(new THREE.Quaternion());
    bind[b.name]={local:b.quaternion.clone(),basis,inverse:basis.clone().invert()};
  }
  function rotate(name,x=0,y=0,z=0){
    const b=bones[name],r=bind[name];
    q.setFromEuler(e.set(x,y,z));
    b.quaternion.copy(r.local).multiply(r.inverse).multiply(q).multiply(r.basis);
  }
  // Leave the fingertips gently curled, with the little finger folding furthest.
  for(const [side,sign] of [['Left',1],['Right',-1]]){
    for(const [i,f] of ['Index','Middle','Ring','Pinky'].entries()){
      for(let k=1;k<=3;k++)rotate(side+'Hand'+f+k,0,0,-sign*(.065+i*.041)*(k===3?.6:1));
    }
  }
  const hips=position(bones.Hips),scale=HIP_Y/hips.y;
  model.scale.setScalar(scale);model.position.copy(hips).multiplyScalar(-scale);
  return {root,body,rotate,close(v){for(const o of lids)o.morphTargetInfluences[0]=v;}};
}

export function createRig(template,{animate=true}={}){
  const {root,body,rotate,close}=anatomicalBody(template);
  const current=blankPose();let target=blankPose(),rate=8,clock=0,closed=0;
  const e=new THREE.Euler();
  function set(pose,r=8){
    target=blankPose();rate=r;
    for(const name of JOINTS)if(pose.joints?.[name])target.joints[name]=[...pose.joints[name],0,0].slice(0,3);
    if(pose.pos)target.pos=[...pose.pos];target.quat.setFromEuler(e.set(...(pose.rot??[0,0,0]),'XYZ'));
    if(r===Infinity)copyPose(current,target);
  }
  function update(dt){
    const k=rate===Infinity?1:1-Math.exp(-rate*dt);
    for(const name of JOINTS)for(let i=0;i<3;i++)current.joints[name][i]+=(target.joints[name][i]-current.joints[name][i])*k;
    for(let i=0;i<3;i++)current.pos[i]+=(target.pos[i]-current.pos[i])*k;
    current.quat.slerp(target.quat,k);clock+=dt;
    const j=current.joints,breath=!animate?0:Math.sin(clock*1.38)+.18*Math.sin(clock*2.76);
    const [sx,sy,sz]=j.spine,[nx,ny,nz]=j.neck;
    rotate('Spine',sx*.48,sy*.40,sz*.48);rotate('Spine1',sx*.32-breath*.010,sy*.35,sz*.31);
    rotate('Spine2',sx*.20-breath*.008,sy*.25,sz*.21);rotate('Neck',nx*.55+breath*.004,ny*.52,nz*.55);rotate('Head',nx*.45,ny*.48,nz*.45);
    for(const [side,id,sign] of [['Left','L',1],['Right','R',-1]]){
      const sh=j['shoulder'+id],el=j['elbow'+id],th=j['hip'+id],kn=j['knee'+id];
      rotate(side+'Shoulder',sh[0]*.08,0,sh[2]*.10+sign*breath*.004);
      rotate(side+'Arm',sh[0]*.92,sh[1],sh[2]*.9);rotate(side+'ForeArm',...el);
      const wr=j['wrist'+id];
      rotate(side+'Hand',.035+Math.min(0,el[0])*.08+wr[0],sign*.04+wr[1],-sign*.025+wr[2]);
      rotate(side+'UpLeg',...th);rotate(side+'Leg',...kn);rotate(side+'Foot',...j['ankle'+id]);
    }
    const blink=!animate?0:Math.max(0,1-Math.abs(((clock+1.1)%4.73)-.11)/.11);
    close(Math.max(blink,closed));body.position.fromArray(current.pos);body.quaternion.copy(current.quat);
  }
  return {root,set,update,setEyesClosed(v){closed=v;},get pose(){return current;}};
}

function blankPose() {
  const joints = {};
  for (const name of JOINTS) joints[name] = [0, 0, 0];
  return { joints, pos: [0, HIP_Y, 0], quat: new THREE.Quaternion() };
}

function copyPose(a, b) {
  for (const name of JOINTS) a.joints[name] = [...b.joints[name]];
  a.pos = [...b.pos];
  a.quat.copy(b.quat);
}

const PI = Math.PI;

// Resting poses are placed relative to the top of a mattress or cushion.
export const POSE_SHAPES = {
  stretch: {
    rot: [-PI / 2, 0.035, -0.035], pos: [0, 0.13, -0.1],
    joints: { neck: [.085,.20,.035], shoulderL: [.09,.04,.16], shoulderR: [.105,0,-.18], elbowL: [-.18], elbowR: [-.14], wristL: [-.10,-1.22,.06], wristR: [-.08,1.08,-.04], hipL: [-.10, 0, .075], kneeL: [.16], hipR: [0, 0, -.055], ankleR: [.12] },
  },
  curl: {
    rot: [-PI / 2, -PI / 2, 0], pos: [0, 0.2, -0.15],
    joints: {
      spine: [.34,.07,-.08], neck: [.28,-.13,.045],
      shoulderL: [-1.25, 0, 0.1], elbowL: [-1.3], shoulderR: [-1.0, 0, -0.15], elbowR: [-1.5],
      hipL: [-1.75, 0, 0.04], kneeL: [2.1], hipR: [-1.5, 0, -0.04], kneeR: [2.2],
    },
  },
  sit: {
    rot: [-0.12, 0, 0], pos: [0, 0.14, -0.55],
    joints: {
      spine: [0.12], neck: [0.15],
      shoulderL: [-0.35, 0, 0.12], elbowL: [-0.9], shoulderR: [-0.35, 0, -0.12], elbowR: [-0.9],
      hipL: [-1.45, 0, 0.05], kneeL: [0.45], hipR: [-1.45, 0, -0.05], kneeR: [0.6],
    },
  },
};

// Sitting on a chair seat: thighs level, shins hanging down.
POSE_SHAPES.sitChair = {
  rot: [-0.04, 0, 0], pos: [0, 0.1, -0.04],
  joints: {
    spine: [0.05], neck: [0.2],
    shoulderL: [-0.55, 0, 0.1], elbowL: [-0.9], shoulderR: [-0.55, 0, -0.1], elbowR: [-0.9],
    hipL: [-1.5, 0, 0.06], kneeL: [1.45], hipR: [-1.5, 0, -0.06], kneeR: [1.5],
  },
};

// The other two ways to try to sleep in a chair: slumped down with legs
// out, or knees pulled up to the chest.
POSE_SHAPES.stretchChair = {
  rot: [-0.5, 0, 0], pos: [0, 0.06, 0.12],
  joints: {
    spine: [-0.05], neck: [0.35],
    shoulderL: [0.15, 0, 0.22], elbowL: [-0.2], shoulderR: [0.15, 0, -0.22], elbowR: [-0.2],
    hipL: [-0.65, 0, 0.05], kneeL: [0.05], hipR: [-0.6, 0, -0.05], kneeR: [0.1],
  },
};
POSE_SHAPES.curlChair = {
  rot: [-0.15, 0, 0], pos: [0, 0.08, -0.05],
  joints: {
    spine: [0.4], neck: [0.35],
    shoulderL: [-1.1, 0, 0.15], elbowL: [-1.6], shoulderR: [-1.1, 0, -0.15], elbowR: [-1.6],
    hipL: [-2.25, 0, 0.06], kneeL: [2.3], hipR: [-2.25, 0, -0.06], kneeR: [2.3],
  },
};

// The shape for a pose at a place: a chair has its own version of each.
export function shapeFor(poseId, seated = false) {
  if (!seated) return POSE_SHAPES[poseId];
  return POSE_SHAPES[{ sit: 'sitChair', stretch: 'stretchChair', curl: 'curlChair' }[poseId]];
}

export function standing(yaw = 0) {
  return { rot: [0, yaw, 0], pos: [0, HIP_Y, 0], joints: { shoulderL: [0, 0, 0.08], shoulderR: [0, 0, -0.08], elbowL: [-0.2], elbowR: [-0.2] } };
}

// A tired, shuffling walk. phase advances with distance walked.
export function walking(phase, amount, yaw = 0) {
  const s = Math.sin(phase), c = Math.cos(phase);
  const a = 0.55 * amount;
  return {
    rot: [0, yaw, 0], pos: [.019 * s * amount * Math.cos(yaw), HIP_Y - .027 * amount + .021 * amount * Math.abs(c), -.019 * s * amount * Math.sin(yaw)],
    joints: {
      spine: [.12 * amount, -.105 * c * amount, .032 * s * amount], neck: [.15 * amount, .068 * c * amount],
      shoulderL: [a * s * 0.7, 0, 0.1], shoulderR: [-a * s * 0.7, 0, -0.1], elbowL: [-.33+.09*c*amount], elbowR: [-.29-.09*c*amount],
      hipL: [-a * s, 0, 0], hipR: [a * s, 0, 0],
      kneeL: [Math.max(0, a * 1.3 * c), 0, 0], kneeR: [Math.max(0, -a * 1.3 * c), 0, 0],
      ankleL: [a*(.50*s-.22*c)], ankleR: [-a*(.50*s-.22*c)],
    },
  };
}

export function bracing(yaw = 0, lean = 0) {
  return {
    rot: [0, yaw, -0.25 * lean], pos: [0, HIP_Y - 0.12, 0],
    joints: {
      spine: [0.3, 0, 0.2 * lean], neck: [-0.1],
      shoulderL: [-0.4, 0, 1.1], shoulderR: [-0.4, 0, -1.1], elbowL: [-0.4], elbowR: [-0.4],
      hipL: [-0.5, 0, 0.18], hipR: [-0.5, 0, -0.18], kneeL: [0.8], kneeR: [0.8],
    },
  };
}

export function climbing(t, yaw = 0, height = 1) {
  const lift = Math.sin(Math.min(1, t) * PI);
  return {
    rot: [0.35 * lift, yaw, 0], pos: [0, HIP_Y + lift * (height * 0.9 + 0.1), 0],
    joints: {
      spine: [0.5 * lift], shoulderL: [-2.4 * lift, 0, 0.2], shoulderR: [-2.4 * lift, 0, -0.2], elbowL: [-0.3], elbowR: [-0.3],
      hipL: [-1.6 * lift], kneeL: [1.8 * lift], hipR: [-0.6 * lift], kneeR: [1.2 * lift],
    },
  };
}

export function stagger(yaw = 0) {
  return {
    rot: [-0.25, yaw, 0], pos: [0, HIP_Y - 0.05, 0],
    joints: { spine: [-0.3], neck: [-0.3], shoulderL: [-0.6, 0, 0.7], shoulderR: [-0.6, 0, -0.7], elbowL: [-0.8], elbowR: [-0.8], hipL: [-0.3], kneeL: [0.4] },
  };
}

export function drinking(t, yaw = 0) {
  const lift = Math.min(1, t * 1.6);
  return {
    rot: [0, yaw, 0], pos: [0, HIP_Y, 0],
    joints: { neck: [-0.45 * lift], spine: [-0.08 * lift], shoulderR: [-1.25 * lift, 0, -0.25], elbowR: [-1.9 * lift], shoulderL: [0, 0, 0.1], elbowL: [-0.2] },
  };
}

// Walking under a lowering ceiling: crouch 0 is upright, 1 is a crawl.
export function lowWalk(phase, amount, yaw = 0, crouch = 0) {
  if (crouch > 0.7) return crawling(phase, amount, yaw);
  const w = walking(phase, amount, yaw), c = crouch / 0.7;
  w.pos[1] -= 0.38 * c;
  w.joints.spine[0] += 0.75 * c; w.joints.neck[0] -= 0.45 * c;
  w.joints.hipL[0] -= 0.9 * c; w.joints.hipR[0] -= 0.9 * c;
  w.joints.kneeL[0] += 1.1 * c; w.joints.kneeR[0] += 1.1 * c;
  return w;
}

export function crawling(phase, amount, yaw = 0) {
  const s = Math.sin(phase) * 0.45 * amount;
  return {
    rot: [1.35, yaw, 0], pos: [0, 0.42, 0],
    joints: {
      neck: [-0.9], shoulderL: [-1.55 + s, 0, 0.12], shoulderR: [-1.55 - s, 0, -0.12], elbowL: [-0.1], elbowR: [-0.1],
      hipL: [-1.45 - s, 0, 0.06], hipR: [-1.45 + s, 0, -0.06], kneeL: [1.6], kneeR: [1.6],
    },
  };
}

export function ducking(t, yaw = 0) {
  const d = Math.sin(Math.min(1, t) * PI);
  const w = lowWalk(t * 9, 0.6, yaw, 0.68 * d);
  return w;
}

// Arms out on the plank, leaning against the sway.
export function balancing(phase, amount, yaw = 0, lean = 0) {
  const w = walking(phase, amount * 0.5, yaw);
  w.rot[2] = -0.18 * lean;
  w.joints.shoulderL = [0, 0, 1.45 + 0.2 * lean]; w.joints.shoulderR = [0, 0, -1.45 + 0.2 * lean];
  w.joints.elbowL = [-0.1]; w.joints.elbowR = [-0.1];
  w.joints.spine[2] = 0.15 * lean;
  return w;
}

export function falling(t) {
  return {
    rot: [-0.5 - t, 0, 0.4], pos: [0, HIP_Y - t * 2.2, 0],
    joints: { shoulderL: [-2.6, 0, 0.6], shoulderR: [-2.6, 0, -0.6], elbowL: [-0.3], elbowR: [-0.3], hipL: [-0.9], kneeL: [1.2], hipR: [-0.3], kneeR: [0.6] },
  };
}

// Reaching for the pill and swallowing it.
export function pill(t) {
  if (t < 0.9) return { rot: [0, 0, 0], pos: [0, HIP_Y - 0.05, 0], joints: { spine: [0.35], neck: [0.25], shoulderR: [-0.9, 0, -0.1], elbowR: [-0.3], shoulderL: [0, 0, 0.1] } };
  return drinking(t - 0.9);
}

// A body pressed by a panel that did not fit.
export function flinch(base) {
  return { ...base, joints: { ...base.joints, neck: [0.5], shoulderL: [-2.2, 0, 0.4], shoulderR: [-2.2, 0, -0.4], elbowL: [-1.6], elbowR: [-1.6] } };
}
