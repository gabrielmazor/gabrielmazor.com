// Sticky nav border once the page scrolls
const nav = document.querySelector('.nav');
const onScroll = () => nav.classList.toggle('is-scrolled', window.scrollY > 8);
onScroll();
window.addEventListener('scroll', onScroll, { passive: true });

// Copy email
const status = document.getElementById('copy-status');
document.querySelectorAll('[data-copy]').forEach((btn) => {
  const label = btn.textContent;
  btn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(btn.dataset.copy);
      btn.textContent = 'Copied';
      status.textContent = 'Email address copied';
    } catch {
      window.location.href = 'mailto:' + btn.dataset.copy;
      return;
    }
    setTimeout(() => { btn.textContent = label; status.textContent = ''; }, 1800);
  });
});

document.getElementById('year').textContent = new Date().getFullYear();
