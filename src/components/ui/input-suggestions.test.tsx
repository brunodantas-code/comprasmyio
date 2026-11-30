// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act, useRef, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { InputSuggestions } from './input-suggestions';

let root: Root | undefined;
afterEach(async () => { await act(async () => root?.unmount()); document.body.replaceChildren(); });

describe('Sugestões tolerantes preservam entrada livre', () => {
  it('seleciona uma sugestão por erro de digitação e envia o valor ao campo original', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    function Field() {
      const ref = useRef<HTMLInputElement>(null);
      const [value, setValue] = useState('alexndre');
      return <><InputSuggestions listId="suggestions" inputRef={ref}><input ref={ref} value={value} onChange={event => setValue(event.target.value)} /></InputSuggestions><datalist id="suggestions"><option value="Alexandre" /><option value="Leonardo" /></datalist><output>{value}</output></>;
    }
    root = createRoot(host);
    await act(async () => root?.render(<Field />));
    const input = host.querySelector('input');
    if (!input) throw new Error('Campo não renderizado');
    await act(async () => input.focus());
    const options = [...document.querySelectorAll('[role="option"]')];
    expect(options.map(option => option.textContent)).toEqual(['Alexandre']);
    const option = options[0];
    if (!(option instanceof HTMLElement)) throw new Error('Sugestão ausente');
    await act(async () => option.click());
    expect(host.querySelector('output')?.textContent).toBe('Alexandre');
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    await act(async () => { setter?.call(input, 'Nome livre novo'); input.dispatchEvent(new Event('input', { bubbles: true })); });
    expect(host.querySelector('output')?.textContent).toBe('Nome livre novo');
  });
});