/** Bring an embedded catalog/card into the viewport rather than jumping to the
 * top of the much longer home feed. Account for the sticky app header. */
export function revealStageCatalog(node:HTMLElement|null){
 if(!node)return;
 const header=document.querySelector<HTMLElement>('.stage-header');
 const offset=Math.max(0,header?.getBoundingClientRect().bottom??0)+8;
 window.scrollTo({top:Math.max(0,window.scrollY+node.getBoundingClientRect().top-offset),behavior:'instant'});
}
