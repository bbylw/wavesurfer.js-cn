import '@fontsource-variable/archivo';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource/instrument-serif';
import '@fontsource/instrument-serif/latin-400-italic.css';

import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/console.css';
import './styles/sections.css';

import { initApiExplorer } from './lib/api-explorer';
import { initPlayers } from './lib/player';
import { initSignalCanvas } from './lib/signal-canvas';
import { initUI } from './lib/ui';

function boot(): void {
  initUI();
  initApiExplorer();
  initSignalCanvas();
  initPlayers();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
