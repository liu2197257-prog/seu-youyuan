/* Presentation only: decorate existing inventory buttons without changing their
 * data-action/data-item, event listeners, state, scene coordinates or puzzle logic. */
(function () {
  'use strict';
  const inventory = document.getElementById('inventory');
  const art = { lens: 'filter', specialLens: 'filter', waterCan: 'watering-can',
    ySupport: 'support', oldPhoto: 'old-photo' };
  const observer = new MutationObserver(decorate);
  function decorate() {
    observer.disconnect();
    inventory.querySelectorAll('.inventory-empty').forEach(slot => slot.remove());
    const buttons = inventory.querySelectorAll('.item-button');
    buttons.forEach(button => {
      if (button.querySelector('.frame-item-label')) return;
      const label = button.textContent;
      button.title = label;
      button.setAttribute('aria-label', label);
      const asset = art[button.dataset.item];
      if (asset) {
        const image = document.createElement('img');
        image.className = 'frame-item-art'; image.src = 'assets/' + asset + '.webp';
        image.alt = ''; image.draggable = false;
        button.textContent = ''; button.appendChild(image);
      } else button.textContent = '';
      const text = document.createElement('span');
      text.className = 'frame-item-label'; text.textContent = label; button.appendChild(text);
    });
    for (let i = buttons.length; i < 6; i++) {
      const slot = document.createElement('span');
      slot.className = 'inventory-empty'; slot.setAttribute('aria-hidden', 'true'); inventory.appendChild(slot);
    }
    observer.observe(inventory, { childList: true });
  }
  decorate();
})();
