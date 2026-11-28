function setupTagDragging() {
  const groups=byId('filter-groups');
  let drag=null,touch=null,ghost=null,hoverGroup=null,hoverChip=null,ignoreClickUntil=0;

  function clearHover() {
    hoverGroup?.classList.remove('drop-active');
    hoverChip?.classList.remove('drop-before','drop-after');
    hoverGroup=null;hoverChip=null;
  }
  function finish() {
    clearHover();ghost?.remove();ghost=null;
    drag?.chip.classList.remove('dragging');
    drag=null;touch=null;
  }
  function start(chip) {
    const from=chip.closest('[data-group]').dataset.group;
    drag={chip,from,filter:vesselFilters[from][Number(chip.dataset.index)]};
    chip.classList.add('dragging');
  }
  function locate(target,x) {
    clearHover();
    const zone=target?.closest('[data-group]');
    if (!zone || !groups.contains(zone)) return null;
    const to=zone.dataset.group;
    let before=null;
    hoverGroup=zone;zone.classList.add('drop-active');
    const chip=target.closest('.filter-chip');
    if (chip) {
      const rect=chip.getBoundingClientRect();
      const after=x>=rect.left+rect.width/2;
      before=vesselFilters[to][Number(chip.dataset.index)+(after?1:0)];
      hoverChip=chip;chip.classList.add(after?'drop-after':'drop-before');
    }
    return {to,before};
  }
  function drop(target,x) {
    const dest=locate(target,x);
    const source=drag;
    finish();
    if (dest) finishMove(source.from,dest.to,source.filter,dest.before);
  }
  groups.addEventListener('pointerdown',event=>{
    const chip=event.target.closest('.filter-chip');
    if (!chip || !event.isPrimary) return;
    const movable=!event.target.closest('input,select,.remove-chip');
    chip.draggable=movable && event.pointerType!=='touch';
    if (movable && event.pointerType==='touch') {
      touch={chip,id:event.pointerId,x:event.clientX,y:event.clientY};
    }
  });
  groups.addEventListener('dragstart',event=>{
    const chip=event.target.closest('.filter-chip');
    if (!chip?.draggable) return;
    start(chip);
    event.dataTransfer.effectAllowed='move';
    event.dataTransfer.setData('text/plain',filterLabel(drag.filter));
  });
  groups.addEventListener('dragover',event=>{
    if (!drag) return;
    event.preventDefault();event.dataTransfer.dropEffect='move';
    locate(event.target,event.clientX);
  });
  groups.addEventListener('dragleave',event=>{if (!groups.contains(event.relatedTarget)) clearHover();});
  groups.addEventListener('drop',event=>{
    if (!drag) return;
    event.preventDefault();drop(event.target,event.clientX);
  });
  groups.addEventListener('dragend',finish);
  groups.addEventListener('pointermove',event=>{
    if (touch?.id!==event.pointerId) return;
    if (!drag) {
      if (Math.hypot(event.clientX-touch.x,event.clientY-touch.y)<7) return;
      start(touch.chip);touch.chip.setPointerCapture(event.pointerId);
      ghost=element('span','drag-preview',filterLabel(drag.filter));document.body.append(ghost);
    }
    ghost.style.left=event.clientX+12+'px';ghost.style.top=event.clientY+10+'px';
    locate(document.elementFromPoint(event.clientX,event.clientY),event.clientX);
  });
  groups.addEventListener('pointerup',event=>{
    if (touch?.id!==event.pointerId) return;
    if (drag) {
      ignoreClickUntil=performance.now()+400;
      drop(document.elementFromPoint(event.clientX,event.clientY),event.clientX);
    } else finish();
  });
  groups.addEventListener('pointercancel',event=>{if (touch?.id===event.pointerId) finish();});
  groups.addEventListener('click',event=>{
    if (performance.now()<ignoreClickUntil) {event.preventDefault();event.stopPropagation();}
  },true);
}
