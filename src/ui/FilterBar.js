import { CATEGORIES } from '../games/GameRegistry.js';

/**
 * FilterBar — the glassmorphism search + category pill bar pinned to the
 * top of the viewport. Purely presentational; reports state changes via
 * the `onChange({ search, category })` callback so HubScene stays the
 * single source of truth for which cabinets are actually filtered.
 */
export class FilterBar {
  /**
   * @param {HTMLElement} rootEl
   * @param {{ onChange: (state:{search:string, category:string}) => void }} options
   */
  constructor(rootEl, { onChange }) {
    this.root = rootEl;
    this.onChange = onChange;
    this.state = { search: '', category: 'all' };
    this._searchDebounce = null;

    this._render();
  }

  show() {
    this.root.hidden = false;
  }

  _render() {
    this.root.innerHTML = '';

    // --- search field ----------------------------------------------------
    const searchWrap = document.createElement('div');
    searchWrap.className = 'filter-search';
    searchWrap.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="11" cy="11" r="7"></circle>
        <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
      </svg>
    `;
    const input = document.createElement('input');
    input.type = 'search';
    input.placeholder = 'Search 50 games…';
    input.autocomplete = 'off';
    input.addEventListener('input', () => {
      clearTimeout(this._searchDebounce);
      this._searchDebounce = setTimeout(() => {
        this.state.search = input.value;
        this._notify();
      }, 120);
    });
    searchWrap.appendChild(input);
    this.root.appendChild(searchWrap);

    // --- category pills ----------------------------------------------------
    const pillWrap = document.createElement('div');
    pillWrap.className = 'filter-pills';

    const allCategories = [{ id: 'all', label: 'All Games' }, ...CATEGORIES];
    this._pillEls = new Map();

    allCategories.forEach(({ id, label }) => {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'filter-pill';
      pill.textContent = label;
      if (id === 'all') pill.classList.add('is-active');
      pill.addEventListener('click', () => this._selectCategory(id));
      this._pillEls.set(id, pill);
      pillWrap.appendChild(pill);
    });

    this.root.appendChild(pillWrap);
  }

  _selectCategory(id) {
    this.state.category = id;
    this._pillEls.forEach((el, key) => el.classList.toggle('is-active', key === id));
    this._notify();
  }

  _notify() {
    this.onChange({ ...this.state });
  }
}
