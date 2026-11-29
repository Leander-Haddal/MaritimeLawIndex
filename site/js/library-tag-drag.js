function setupLibraryTagDragging(moveTag) {
  const groups = byId('filter-groups');
  let drag, destination, animation;

  function dropAt(x, y) {
    const target = document.elementFromPoint(x, y);
    const zone = target?.closest('[data-tag-group]');
    if (!zone || !groups.contains(zone)) return null;
    const chip = target.closest('.library-tag');
    if (!chip || chip === drag.chip) return {zone, before:chip};
    const bounds = chip.getBoundingClientRect();
    const after = x > bounds.left + bounds.width / 2;
    const next = after ? chip.nextElementSibling : chip;
    return {zone, chip, after, before:next?.matches('.library-tag') ? next : null};
  }

  function showDrop(next) {
    destination?.zone.classList.remove('tag-drop-active');
    destination?.chip?.classList.remove('tag-drop-before', 'tag-drop-after');
    next?.zone.classList.add('tag-drop-active');
    next?.chip?.classList.add(next.after ? 'tag-drop-after' : 'tag-drop-before');
    destination = next;
  }

  function updatePreview() {
    const {x, y, preview} = drag;
    preview.style.left = `${Math.max(0, Math.min(x + 12, innerWidth - preview.offsetWidth - 6))}px`;
    preview.style.top = `${Math.max(0, Math.min(y + 12, innerHeight - preview.offsetHeight - 6))}px`;
    const margin = Math.min(48, innerHeight / 8);
    const speed = y < margin ? -10 : y > innerHeight - margin ? 10 : 0;
    const previousScroll = window.scrollY;
    if (speed) window.scrollBy(0, speed);
    showDrop(dropAt(x, y));
    if (window.scrollY !== previousScroll) animation = requestAnimationFrame(updatePreview);
  }

  function finish(event, shouldDrop) {
    if (!drag || (event && event.pointerId !== drag.id)) return;
    const current = drag;
    const target = shouldDrop && current.preview ? dropAt(event.clientX, event.clientY) : null;
    drag = null;
    cancelAnimationFrame(animation);
    showDrop(null);
    if (!current.preview) return;
    current.preview.remove();
    current.chip.classList.remove('library-tag-dragging');
    if (target) moveTag(current.chip, target.zone.dataset.tagGroup, target.before);
  }

  groups.addEventListener('pointerdown', event => {
    const chip = event.target.closest('.library-tag');
    if (!chip || event.target.closest('.remove-chip') || !event.isPrimary || event.button !== 0 || drag) return;
    drag = {id:event.pointerId, chip, x:event.clientX, y:event.clientY};
  });
  document.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    if (!drag.preview) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6) return;
      drag.chip.setPointerCapture(event.pointerId);
      drag.preview = element('span', 'library-tag-preview', drag.chip.querySelector('.library-tag-label').textContent);
      drag.preview.setAttribute('aria-hidden', 'true');
      document.body.append(drag.preview);
      drag.chip.classList.add('library-tag-dragging');
    }
    drag.x = event.clientX;
    drag.y = event.clientY;
    cancelAnimationFrame(animation);
    updatePreview();
  });
  document.addEventListener('pointerup', event => finish(event, true));
  document.addEventListener('pointercancel', event => finish(event, false));
  groups.addEventListener('lostpointercapture', event => {
    if (event.target === drag?.chip) finish(event, false);
  });
  window.addEventListener('blur', () => finish(null, false));
}
