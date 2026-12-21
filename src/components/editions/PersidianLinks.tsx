import type { CSSProperties } from 'react';

// Snapshot of the product list in Persidian's lib/portfolio.ts.
// Separate repos, no runtime coupling — update by hand if that file changes.
const products = [
  ['sikizana', 'Sikizana', 'Invoices'],
  ['nuncio', 'Nuncio', 'Outreach'],
  ['weft', 'Weft', 'Grant milestones'],
  ['diversifi', 'DiversiFi', 'Currency risk'],
  ['databard', 'DataBard', 'Public evidence'],
  ['lenitnes', 'Lenitnes', 'Software changes'],
  ['evalode', 'Evalode', 'Benchmark reports'],
  ['inkwell', 'Inkwell', 'Well logs'],
] as const;

const link: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  minHeight: 44,
  color: 'inherit',
  textDecoration: 'underline',
  textUnderlineOffset: 4,
};

const toggle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  minHeight: 44,
  padding: 0,
  background: 'transparent',
  border: 'none',
  color: 'inherit',
  font: 'inherit',
  cursor: 'pointer',
  textDecoration: 'underline',
  textUnderlineOffset: 4,
};

const panel: CSSProperties = {
  position: 'fixed',
  inset: 0,
  margin: 'auto',
  maxHeight: 'calc(100dvh - 2rem)',
  overflow: 'auto',
  boxSizing: 'border-box',
  width: 'min(23rem, calc(100vw - 2rem))',
  background: 'rgb(250, 247, 242)',
  color: 'rgb(32, 28, 25)',
  border: '1px solid rgb(222, 217, 209)',
  borderRadius: 16,
  padding: '0.75rem 1rem',
  textAlign: 'left',
  boxShadow: '0 8px 30px rgb(0, 0, 0, 0.18)',
};

export function PersidianLinks({
  current,
  enquiry,
}: {
  current: (typeof products)[number][0];
  enquiry: string;
}) {
  const id = `persidian-${current}`;
  return (
    <nav
      aria-label="Persidian products"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'center',
        columnGap: '1rem',
        fontSize: '0.8125rem',
        lineHeight: 1.4,
        textTransform: 'none',
        letterSpacing: 'normal',
      }}
    >
      <a href="https://persidian.com/" rel="noreferrer" style={link}>
        Persidian
      </a>
      <button type="button" popoverTarget={id} style={toggle}>
        Switch products ▾
      </button>
      <a
        href={`https://persidian.com/?product=${current}#contact`}
        rel="noreferrer"
        style={link}
      >
        {enquiry}
      </a>
      <div id={id} popover="auto" style={panel}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <a style={link} href="https://persidian.com/products" rel="noreferrer">
            All products
          </a>
          <button
            type="button"
            popoverTarget={id}
            popoverTargetAction="hide"
            style={toggle}
          >
            Close
          </button>
        </div>
        {products.map(([slug, name, task]) => (
          <a
            key={slug}
            aria-current={slug === current ? 'true' : undefined}
            href={`https://${slug}.persidian.com/`}
            rel="noreferrer"
            style={{
              ...link,
              display: 'flex',
              justifyContent: 'space-between',
              gap: 8,
              borderTop: '1px solid rgb(222, 217, 209)',
              fontWeight: slug === current ? 600 : undefined,
            }}
          >
            <strong>{name}</strong>
            <span>{task}</span>
          </a>
        ))}
      </div>
    </nav>
  );
}
