// Drag to reorder with a handle (.grip). The rest of each card still scrolls the page.
export function dragSort(list, onMove) {
  list.addEventListener('pointerdown', e => {
    const grip = e.target.closest('.grip');
    if (!grip || !e.isPrimary || e.button > 0 || list.classList.contains('sorting')) return;
    e.preventDefault();
    const cards = [...list.children], card = grip.parentElement, from = cards.indexOf(card);
    const tops = cards.map(c => c.offsetTop), heights = cards.map(c => c.offsetHeight);
    const gap = cards.length > 1 ? tops[1] - tops[0] - heights[0] : 0;
    const startY = e.clientY + scrollY;
    let y = e.clientY, to = from, frame;
    grip.setPointerCapture(e.pointerId);
    list.classList.add('sorting'); card.classList.add('lifted');

    const place = () => {
      const dy = Math.max(tops[0] - tops[from], Math.min(y + scrollY - startY, tops.at(-1) + heights.at(-1) - tops[from] - heights[from]));
      const mid = tops[from] + dy + heights[from] / 2;
      // The 1px allowance lets a card held at either end of the list take the first or last place.
      to = cards.reduce((n, c, i) => i !== from && mid > tops[i] + heights[i] / 2 + (i > from ? -1 : 1) ? n + 1 : n, 0);
      card.style.transform = `translateY(${dy}px)`;
      cards.forEach((c, i) => {
        if (i === from) return;
        const shift = i > from && i <= to ? -1 : i < from && i >= to ? 1 : 0;
        c.style.transform = shift ? `translateY(${shift * (heights[from] + gap)}px)` : '';
      });
    };
    // Scroll the page while the card is held near the top or above the Save button.
    const autoScroll = () => {
      const speed = y < 90 ? -(90 - y) / 6 : y > innerHeight - 140 ? (y - innerHeight + 140) / 8 : 0;
      if (speed) { scrollBy(0, speed); place(); }
      frame = requestAnimationFrame(autoScroll);
    };
    const move = ev => { if (ev.pointerId === e.pointerId) { y = ev.clientY; place(); } };
    const end = ev => {
      if (ev.pointerId !== e.pointerId) return;
      cancelAnimationFrame(frame);
      grip.removeEventListener('pointermove', move);
      grip.removeEventListener('pointerup', end);
      grip.removeEventListener('pointercancel', end);
      list.classList.remove('sorting'); card.classList.remove('lifted');
      cards.forEach(c => c.style.transform = '');
      if (ev.type === 'pointerup' && to !== from) onMove(from, to);
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', end);
    grip.addEventListener('pointercancel', end);
    frame = requestAnimationFrame(autoScroll);
  });
}
