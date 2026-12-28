// iPhones and iPads do not let a page hold the screen sideways. There the page turns itself instead: see .turns in style.css.
// This runs before anything is drawn, so nobody sees it flip.
if (matchMedia('(pointer: coarse)').matches && !(screen.orientation && screen.orientation.lock)) document.documentElement.classList.add('turns');
