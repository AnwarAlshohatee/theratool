// Small-screen menu: collapsed behind a Menu button. Without JavaScript the links simply stay visible.
const menuButton = document.getElementById('menu-button');
const siteMenu = document.getElementById('site-menu');

if (menuButton && siteMenu) {
  const setOpen = (open) => {
    menuButton.setAttribute('aria-expanded', String(open));
    menuButton.querySelector('[data-label]').textContent = open ? 'Close' : 'Menu';
    menuButton.querySelector('[data-icon="open"]').hidden = open;
    menuButton.querySelector('[data-icon="close"]').hidden = !open;
    if (open) delete siteMenu.dataset.collapsed;
    else siteMenu.dataset.collapsed = '';
  };

  menuButton.hidden = false;
  setOpen(false);
  menuButton.addEventListener('click', () => setOpen(menuButton.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menuButton.getAttribute('aria-expanded') === 'true') {
      setOpen(false);
      menuButton.focus();
    }
  });
}
