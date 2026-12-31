// Shared by the capturing menu handler and the scene shortcuts. Pointer
// focus gives a native control the same keyboard behaviour as Tab focus.
export function nativeKey(e){
 if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.isComposing||e.keyCode===229)return true
 if(e.shiftKey&&e.key!=='?')return true
 const target=e.target
 if(e.key==='Escape'&&target.type==='range')return false
 if(target.isContentEditable||['INPUT','TEXTAREA','SELECT','OPTION'].includes(target.tagName))return true
 return (e.code==='Space'||e.key===' ')&&['BUTTON','SUMMARY','A'].includes(target.tagName)
}
