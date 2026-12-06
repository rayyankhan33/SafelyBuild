// Test entry: exposes the real components of the web app to the browser tests. Nothing here is test-only logic.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import App from '../src/App.jsx';
import Login from '../src/pages/Login.jsx';
import * as components from '../src/components.jsx';
import InvSummary from '../src/pages/investor/Summary.jsx';
import InvBudget from '../src/pages/investor/Budget.jsx';
import InvProgress from '../src/pages/investor/Progress.jsx';
import InvSafety from '../src/pages/investor/Safety.jsx';
import InvPhotos from '../src/pages/investor/Photos.jsx';
import * as assistant from '../src/components/Assistant.jsx';
import { statusInfo } from '../src/api.js';

let root;
function mountNode(node) {
  const el = document.getElementById('root');
  if (root) root.unmount();
  el.innerHTML = '';
  root = createRoot(el);
  root.render(node);
}

const registry = { Login, InvSummary, InvBudget, InvProgress, InvSafety, InvPhotos, ...components, ...assistant };

window.__calls = [];
window.SB = {
  /** mount a component by name; names listed in fnProps become recorders that push [name, ...args] to window.__calls */
  mount(name, props = {}, fnProps = []) {
    window.__calls = [];
    const p = { ...props };
    for (const f of fnProps) p[f] = (...a) => window.__calls.push([f, ...a]);
    mountNode(React.createElement(registry[name], p));
  },
  mountApp(path) {
    mountNode(React.createElement(MemoryRouter, { initialEntries: [path] }, React.createElement(App)));
  },
  statusInfo,
};
