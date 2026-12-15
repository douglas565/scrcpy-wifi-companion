export function $(selector, root = document) {
  return root.querySelector(selector);
}

export function $all(selector, root = document) {
  return Array.from(root.querySelectorAll(selector));
}

export function setText(el, text) {
  if (el) el.textContent = text === null || text === undefined ? '' : String(text);
}

export function show(el, visible) {
  if (el) el.hidden = !visible;
}

export function setAttr(el, name, value) {
  if (el) el.setAttribute(name, value);
}

export function toggleClass(el, cls, force) {
  if (el) el.classList.toggle(cls, Boolean(force));
}

export function setDisabled(el, disabled) {
  if (el) el.disabled = Boolean(disabled);
}
