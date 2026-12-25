const INSTALL_COMMANDS: Record<string, string> = {
  pnpm: 'pnpm add wavesurfer.js',
  npm: 'npm install wavesurfer.js',
  yarn: 'yarn add wavesurfer.js',
  bun: 'bun add wavesurfer.js',
};

function initMobileMenu(): void {
  const menu = document.querySelector<HTMLElement>('[data-mobile-menu]');
  const open = document.querySelector<HTMLButtonElement>('[data-menu-open]');
  const close = document.querySelector<HTMLButtonElement>('[data-menu-close]');
  if (!menu || !open || !close) return;

  const setOpen = (isOpen: boolean): void => {
    menu.hidden = !isOpen;
    open.setAttribute('aria-expanded', String(isOpen));
    document.body.style.overflow = isOpen ? 'hidden' : '';
    if (isOpen) close.focus();
    else open.focus();
  };

  open.addEventListener('click', () => setOpen(true));
  close.addEventListener('click', () => setOpen(false));

  menu.querySelectorAll<HTMLAnchorElement>('a').forEach((link) => {
    link.addEventListener('click', () => setOpen(false));
  });

  document.addEventListener('keydown', (event) => {
    if (menu.hidden) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      return;
    }

    if (event.key !== 'Tab') return;
    const focusable = [...menu.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')];
    if (!focusable.length) return;
    const first = focusable[0]!;
    const last = focusable[focusable.length - 1]!;
    const active = document.activeElement;

    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  });

  window.matchMedia('(min-width: 861px)').addEventListener('change', (event) => {
    if (event.matches && !menu.hidden) setOpen(false);
  });
}

function initScrollProgress(): void {
  const line = document.querySelector<HTMLElement>('[data-scroll-line]');
  if (!line) return;

  let queued = false;
  const update = (): void => {
    queued = false;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const progress = max > 0 ? Math.min(Math.max(window.scrollY / max, 0), 1) : 0;
    line.style.transform = `scaleX(${progress})`;
  };

  const schedule = (): void => {
    if (queued) return;
    queued = true;
    window.requestAnimationFrame(update);
  };

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  update();
}

function initNavHighlight(): void {
  const links = [...document.querySelectorAll<HTMLAnchorElement>('.desktop-nav a')];
  const sections = links
    .map((link) => {
      const id = link.hash.slice(1);
      return { link, section: id ? document.getElementById(id) : null };
    })
    .filter((item): item is { link: HTMLAnchorElement; section: HTMLElement } =>
      Boolean(item.section),
    );

  if (!sections.length) return;

  const setActive = (section: HTMLElement | null): void => {
    sections.forEach(({ link, section: item }) => {
      const active = item === section;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
  };

  let queued = false;
  const update = (): void => {
    queued = false;
    const marker = window.scrollY + window.innerHeight * 0.32;
    let current: HTMLElement | null = null;

    for (const item of sections) {
      if (item.section.offsetTop <= marker) current = item.section;
    }

    setActive(window.scrollY < 240 ? null : current);
  };

  const schedule = (): void => {
    if (queued) return;
    queued = true;
    window.requestAnimationFrame(update);
  };

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  update();
}

function initInstallTabs(): void {
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-install-tab]')];
  const code = document.querySelector<HTMLElement>('#install-code');
  if (!buttons.length || !code) return;

  buttons.forEach((button, index) => {
    button.addEventListener('click', () => {
      const command = INSTALL_COMMANDS[button.dataset.installTab ?? ''];
      if (!command) return;
      code.textContent = command;
      buttons.forEach((item) => item.setAttribute('aria-selected', String(item === button)));
    });

    button.addEventListener('keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const nextIndex =
        event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? buttons.length - 1
            : (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
      const next = buttons[nextIndex];
      next?.focus();
      next?.click();
    });
  });
}

async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.append(textarea);
  textarea.select();
  const ok = document.execCommand('copy');
  textarea.remove();
  if (!ok) throw new Error('Copy failed');
}

function initCopyButtons(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-copy-target]').forEach((button) => {
    const targetId = button.dataset.copyTarget;
    const target = targetId ? document.getElementById(targetId) : null;
    if (!target) return;

    const label = button.textContent ?? '复制';
    let timer = 0;

    button.addEventListener('click', async () => {
      const text = target.innerText.trim();
      if (!text) return;

      try {
        await copyText(text);
        button.textContent = '已复制';
      } catch {
        button.textContent = '复制失败';
      }

      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        button.textContent = label;
      }, 1800);
    });
  });
}

export function initUI(): void {
  initMobileMenu();
  initScrollProgress();
  initNavHighlight();
  initInstallTabs();
  initCopyButtons();
}
