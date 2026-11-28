let readerSession;

function disposeReader() {
  if (!readerSession) return;
  const {observer,task,abort}=readerSession;
  readerSession=null;
  observer?.disconnect();
  abort.abort();
  task?.destroy().catch(()=>{});
  document.getElementById('reader-body').replaceChildren();
  document.body.style.overflow='';
}

async function openDocument(key, passageKey, title) {
  const doc=sourceDocuments[key], proof=sourcePassages[passageKey];
  const page=proof?.page || 1;
  const [pageWidth,pageHeight]=proof?.size || [612,792];
  const position=proof ? Math.max(0,proof.boxes[0][1]-35) : 0;
  const pdfURL=doc.pdf+'#page='+page+'&zoom=115,0,'+Math.round(position);
  const dialog=byId('reader'), body=byId('reader-body');
  disposeReader();
  const session={abort:new AbortController()};
  readerSession=session;
  byId('reader-title').textContent=title;
  byId('reader-ref').textContent=[doc.id,proof?.citation,'p. '+page].filter(Boolean).join(' · ');
  byId('local-pdf').href=pdfURL;
  byId('publisher').href=doc.publisher+'#page='+page;
  if (!dialog.open) dialog.showModal();
  document.body.style.overflow='hidden';

  function nativeViewer() {
    const frame=element('iframe');
    frame.title=doc.title+' · original PDF';
    frame.src=pdfURL;
    body.replaceChildren(frame);
  }
  if (location.protocol==='file:') {nativeViewer();return;}
  body.replaceChildren(element('p','reader-loading','Opening the original document…'));
  try {
    const [{loadPdfSource},response]=await Promise.all([import('./pdf-loader.js'),fetch(doc.pdf,{signal:session.abort.signal})]);
    if (!response.ok) throw new Error('PDF unavailable');
    const bytes=await response.arrayBuffer();
    if (session!==readerSession) return;
    session.task=await loadPdfSource({data:new Uint8Array(bytes)});
    if (session!==readerSession) {await session.task.destroy();return;}
    const pdf=await session.task.promise;
    if (session!==readerSession) return;
    const holders=Array.from({length:pdf.numPages},(_,i)=>{
      const node=element('div','pdf-page');
      node.dataset.page=i+1;node.style.aspectRatio=pageWidth+' / '+pageHeight;node.setAttribute('aria-label','PDF page '+(i+1));
      return node;
    });
    body.replaceChildren(...holders);
    if (proof) holders[page-1].append(...proof.boxes.map(box=>mark(box,[0,0,pageWidth,pageHeight])));
    const pending=new Map();
    async function paint(holder) {
      if (pending.has(holder)||holder.querySelector('canvas')) return;
      pending.set(holder,true);
      try {
        const p=await pdf.getPage(Number(holder.dataset.page));
        if (session!==readerSession) return;
        const width=holder.clientWidth, base=p.getViewport({scale:1});
        const viewport=p.getViewport({scale:width/base.width*Math.min(window.devicePixelRatio||1,2)});
        const canvas=element('canvas');
        canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
        const task=p.render({canvasContext:canvas.getContext('2d'),viewport});
        await task.promise;
        if(session===readerSession) holder.prepend(canvas);
      } catch {
        if(session===readerSession) nativeViewer();
      } finally {pending.delete(holder);}
    }
    session.observer=new IntersectionObserver(entries=>{
      for (const {target,isIntersecting} of entries) {
        if (isIntersecting) paint(target);
        else target.querySelector('canvas')?.remove();
      }
    },{root:body,rootMargin:'150px'});
    holders.forEach(node=>session.observer.observe(node));
    const target=holders[page-1];
    body.scrollTop=target.offsetTop+target.clientHeight*position/pageHeight;
    await paint(target);
  } catch {
    if(session===readerSession) nativeViewer();
  }
}

document.getElementById('close-reader').onclick=()=>document.getElementById('reader').close();
document.getElementById('reader').addEventListener('close',disposeReader);
