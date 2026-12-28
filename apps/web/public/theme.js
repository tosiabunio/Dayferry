/* global localStorage, document */
// Applies the look chosen last time (theme, text size, spacing, ruled lines, accent) before the
// page draws, so it does not flash. look.ts stores it. An external file rather than an inline
// script, because the content security policy allows only these.
try {
  var look = JSON.parse(localStorage.getItem('my2do-look') || 'null');
  if (look && (look.theme === 'light' || look.theme === 'dark')) {
    var root = document.documentElement;
    root.dataset.theme = look.theme;
    root.dataset.text = look.text;
    root.dataset.spacing = look.spacing;
    root.dataset.ruled = look.ruled;
    if (/^#[0-9a-f]{6}$/.test(look.accent)) root.style.setProperty('--accent', look.accent);
    if (/^#[0-9a-f]{6}$/.test(look.accentText))
      root.style.setProperty('--accent-text', look.accentText);
  }
} catch {
  // Storage may be unavailable or hold something else; the system theme applies.
}
