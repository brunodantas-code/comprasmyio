import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/cde/cde-button', () => ({
  useCdeStandards: () => ({ data: undefined }),
  resolveCdeModel: () => ({}),
  CdeDisclosureIcon: ({ open }: { open: boolean }) => <span data-open={open ? 'true' : 'false'} />,
}));

import { ListExpandAllToggle } from './list-expand-all';

describe('shared list expand-all toggle', () => {
  const ids = ['a', 'b'];
  it('offers Exibir tudo while any record is still closed', () => {
    const html = renderToStaticMarkup(<ListExpandAllToggle ids={ids} expanded={new Set(['a'])} setExpanded={() => {}} />);
    expect(html).toContain('Exibir tudo');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('Recolher tudo');
  });
  it('offers Recolher tudo when every record is open', () => {
    const html = renderToStaticMarkup(<ListExpandAllToggle ids={ids} expanded={new Set(ids)} setExpanded={() => {}} />);
    expect(html).toContain('Recolher tudo');
    expect(html).toContain('aria-expanded="true"');
    expect(html).not.toContain('Exibir tudo');
  });
  it('renders nothing for an empty list', () => {
    expect(renderToStaticMarkup(<ListExpandAllToggle ids={[]} expanded={new Set()} setExpanded={() => {}} />)).toBe('');
  });
});
