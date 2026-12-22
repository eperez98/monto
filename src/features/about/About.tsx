import { useEngine, useQuery } from '../../hooks/useDb';
import { useApp } from '../../store/app';
import { Button, Card, CardHeader, PageHeader, Badge } from '../../components/ui';
import { LogoMark } from '../../brand/Logo';
import { Icon } from '../../icons';
import { openProjectPage, type ProjectPage } from '../../services/links';
import { APP_RELEASE_NAME } from '../../lib/version';
import { locale, tr } from '../../lib/i18n';

const HIGHLIGHTS: Array<[string, string, string]> = [
  ['lock', tr('Privado y sin conexión'), tr('Los datos se guardan cifrados en este equipo. Puedes activar la sincronización por carpeta cuando quieras.')],
  ['bank', tr('Balboas y dólares'), tr('Pensado para Panamá: PAB y USD, salario quincenal o mensual y décimo tercer mes.')],
  ['family', tr('Para ti, tu pareja o tu hogar'), tr('Varios perfiles e integrantes, cada uno con su parte privada.')],
  ['reports', tr('Tus datos son tuyos'), tr('Exporta a Excel, PDF o Notion y haz copias de seguridad cuando quieras.')],
];

/** Ideas for upcoming releases. Not promises: they can change or move. */
const ROADMAP: Array<{ version: string; name: string; kind: string; tone: 'blue' | 'green' | 'amber'; items: string[] }> = [
  {
    version: '1.2', name: 'Juntos', kind: tr('Hogar'), tone: 'amber',
    items: [
      tr('Metas compartidas en pareja, con lo que aporta cada uno.'),
      tr('Resumen anual para tu declaración de renta (DGI en Panamá, DIAN en Colombia).'),
      tr('App de celular acompañante para anotar un gasto en el momento.'),
      tr('Recordatorios de cobro entre los integrantes del hogar.'),
    ],
  },
  {
    version: '1.3', name: 'Claridad', kind: tr('Informes'), tone: 'blue',
    items: [
      tr('Comparación año contra año: en qué gastas más que el año pasado.'),
      tr('Presupuesto por sobres: reparte cada quincena antes de gastarla.'),
      tr('Instalador firmado, sin el aviso de Windows SmartScreen.'),
      tr('Exportación a Excel con tus propias plantillas.'),
    ],
  },
  {
    version: '1.4', name: 'Al momento', kind: tr('Funciones'), tone: 'green',
    items: [
      tr('Anota un gasto desde la barra de tareas de Windows sin abrir Monto.'),
      tr('Importa estados de cuenta en PDF de tu banco.'),
      tr('Ahorro automático: aparta un porcentaje de cada ingreso para tus objetivos.'),
      tr('Más países de la región, con sus monedas y bancos.'),
    ],
  },
];

