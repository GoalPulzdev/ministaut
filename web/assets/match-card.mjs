/** One row per event, for upcoming matches, season passes and the archive. */
export function createMatchRow(match, { href, title, when, onSelect }) {
  const el = (tag, text) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const link = el("a");
  link.className = "row";
  link.href = href;
  link.dataset.matchId = match.id;
  const value = el("b", "–"),
    foot = el("span", "Henter …");
  link.append(el("strong", title), value, el("span", when), foot);
  link.addEventListener("click", (event) => {
    // A new tab or window follows the real address.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onSelect();
  });
  return { link, value, foot };
}
