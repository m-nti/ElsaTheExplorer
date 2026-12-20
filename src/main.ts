// Layer order first: app.css declares the cascade order before any component
// stylesheet is evaluated, so Panda's reset/base/tokens/recipes/utilities
// layers cannot be reordered by import order.
import "./app.css";
import { mount } from "svelte";
import App from "./App.svelte";

const target = document.getElementById("app");

if (!target) {
  throw new Error("Elsa the Explorer: #app mount point is missing from index.html");
}

// PWA boot is owned by the store (`pwa.boot()` in App's onMount): install
// listeners attach on mount, the worker registers on idle, and the shell's LCP
// window carries no service-worker request. Do not call `bootPwa()` here too.
const app = mount(App, { target });

export default app;
