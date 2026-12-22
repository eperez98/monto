import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import clsx from 'clsx';
import { useApp } from '../../store/app';
import { getPrefs, getProfile, setPrefs } from '../../db/repo/core';
import { useProfile, useQuery } from '../../hooks/useDb';
import { Button, IconButton, useMotionOK, ease } from '../../components/ui';
import { ThemePicker, ModePicker } from '../../components/ThemePicker';
import { Icon } from '../../icons';
import { IS_PREVIEW } from '../../lib/preview';
import { lang, tr } from '../../lib/i18n';

/** Bump when a release brings changes worth a tour; users who already saw this one don't see it again. */
export const WHATS_NEW_ID = '1.1A';
const KEY = 'monto:whats-new';
export const markWhatsNewSeen = () => { try { localStorage.setItem(KEY, WHATS_NEW_ID); localStorage.setItem('monto:quotes-tour', 'seen'); } catch { /* private mode: it may show again, harmless */ } };
const lastSeen = (): string | null => { try { return localStorage.getItem(KEY); } catch { return WHATS_NEW_ID; } };
const seenTools = () => { try { return localStorage.getItem('monto:quotes-tour') === 'seen'; } catch { return true; } };
const seen = () => lastSeen() === WHATS_NEW_ID && seenTools();

// Screenshots of each change (fictional data), captured by scripts/e2e.mjs with WHATSNEW_SHOTS=1.
const IMAGES = import.meta.glob('../../assets/whatsnew/*.{jpg,svg}', { eager: true, import: 'default' }) as Record<string, string>;
const RELEASE_IMAGES = import.meta.glob('../../../assets/screenshots/{es,en}/{appearance,dashboard,plan-calendar,account-review,csv-preview,christmas-theme}.png', { eager: true, import: 'default' }) as Record<string, string>;
const img = (name: string) => IMAGES[`../../assets/whatsnew/${name}.jpg`] ?? IMAGES[`../../assets/whatsnew/${name}.svg`];

