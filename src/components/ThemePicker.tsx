import clsx from 'clsx';
import { DEFAULT_PALETTE, type Palette, type Preferences } from '../db/types';
import { ChoiceCard } from './ui';
import { tr } from '../lib/i18n';

const THEMES: Array<{ v: Palette; label: () => string; desc: () => string }> = [
  { v: 'crystal', label: () => tr('Cristal'), desc: () => tr('Navegación translúcida con reflejos azul hielo.') },
  { v: 'essential', label: () => tr('Esencial'), desc: () => tr('Superficies mate y acentos azul petróleo.') },
  { v: 'soft-glass', label: () => tr('Cristal suave'), desc: () => tr('Vidrio esmerilado, tonos menta y paneles mate.') },
  { v: 'mica', label: () => 'Mica', desc: () => tr('Gris azulado, acentos azules y esquinas discretas.') },
  { v: 'navidad', label: () => tr('Navidad'), desc: () => tr('Verde pino con toques de borgoña.') },
  { v: 'ano-nuevo', label: () => tr('Año Nuevo'), desc: () => tr('Azul medianoche con acentos dorados.') },
];

export function ThemePicker({ value, onChange, oneColumn }: { value?: Palette; onChange: (p: Palette) => void; oneColumn?: boolean }) {
  const current = value ?? DEFAULT_PALETTE;
  return (
    <div role="group" aria-label={tr('Tema')} className={clsx('grid grid-cols-1 gap-2.5', !oneColumn && 'sm:grid-cols-2 xl:grid-cols-4')}>
      {THEMES.map((t) => {
        const sel = current === t.v;
        return (
          <button key={t.v} type="button" aria-pressed={sel} onClick={() => onChange(t.v)}
            className={clsx('flex gap-3 rounded-[16px] border p-3 text-left transition', oneColumn ? 'items-center' : 'flex-col', sel ? 'border-brand ring-2 ring-brand/20 bg-brand-soft/40' : 'border-line bg-surface hover:bg-surface-2')}>
            <span aria-hidden="true" data-preview={t.v} className={clsx('theme-preview relative block h-11 shrink-0 overflow-hidden rounded-lg', oneColumn ? 'w-16' : 'w-full')} />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-ink">{t.label()}</span>
              <span className="mt-0.5 block text-xs text-ink-2">{t.desc()}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Light, dark or follow Windows. */
export function ModePicker({ value, onChange }: { value: Preferences['theme']; onChange: (v: Preferences['theme']) => void }) {
  return (
    <div className="grid grid-cols-3 gap-3">
      {([['light', 'sun', tr('Claro')], ['dark', 'moon', tr('Oscuro')], ['system', 'monitor', tr('Sistema')]] as const).map(([v, i, l]) => <ChoiceCard key={v} selected={value === v} onClick={() => onChange(v)} icon={i} title={l} />)}
    </div>
  );
}
