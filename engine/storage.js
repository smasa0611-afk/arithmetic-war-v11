export const Storage = {
    save(key, val) { localStorage.setItem('SANSU_'+key, JSON.stringify(val)); },
    load(key) { const d = localStorage.getItem('SANSU_'+key); return d ? JSON.parse(d) : null; }
};