/** Panels shown so far, oldest first. A slide's `v` is the panel that introduced it. */
const PANELS = ['0.8-glass', '1.0.1', '1.0.2b', '1.0.2c', '1.0.2.1c', '1.0.2.1a', '1.0.2.2A', '1.0.2.2C', '1.0.3A', '1.0.4A', '1.0.5A', WHATS_NEW_ID] as const;
type Panel = (typeof PANELS)[number];
/** Without `v` the slide is always shown (the closing one). */
interface Slide { tools?: boolean; key: string; icon: string; title: () => string; body: () => string; image?: string; theme?: boolean; v?: Panel; panamaOnly?: boolean }
/** Newest first: someone coming from an older version sees what they missed, in the order it came out backwards. */
const ALL_SLIDES: Slide[] = [
  { key: 'sync', v: WHATS_NEW_ID, icon: 'refresh', title: () => tr('Tus datos en todos tus equipos'), body: () => tr('Elige una carpeta que ya sincronizas, como OneDrive o Google Drive, y Monto guarda ahí tus datos cifrados. En tu otra computadora usas la misma contraseña de sincronización. Actívalo en Configuración → Datos y copias.') },
  { key: 'subs', v: WHATS_NEW_ID, icon: 'repeat', image: 'subs', title: () => tr('Suscripciones detectadas'), body: () => tr('Monto encuentra en tus movimientos los cargos que se repiten, como streaming, gimnasio o internet, y te dice cuánto suman al mes. Prográmalos con un toque en el Calendario.') },
  { key: 'fx', v: WHATS_NEW_ID, icon: 'bank', title: () => tr('Pesos y dólares juntos'), body: () => tr('En Colombia, Costa Rica y República Dominicana puedes tener cuentas en tu moneda y en dólares. Los totales se convierten con la tasa que tú defines en Configuración → Perfil.') },
  { key: 'countries', v: WHATS_NEW_ID, icon: 'home', title: () => tr('Costa Rica y República Dominicana'), body: () => tr('Dos países nuevos, con colones y pesos dominicanos, sus bancos y la lectura de sus correos de alerta.') },
  { key: 'account-review', v: '1.0.5A', icon: 'bank', image: 'account-review', title: () => tr('Revisa el saldo al cierre'), body: () => tr('Compara una cuenta con su estado bancario a la fecha de corte y marca los movimientos que ya comprobaste.') },
  { key: 'csv-preview', v: '1.0.5A', icon: 'transactions', image: 'csv-preview', title: () => tr('Revisa y reutiliza tus movimientos'), body: () => tr('Corrige las filas del CSV antes de importar. Guarda los filtros que usas más para volver a aplicarlos cuando prepares un reporte.') },
  { key: 'seasonal-themes', v: '1.0.5A', icon: 'sparkle', theme: true, image: 'christmas-theme', title: () => tr('Temas de Navidad y Año Nuevo'), body: () => tr('Elige una paleta de temporada desde Apariencia. Cada una admite modo claro, oscuro o del sistema.') },
  { key: 'design', v: '1.0.3A', icon: 'sparkle', image: 'appearance', theme: true, title: () => tr('Elige el tema de Monto'), body: () => tr('Prueba Cristal, Esencial, Cristal suave o Mica, inspirado en Windows 11. Elige el modo claro u oscuro por separado.') },
  { key: 'new-summary', v: '1.0.3A', icon: 'dashboard', image: 'dashboard', title: () => tr('Tu saldo a primera vista'), body: () => tr('El Resumen reúne el saldo, los ingresos y los gastos en una franja. Debajo verás tus movimientos recientes y los próximos pagos.') },
  { key: 'monthly-expenses', v: '1.0.3A', icon: 'planMonth', image: 'plan-calendar', title: () => tr('Gastos mensuales'), body: () => tr('Cambia entre Próximos pagos y Calendario. Las dos vistas comparten los pagos del mes seleccionado.') },
  { key: 'quote-hours', v: '1.0.2.2C', panamaOnly: true, icon: 'quoteHours', image: 'cotizador-hours', title: () => tr('Cotiza por horas'), body: () => tr('Agrega el servicio, la cantidad de horas y el precio por hora. Monto calcula el total de la cotización.') },
  { key: 'bac-wires', v: '1.0.2.2C', panamaOnly: true, icon: 'wireGlobe', image: 'cotizador-wire', title: () => tr('Recibe transferencias internacionales'), body: () => tr('Incluye los datos del beneficiario, el SWIFT de BAC y el aviso de comisión en el PDF.') },
  { key: 'quote-notice', v: '1.0.2.2C', panamaOnly: true, icon: 'quoteNote', image: 'cotizador-notice', title: () => tr('Notas y vigencia'), body: () => tr('Añade una nota y revisa el aviso de aprobación pendiente y vigencia de 15 días.') },
  { key: 'quotes', tools: true, icon: 'reports', image: 'quotes', title: () => tr('El Cotizador'), body: () => tr('Prepara cotizaciones por ACH, expórtalas a PDF y genera el recibo al confirmar un cobro.') },
  { key: 'cleanup', tools: true, icon: 'database', image: 'cleanup', title: () => tr('Limpieza de datos'), body: () => tr('En Datos y copias puedes eliminar respaldos de más de 15 días o borrar todos los perfiles para empezar de nuevo.') },
  { key: 'payment-correction', v: '1.0.2.2A', icon: 'edit', title: () => tr('Corregir pago'), body: () => tr('Se actualizarán el gasto del mes, el movimiento y el saldo de la cuenta.') },
  { key: 'user-d', v: '1.0.2.1a', icon: 'user', image: 'user-d', title: () => tr('Administra tus perfiles'), body: () => tr('En Configuración → Perfil, pulsa Editar junto al perfil que quieras cambiar. Puedes renombrarlo, protegerlo con un PIN de seis dígitos o borrarlo con una copia de seguridad previa.') },
  { key: 'refresh-d', v: '1.0.2.1a', icon: 'refresh', image: 'refresh-d', title: () => tr('Actualizaciones estables'), body: () => tr('Monto busca versiones estables al iniciar o cuando pulsas Buscar actualizaciones. Tú decides cuándo instalar cada actualización.') },
  { key: 'offline-mail', v: '1.0.2.1c', icon: 'bell', image: 'offline-mail', title: () => tr('Avisos bancarios manuales'), body: () => tr('Puedes pegar un aviso en Configuración → Correo del banco. Se retiró la conexión automática con Gmail y Outlook.') },
  { key: 'recovery', v: '1.0.2b', icon: 'key', image: 'recovery', title: () => tr('Tu clave de recuperación'), body: () => tr('Guarda la clave de este equipo en Configuración → Seguridad. Si cambias de computadora o reinstalas Windows, con ella abres tus copias de seguridad automáticas.') },
  { key: 'hello', v: '1.0.2b', icon: 'user', image: 'hello', title: () => tr('Desbloquea con Windows Hello'), body: () => tr('Si usas contraseña, ahora puedes abrir Monto con tu huella, tu rostro o el PIN de Windows. Actívalo en Configuración → Seguridad.') },
  { key: 'mailtest', v: '1.0.2b', icon: 'bell', image: 'mailtest', title: () => tr('Prueba un correo de tu banco'), body: () => tr('En Configuración → Correo del banco pega un aviso de tu banco y mira qué entiende Monto: monto, comercio y si es gasto o ingreso. Nada se guarda ni se envía.') },
  { key: 'security', v: '1.0.1', icon: 'shield', image: 'security', title: () => tr('Tus datos, cifrados siempre'), body: () => tr('Aunque no uses contraseña, tus datos y copias se guardan cifrados con una llave de este equipo que vive en Windows. Otra app que mire la carpeta solo ve datos ilegibles. Los PIN usan un hash lento y, tras varios intentos fallidos, Monto hace esperar.') },
  { key: 'country', v: '1.0.1', icon: 'home', image: 'country', title: () => tr('Colombia y bancos de EE. UU.'), body: () => tr('Elige el país de tus cuentas: Panamá o Colombia, con pesos y sus bancos. En Panamá también puedes añadir bancos en línea de EE. UU. como Chime, SoFi o Ally, en dólares.') },
  { key: 'account', v: '1.0.1', icon: 'refresh', image: 'account', title: () => tr('Tu cuenta, a tu manera'), body: () => tr('Ajusta el saldo de una cuenta restando, sumando o escribiendo el monto correcto, sin inventar movimientos. Registra un depósito o un Yappy recibido con un toque. Y ponle tu foto a tu perfil: Monto estrena logo y un sonido suave al abrir.') },
  { key: 'menu', v: '0.8-glass', icon: 'menu', image: 'menu', title: () => tr('Un menú que se aparta'), body: () => tr('El menú ahora es una barra de íconos que te deja más espacio. Pasa el cursor y se despliega encima del contenido; fíjalo abierto si lo prefieres. Los grupos se pliegan para ver solo lo que usas.') },
  { key: 'receipt', v: '0.8-glass', icon: 'upload', image: 'receipt', title: () => tr('Registra con la foto del comprobante'), body: () => tr('Sube, arrastra o pega la foto o el PDF de un recibo. Monto lee el comercio, la fecha y el total, y tú revisas antes de guardar. La foto no sale de tu computadora.') },
  { key: 'summary', v: '0.8-glass', icon: 'dashboard', image: 'summary', title: () => tr('Un resumen a tu medida'), body: () => tr('Elige qué tarjetas ves y en qué orden. Al empezar cada mes, «Tu mes en resumen» te cuenta cuánto ahorraste y en qué se fue tu dinero.') },
  { key: 'done', icon: 'check', image: 'done', title: () => tr('Todo listo'), body: () => tr('Además: modo compacto, copia de seguridad antes de cada actualización y la vista de celular revisada. Puedes cambiar el tema cuando quieras en Configuración → Apariencia.') },
];

