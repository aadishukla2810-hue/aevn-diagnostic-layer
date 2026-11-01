// Geometry only: field values never leave the page. Snapshots are captured on
// both sides of the browser screenshot so moving fields cannot use old masks.
import { isSensitiveField } from './signals.js';

// The screenshot must agree with the current sensitive-field geometry. A page
// may update a clock, feed, or progress indicator between the two snapshots;
// those unrelated DOM mutations do not move a mask and must not reject it.
export function geometryFingerprint(viewport, position, rects) {
  return JSON.stringify([viewport, position, rects]);
}

export function createMaskTracker(doc = document) {
  const win = doc.defaultView;
  const wasSensitive = new WeakSet();

  const metadata = element => ({
    type: element.getAttribute('type') || '', autocomplete: element.getAttribute('autocomplete') || '',
    name: element.getAttribute('name') || '', id: element.id || '',
    placeholder: element.getAttribute('placeholder') || '',
    ariaLabel: [element.getAttribute('aria-label'),
      ...(element.labels ? [...element.labels].map(label => label.textContent) : []),
      ...(element.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean)
        .map(id => element.getRootNode().getElementById?.(id)?.textContent || '')].filter(Boolean).join(' ').slice(0, 500)
  });
  const fieldSelector = 'input, textarea, select, [contenteditable], [role="textbox"], [role="combobox"]';
  const isSensitive = element => {
    if (wasSensitive.has(element)) return true; // Retain protection through Show password.
    if (!isSensitiveField(metadata(element))) return false;
    wasSensitive.add(element);
    return true;
  };
  const snapshot = () => {
    const rects = [], width = win.innerWidth, height = win.innerHeight;
    let examined = 0, incomplete = false;
    const add = (element, offsetX = 0, offsetY = 0, clip = {left:0, top:0, right:width, bottom:height}) => {
      const style = element.ownerDocument.defaultView.getComputedStyle(element);
      if (style.display === 'none' || style.visibility === 'hidden') return;
      const box = element.getBoundingClientRect();
      if (!box.width || !box.height) return;
      // A field can leave a nested scroll container while remaining inside the
      // viewport. Clip to every scrolling ancestor so its old mask cannot
      // spill over unrelated content below or beside that container.
      clip = { ...clip };
      let parent = element.parentElement || element.getRootNode().host;
      while (parent) {
        const css = parent.ownerDocument.defaultView.getComputedStyle(parent);
        const bounds = parent.getBoundingClientRect();
        if (/(auto|scroll|hidden|clip)/.test(css.overflowX)) {
          clip.left = Math.max(clip.left, bounds.left + offsetX);
          clip.right = Math.min(clip.right, bounds.right + offsetX);
        }
        if (/(auto|scroll|hidden|clip)/.test(css.overflowY)) {
          clip.top = Math.max(clip.top, bounds.top + offsetY);
          clip.bottom = Math.min(clip.bottom, bounds.bottom + offsetY);
        }
        parent = parent.parentElement || parent.getRootNode().host;
      }
      const left = Math.max(clip.left, box.left + offsetX - 8, 0);
      const top = Math.max(clip.top, box.top + offsetY - 6, 0);
      const right = Math.min(clip.right, box.right + offsetX + 8, width);
      const bottom = Math.min(clip.bottom, box.bottom + offsetY + 6, height);
      if (right > left && bottom > top) rects.push([left, top, right - left, bottom - top].map(x => Math.round(x * 100) / 100));
    };
    const scan = (root, depth = 0, ox = 0, oy = 0, clip) => {
      if (depth > 8) { incomplete = true; return; }
      for (const element of root.querySelectorAll('*')) {
        if (++examined > 30000) { incomplete = true; return; }
        if (element.matches('[data-private], [data-aevn-private], [data-sensitive]') ||
            (element.matches(fieldSelector) && isSensitive(element))) add(element, ox, oy, clip);
        if (element.shadowRoot) scan(element.shadowRoot, depth + 1, ox, oy, clip);
        else if (element.tagName.includes('-') && !element.children.length) {
          // An opaque custom element may have a closed shadow tree. Limit the
          // fallback to that element instead of hiding the entire tab.
          add(element, ox, oy, clip);
        }
        if (element.tagName === 'IFRAME') {
          const box = element.getBoundingClientRect();
          try {
            const child = element.contentDocument;
            const transform = element.ownerDocument.defaultView.getComputedStyle(element).transform;
            if (!child || transform !== 'none' || Math.abs(box.width - element.offsetWidth) > 1 ||
                Math.abs(box.height - element.offsetHeight) > 1) { add(element, ox, oy, clip); continue; }
            const x = ox + box.left + element.clientLeft, y = oy + box.top + element.clientTop;
            const bounds = {left:Math.max(0,x,clip?.left ?? 0),top:Math.max(0,y,clip?.top ?? 0),
              right:Math.min(width,x+element.clientWidth,clip?.right ?? width),bottom:Math.min(height,y+element.clientHeight,clip?.bottom ?? height)};
            scan(child, depth + 1, x, y, bounds);
          } catch { add(element, ox, oy, clip); }
        }
        if (rects.length > 400) { incomplete = true; return; }
      }
    };
    scan(doc);
    const viewport = [width, height];
    // Include scroll/zoom even when the event has not yet been dispatched.
    const position = [win.scrollX, win.scrollY, win.visualViewport?.offsetLeft || 0,
      win.visualViewport?.offsetTop || 0, win.visualViewport?.scale || 1];
    return { viewport, rects, position, incomplete,
      fingerprint: geometryFingerprint(viewport, position, rects) };
  };
  return { snapshot, dispose() {} };
}
