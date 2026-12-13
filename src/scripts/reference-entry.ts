// Deferred entry: engine + scene plugins. Loaded by reference-boot only
// when motion is allowed, so reduced-motion visitors never download
// GSAP/ScrollTrigger/Lenis. Import order matches the original homepage
// script: engine first (registers its lifecycle listeners), then scenes
// (each registers itself with the engine).
import './reference-engine';
import './scenes/pixel-lens';
import './scenes/easing';
import './scenes/interactive';
import './scenes/accessible';
import './scenes/dimensions';
import './scenes/free-time';
import './scenes/photo-word';
import './scenes/finale';
