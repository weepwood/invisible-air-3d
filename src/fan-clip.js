import {AnimationClip,QuaternionKeyframeTrack} from 'three'

// Standalone demonstration shared by the model viewer and the fan GLB.
// Relative tracks affect only the yoke and the blades. The sampled winding
// of each quaternion preserves all 24 full turns across the 10-second loop.
export function fanClip(model){
 const joint=model.getObjectByName('Neck swivel')
 const rotor=model.getObjectByName('Rotor')
 const times=[],yaw=[],spin=[]
 for(let frame=0;frame<=240;frame++){
  const period=frame*Math.PI*2/240
  const tilt=Math.PI/8*Math.sin(period)
  const angle=-period*12
  times.push(frame/24)
  yaw.push(0,Math.sin(tilt),0,Math.cos(tilt))
  spin.push(0,0,Math.sin(angle),Math.cos(angle))
 }
 return new AnimationClip('Sweep 90',10,[
  new QuaternionKeyframeTrack(joint.uuid+'.quaternion',times,yaw),
  new QuaternionKeyframeTrack(rotor.uuid+'.quaternion',times,spin)
 ])
}
