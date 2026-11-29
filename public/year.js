document.querySelectorAll(".year").forEach((n) => (n.textContent = new Date().getFullYear()));

const header = document.querySelector("header");
const hero = document.querySelector(".hero");
if (header && hero) {
  const sync = () => header.classList.toggle("scrolled", window.scrollY > Math.max(40, hero.offsetHeight - 80));
  sync();
  window.addEventListener("scroll", sync, { passive: true });
}