export default function About() {
  const e = useEngine();
  const go = useApp((s) => s.go);
  const dbVersion = useQuery((en) => Number(en.scalar('PRAGMA user_version')));
  const open = (p: ProjectPage) => void openProjectPage(p).catch(() => undefined);
  return (
    <>
      <PageHeader title={tr('Acerca de Monto')} subtitle={tr('Qué es, cómo apoyarlo y lo que viene')} />
      <div className="grid grid-cols-12 gap-5">
        <Card hover={false} className="col-span-12 xl:col-span-7 p-7">
          <div className="flex items-center gap-4">
            <LogoMark size={64} />
            <div>
              <h2 className="text-[26px] font-bold tracking-[-0.05em] leading-none">monto</h2>
              <p className="text-[13px] text-ink-2 mt-1.5">{tr('Versión')} {APP_RELEASE_NAME}</p>
            </div>
          </div>
          <div className="mt-5 flex items-center gap-2 rounded-[14px] bg-brand-soft text-ink px-4 py-3">
            <Icon name="sparkle" size={17} className="shrink-0 text-brand" />
            <p className="text-sm font-semibold">{tr('¡Feliz Navidad y feliz Año Nuevo!')}</p>
          </div>
          <p className="text-[14px] text-ink-2 mt-5 leading-relaxed max-w-[560px]">{tr('Monto te ayuda a saber cuánto ganas de verdad, en qué se va tu dinero y cuánto puedes ahorrar, sin hojas de cálculo ni cuentas en la nube.')}</p>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-6">
            {HIGHLIGHTS.map(([icon, title, body]) => (
              <li key={title} className="flex gap-3 rounded-[18px] border border-line/70 p-4">
                <span className="grid place-items-center size-9 shrink-0 rounded-full bg-brand-soft text-brand"><Icon name={icon} size={17} /></span>
                <span><span className="block text-[13px] font-semibold text-ink">{title}</span><span className="block text-[12px] text-muted mt-0.5">{body}</span></span>
              </li>
            ))}
          </ul>
          <p className="text-[11.5px] text-muted mt-6">{tr('Base de datos v')}{dbVersion} · {e.adapter.kind === 'tauri' ? tr('Aplicación de escritorio') : tr('Modo navegador')} · {tr('Último guardado:')}{' '}{e.lastSavedAt ? e.lastSavedAt.toLocaleTimeString(locale) : '—'}</p>
        </Card>

        <Card hover={false} className="col-span-12 xl:col-span-5 p-7">
          <span className="grid place-items-center size-11 rounded-full bg-coral-soft text-coral"><Icon name="heart" size={20} /></span>
          <h3 className="text-[18px] font-semibold tracking-[-0.02em] mt-4">{tr('Apoya el desarrollo')}</h3>
          <p className="text-[13px] text-ink-2 mt-1.5 leading-relaxed">{tr('Monto es un proyecto independiente y gratuito. La mejor forma de apoyarlo es visitar el repositorio, darle una estrella y contar qué te gustaría ver.')}</p>
          <div className="flex flex-col gap-2 mt-5">
            <Button icon="star" onClick={() => open('repo')}>{tr('Ver mi repositorio en GitHub')}</Button>
            <Button variant="secondary" icon="sparkle" onClick={() => open('issues')}>{tr('Sugerir una idea o reportar un problema')}</Button>
            <Button variant="ghost" icon="external" onClick={() => open('releases')}>{tr('Ver todas las versiones')}</Button>
          </div>
          <button onClick={() => go('settings')} className="mt-5 text-[12px] text-brand hover:underline">{tr('Buscar actualizaciones en Configuración')}</button>
        </Card>

        <div className="col-span-12">
          <CardHeader className="!px-1 !pt-0" title={tr('Lo que viene')} subtitle={tr('Ideas para las próximas versiones. No tienen fecha y pueden cambiar.')} />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 mt-4">
            {ROADMAP.map((r) => (
              <Card key={r.version} hover={false} className="p-6">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[17px] font-semibold tracking-[-0.02em]">{r.version}{' · '}{r.name}</p>
                  <Badge tone={r.tone}>{r.kind}</Badge>
                </div>
                <ul className="mt-4 space-y-2.5">
                  {r.items.map((it) => <li key={it} className="flex gap-2.5 text-[13px] text-ink-2"><Icon name="check" size={15} className="mt-0.5 shrink-0 text-brand" />{it}</li>)}
                </ul>
              </Card>
            ))}
          </div>
        </div>

        <Card hover={false} className="col-span-12 p-7">
          <div className="flex flex-col md:flex-row md:items-center gap-5">
            <span className="grid place-items-center size-14 shrink-0 rounded-[18px] text-white" style={{ background: 'linear-gradient(135deg, #14B8A6, #0F766E)' }}><Icon name="shield" size={26} /></span>
            <div className="flex-1 min-w-0">
              <p className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-muted">{tr('Otro proyecto del autor')}</p>
              <h3 className="text-[20px] font-semibold tracking-[-0.03em] mt-0.5">WinNow</h3>
              <p className="text-[13px] text-ink-2 mt-1.5 leading-relaxed max-w-[720px]">{tr('Deja Windows 10 y 11 con lo que de verdad usas: quita telemetría, anuncios y programas que no necesitas, con mantenimiento y privacidad en un solo lugar. Cada cambio se respalda antes y se puede deshacer. Funciona desde la terminal o en una ventana, en español e inglés, y no se instala. Hecho en Panamá.')}</p>
              <div className="flex flex-wrap gap-1.5 mt-3">
                <Badge>{tr('Windows 10 y 11')}</Badge><Badge>PowerShell</Badge><Badge>{tr('Gratis y de código abierto')}</Badge>
              </div>
            </div>
            <Button variant="secondary" icon="external" className="shrink-0" onClick={() => open('winnow')}>{tr('Ver WinNow en GitHub')}</Button>
          </div>
        </Card>
      </div>
    </>
  );
}
