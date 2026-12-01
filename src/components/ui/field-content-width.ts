import { useLayoutEffect, type RefObject } from 'react';
import { compactFieldRows } from './compact-field-layout';

export function contentFieldWidth(texts: readonly string[], measure: (text: string) => number, controls: number): number {
  return Math.ceil(Math.max(0, ...texts.flatMap(text => text.split('\n').map(measure))) + controls);
}

// Month fields render the localized month name, never the ISO value, so the
// widest spelling in the browser's own locale decides the field width.
const MONTH_FIELD_SAMPLES = ['01', '05', '11', '12'];
const monthFieldTextCache = new Map<string, string[]>();
export function monthFieldTexts(locale?: string): string[] {
  const resolved = locale ?? (typeof navigator === 'undefined' ? 'en-US' : navigator.language);
  const cached = monthFieldTextCache.get(resolved);
  if (cached) return cached;
  const texts: string[] = [];
  for (const month of MONTH_FIELD_SAMPLES) {
    const date = new Date(`2026-${month}-01T00:00:00`);
    for (const options of [{ month: 'long', year: 'numeric' }, { month: '2-digit', year: 'numeric' }] as const) {
      try { texts.push(new Intl.DateTimeFormat(resolved, options).format(date)); } catch { /* locale unsupported: keep the other samples */ }
    }
  }
  monthFieldTextCache.set(resolved, texts);
  return texts;
}

/** Geometry only: preserve the live CDE font, underline, height and actions. */
export function useFieldContentWidth<T extends HTMLElement>(ref: RefObject<T | null>, texts: readonly string[] = [], inputRef?: RefObject<HTMLInputElement | null>) {
  useLayoutEffect(() => {
    const field = ref.current;
    if (!field) return;
    // Boxed access forms keep their original full-width geometry.
    if (field.closest('[data-full-width-fields]')) return;
    if (field instanceof HTMLTextAreaElement) return;
    if (field instanceof HTMLInputElement && ['hidden', 'file', 'checkbox', 'radio', 'range', 'color'].includes(field.type)) return;
    const input = inputRef?.current ?? field;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) return;
    let layoutFrame = 0;
    const update = () => {
      const font = getComputedStyle(input);
      context.font = `${font.fontStyle} ${font.fontWeight} ${font.fontSize} ${font.fontFamily}`;
      const native = field instanceof HTMLInputElement;
      const values = native ? [field.value || field.placeholder || (field instanceof HTMLInputElement && field.type === 'number' ? '0' : '          ')] : texts;
      // Native dates render locale separators and segmented padding, not the ISO value.
      const dateTexts = native && field.type === 'date' ? [...values, '30 / 11 / 2026', '11 / 30 / 2026'] : native && field.type === 'month' ? [...values, ...monthFieldTexts()] : values;
      const valueTexts = field instanceof HTMLInputElement && field.type === 'password' ? dateTexts.map(text => '•'.repeat(text.length)) : dateTexts;
      const own = getComputedStyle(field);
      const px = (value: string) => Number.parseFloat(value) || 0;
      const padding = px(own.paddingLeft) + px(own.paddingRight) + px(own.borderLeftWidth) + px(own.borderRightWidth);
      const controls = native ? (field.type === 'date' ? Math.max(44, px(font.fontSize) * 2.75) : ['month', 'time', 'number'].includes(field.type) ? Math.max(28, px(font.fontSize) * 1.75) : 2) : 48 + px(font.paddingLeft) + px(font.paddingRight);
      const width = contentFieldWidth(valueTexts, text => context.measureText(text).width, padding + controls);
      field.style.setProperty('width', `${Math.max(width, controls + padding)}px`, 'important');
      field.style.setProperty('max-width', '100%', 'important');
      field.style.setProperty('min-width', '0', 'important');
      field.style.setProperty('flex-grow', '0', 'important');
      if (field.parentElement?.hasAttribute('data-password-field')) {
        field.parentElement.style.setProperty('width', field.style.width);
        field.parentElement.style.setProperty('max-width', '100%');
      }
      cancelAnimationFrame(layoutFrame);
      layoutFrame = requestAnimationFrame(() => compactFieldRows(field));
    };
    update();
    field.addEventListener('input', update);
    window.addEventListener('resize', update);
    let active = true;
    void document.fonts.ready.then(() => { if (active) update(); });
    return () => { active = false; cancelAnimationFrame(layoutFrame); field.removeEventListener('input', update); window.removeEventListener('resize', update); };
  });
}