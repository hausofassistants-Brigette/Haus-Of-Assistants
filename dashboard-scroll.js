const observers = new WeakMap();
const visibleRows = 5;

export function fitDashboardList(list, label, rows = list.children) {
  observers.get(list)?.disconnect();
  observers.delete(list);
  list.style.removeProperty("max-height");
  list.classList.toggle("dashboard-list-overflow", rows.length > visibleRows);
  if (rows.length <= visibleRows) {
    for (const attribute of ["tabindex", "role", "aria-label"]) list.removeAttribute(attribute);
    return;
  }

  list.tabIndex = 0;
  list.setAttribute("role", "region");
  list.setAttribute("aria-label", label);
  const firstRows = Array.from(rows).slice(0, visibleRows);
  const fit = () => {
    if (!list.isConnected) {
      observers.get(list)?.disconnect();
      observers.delete(list);
      return;
    }
    const bottom = firstRows.at(-1).getBoundingClientRect().bottom;
    const height = bottom - list.getBoundingClientRect().top + list.scrollTop;
    if (height > 0) list.style.maxHeight = Math.ceil(height) + "px";
  };
  fit();
  const observer = new ResizeObserver(fit);
  firstRows.forEach(row => observer.observe(row));
  observers.set(list, observer);
}
