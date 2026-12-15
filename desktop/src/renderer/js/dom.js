export function $(selector, root = document) {
  return root.querySelector(selector);
}

export function setText(el, text) {
  if (el) el.textContent = text;
}

export function show(el, visible) {
  if (el) el.hidden = !visible;
}
