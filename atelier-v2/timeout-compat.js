(()=>{'use strict';
// Browser fallback for native timeouts on older mobile browsers and webviews.
if(typeof window.AbortSignal?.timeout!=='function'&&typeof window.AbortController==='function'){
 const signalType=new window.AbortController().signal.constructor;
 Object.defineProperty(signalType,'timeout',{configurable:true,writable:true,value(milliseconds){
  const controller=new window.AbortController();
  const timer=setTimeout(()=>controller.abort(new DOMException('The request timed out.','TimeoutError')),milliseconds);
  controller.signal.addEventListener('abort',()=>clearTimeout(timer),{once:true});
  return controller.signal;
 }});
}
})();
