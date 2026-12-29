// This is the original still-image pixel density. It depends on the viewport
// and device only. Playback load can never change the drawing buffer.
export function displayPixelRatio(width,dpr){
 return Math.min(1.55,dpr,2050/width)
}
