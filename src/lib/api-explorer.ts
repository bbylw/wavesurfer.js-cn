import { apiEntries, type ApiEntry, type ApiKind } from './api';

const KIND_LABEL: Record<ApiKind, string> = {
  options: '配置',
  methods: '方法',
  events: '事件',
};

export function initApiExplorer(): void {
  const body = document.querySelector<HTMLElement>('[data-api-body]');
  const empty = document.querySelector<HTMLElement>('[data-api-empty]');
  const search = document.querySelector<HTMLInputElement>('[data-api-search]');
  const tabs = [...document.querySelectorAll<HTMLButtonElement>('[data-api-tab]')];
  if (!body || !empty || !tabs.length) return;

  let kind: ApiKind = 'options';
  let keyword = '';

  const setCount = (key: ApiKind, count: number): void => {
    const target = document.querySelector<HTMLElement>(`[data-count="${key}"]`);
    if (target) target.textContent = String(count);
  };

  (Object.keys(apiEntries) as ApiKind[]).forEach((key) => setCount(key, apiEntries[key].length));

  const match = (entry: ApiEntry): boolean => {
    if (!keyword) return true;
    const haystack = `${entry.name} ${entry.signature} ${entry.description}`.toLowerCase();
    return keyword.split(/\s+/).every((word) => haystack.includes(word));
  };

  const render = (): void => {
    const entries = apiEntries[kind].filter(match);
    const fragment = document.createDocumentFragment();

    entries.forEach((entry) => {
      const row = document.createElement('tr');
      const name = document.createElement('td');
      name.textContent = entry.name;

      const signature = document.createElement('td');
      const code = document.createElement('code');
      code.textContent = entry.signature;
      signature.append(code);

      const description = document.createElement('td');
      description.textContent = entry.description;

      row.append(name, signature, description);
      fragment.append(row);
    });

    body.replaceChildren(fragment);
    empty.hidden = entries.length > 0;
    empty.textContent = `没有找到与“${keyword}”匹配的${KIND_LABEL[kind]}。`;
  };

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => {
      const next = tab.dataset.apiTab as ApiKind | undefined;
      if (!next) return;
      kind = next;
      tabs.forEach((item) => item.setAttribute('aria-selected', String(item === tab)));
      render();
    });

    tab.addEventListener('keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const nextIndex =
        event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? tabs.length - 1
            : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      const target = tabs[nextIndex];
      target?.focus();
      target?.click();
    });
  });

  search?.addEventListener('input', () => {
    keyword = search.value.trim().toLowerCase();
    render();
  });

  render();
}