/** Shown once to people who already used Monto, the first time they open this version. */
export function WhatsNewHost() {
  const [open, setOpen] = useState(() => !IS_PREVIEW && !seen());
  if (!open) return null;
  return <WhatsNew onClose={() => { markWhatsNewSeen(); setOpen(false); }} />;
}

export function WhatsNew({ onClose }: { onClose: () => void }) {
  const ok = useMotionOK();
  const engine = useApp((s) => s.engine);
  const prefs = useQuery((e) => getPrefs(e));
  const [i, setI] = useState(0);
  // Only what came out after the last panel this person saw (everything if they never saw one).
  const country = useQuery(e => getProfile(e).country ?? 'PA');
  const profile = useProfile();
  const [SLIDES] = useState(() => {
    const saved = lastSeen();
    const previous = saved === '1.0.3' ? '1.0.2.2C' : saved;
    const seenAt = PANELS.indexOf((previous === '1.0.2' ? '1.0.2b' : previous) as Panel);
    return ALL_SLIDES.filter((s) => s.tools ? !seenTools() && (s.key !== 'quotes' || (profile.country ?? 'PA') === 'PA') : (!s.panamaOnly || country === 'PA') && (!s.v || PANELS.indexOf(s.v) > seenAt));
  });
  const last = i === SLIDES.length - 1;
  const go = (n: number) => setI(Math.max(0, Math.min(SLIDES.length - 1, n)));
  const picture = (s: Slide) => s.image
    ? RELEASE_IMAGES[`../../../assets/screenshots/${lang}/${s.image}.png`] ?? img(`${s.image}-${lang}`) ?? img(s.image)
    : undefined;

  return (
    <motion.div className="fixed inset-0 z-[60] grid place-items-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      onKeyDown={(e) => { if (e.key === 'ArrowRight') go(i + 1); if (e.key === 'ArrowLeft') go(i - 1); }}>
      <div className="absolute inset-0 bg-[#0b0820]/55 backdrop-blur-md" />
      <motion.section role="dialog" aria-modal="true" aria-label={tr('Novedades de Monto')} tabIndex={-1}
        initial={ok ? { opacity: 0, y: 24, scale: 0.97 } : false} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.45, ease }}
        className="card acrylic relative w-full max-w-[920px] max-h-[calc(100vh-32px)] flex flex-col rounded-[30px] bg-surface border border-line shadow-pop overflow-hidden">
        <header className="flex items-center justify-between px-7 pt-6">
          <span className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-brand-soft text-brand text-[11.5px] font-semibold"><Icon name="sparkle" size={13} />{tr('Novedades de esta versión')} · {WHATS_NEW_ID}</span>
          <span className="text-[12px] text-muted">{tr('{n} de {total}', { n: i + 1, total: SLIDES.length })}</span>
        </header>

        <div className="relative overflow-hidden flex-1 min-h-0">
          <motion.div className="flex h-full" animate={{ x: `-${i * 100}%` }} transition={ok ? { type: 'spring', stiffness: 260, damping: 32 } : { duration: 0 }}>
            {SLIDES.map((s, k) => (
              <article key={s.key} aria-hidden={k !== i} className="w-full shrink-0 overflow-y-auto px-7 py-5 grid md:grid-cols-[1.25fr_1fr] gap-6 items-start" {...(k !== i ? { inert: '' } : {})}>
                <figure className="rounded-[20px] overflow-hidden border border-line bg-surface-2 aspect-[16/10] grid place-items-center">
                  {picture(s) ? (
                    <motion.img
                      src={picture(s)}
                      alt={s.title()}
                      className={clsx('w-full h-full', s.v === WHATS_NEW_ID || s.v === '1.0.3A' ? 'object-contain' : 'object-cover object-left-top')}
                      loading={k === i ? 'eager' : 'lazy'}
                      initial={false}
                      animate={ok && k !== i ? { opacity: 0.65, scale: 0.96 } : { opacity: 1, scale: 1 }}
                      transition={{ duration: ok ? 0.28 : 0, ease }}
                    />
                  ) : <Icon name={s.icon} size={56} className="text-brand" />}
                </figure>
                <div className="min-w-0">
                  <span className="grid place-items-center size-11 rounded-[14px] bg-brand-soft text-brand mb-4"><Icon name={s.icon} size={20} /></span>
                  <h2 className="text-[24px] font-semibold tracking-[-0.03em] leading-tight">{s.title()}</h2>
                  <p className="text-[13.5px] text-ink-2 mt-2 leading-relaxed">{s.body()}</p>
                  {s.theme && engine && (
                    <div className="mt-5 space-y-3">
                      <ThemePicker oneColumn value={prefs.palette} onChange={(v) => setPrefs(engine, { palette: v })} />
                      <ModePicker value={prefs.theme} onChange={(v) => setPrefs(engine, { theme: v })} />
                    </div>
                  )}
                </div>
              </article>
            ))}
          </motion.div>
        </div>

        <footer className="flex items-center justify-between gap-3 px-7 py-5 border-t border-line/60">
          <div className="w-28">{i > 0 && <Button variant="ghost" icon="chevronLeft" onClick={() => go(i - 1)}>{tr('Anterior')}</Button>}</div>
          <div className="flex items-center gap-1.5" role="tablist" aria-label={tr('Diapositivas')}>
            {SLIDES.map((s, k) => (
              <button key={s.key} role="tab" aria-selected={k === i} aria-label={s.title()} onClick={() => go(k)}
                className={clsx('h-2 rounded-full transition-all', k === i ? 'w-6 bg-brand' : 'w-2 bg-line hover:bg-muted')} />
            ))}
          </div>
          <div className="w-28 flex justify-end">
            <AnimatePresence mode="wait" initial={false}>
              {last
                ? <motion.span key="use" initial={ok ? { opacity: 0 } : false} animate={{ opacity: 1 }}><Button onClick={onClose}>{tr('Usar Monto')}</Button></motion.span>
                : <motion.span key="next" initial={ok ? { opacity: 0 } : false} animate={{ opacity: 1 }}><Button onClick={() => go(i + 1)}>{tr('Siguiente')}<Icon name="chevronRight" size={16} /></Button></motion.span>}
            </AnimatePresence>
          </div>
        </footer>
        <IconButton icon="close" size={34} label={tr('Cerrar novedades')} className="!absolute top-5 right-24" onClick={onClose} />
      </motion.section>
    </motion.div>
  );
}
