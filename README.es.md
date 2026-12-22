<div align="center">

[English](README.md) · **Español**

<img src="assets/brand/readme-hero-es.png" alt="Monto. Tus finanzas, en orden. Vista previa de la app para Windows." width="100%" />

[![Descargar Monto 1.1A — Conectado para Windows](https://img.shields.io/badge/Descargar%20para%20Windows-1.1A%20Conectado-226D66?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/eperez98/monto/releases/tag/v1.1.0)

**¡Feliz Navidad y feliz Año Nuevo!** Gracias por usar Monto y por ayudarnos a mejorarlo con tus comentarios.

[![CI](https://github.com/eperez98/monto/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/eperez98/monto/actions/workflows/ci.yml)
![Compatible con Windows 10 y 11 x64](https://img.shields.io/badge/Windows-10%20%7C%2011%20x64-14304D)
![Funciona sin conexión](https://img.shields.io/badge/funciona-sin%20conexi%C3%B3n-14304D)
![Español e inglés](https://img.shields.io/badge/idiomas-Espa%C3%B1ol%20%7C%20English-14304D)
[![Licencia MIT](https://img.shields.io/badge/licencia-MIT-14304D)](LICENSE)

</div>

> **Aviso de versión.** Monto **1.0.2.2C — Cotizador Update** se retiró de GitHub Releases mientras se preparan correcciones críticas. [Versiones disponibles](https://github.com/eperez98/monto/releases)

Monto es una app de escritorio para Windows 10 y 11. Te ayuda a ver cuánto tienes hoy, organizar lo que debes pagar este mes y decidir cuánto puedes ahorrar. Puedes llevar un perfil personal o administrar las finanzas en pareja o en familia.

[Dinero y movimientos](#dinero-y-movimientos) · [Planificación mensual](#planificación-mensual) · [Hogar e informes](#hogar-e-informes) · [Cotizaciones y recibos](#cotizaciones-y-recibos) · [Primeros pasos](#primeros-pasos)

## Dinero y movimientos

- **Resumen.** Consulta el saldo disponible, los ingresos y los gastos registrados en una sola franja. Debajo verás la actividad reciente y los próximos pagos. Puedes elegir un estilo de resumen y organizar sus tarjetas.
- **Cuentas y tarjetas.** Lleva efectivo, cuentas bancarias y tarjetas. El saldo inicial registra lo que ya tienes. Si un salario recibido ya está incluido en ese saldo, puedes confirmar el cobro sin volver a sumarlo.
- **Movimientos.** Registra ingresos, gastos y transferencias con su cuenta, categoría, método de pago y notas. Busca y filtra registros, adjunta comprobantes o importa movimientos desde CSV. En la app de escritorio, puedes usar una foto o un PDF del comprobante para completar datos y revisarlos antes de guardar.
- **Ingresos y salario.** Configura cobros semanales, cada dos semanas, quincenales, mensuales, por hora o variables. Monto mantiene las estimaciones de cada fuente separadas de los cobros que ya confirmaste.

| Movimientos | Ingresos y salario |
| --- | --- |
| <img src="assets/screenshots/es/transactions.png" alt="Movimientos con filtros por fecha, cuenta y categoría" /> | <img src="assets/screenshots/es/income.png" alt="Fuentes de ingreso y estimaciones de cobros" /> |

## Planificación mensual

Abre **Gastos mensuales** junto a Cuentas y Movimientos. Elige un mes y alterna entre **Próximos pagos** y **Calendario**. Las dos vistas comparten los gastos y estados de pago del mes. Abre **Gastos pagados** para ver lo que ya cubriste.

- **Marca un gasto como pagado** para llevar su control. Activa **Descontar del saldo actual** cuando quieras registrar el gasto en tu cuenta.
- **Corregir pago** actualiza un gasto que ya descontaste y ajusta el mismo movimiento. El saldo de la cuenta refleja el importe corregido.
- **Presupuestos y objetivos.** Define un límite por categoría, consulta cuánto has usado y registra aportes para cada meta de ahorro.
- **Préstamos y calendario.** Revisa cuotas, intereses y montos adeudados. El calendario reúne los cobros programados, los vencimientos y los pagos recurrentes.

| Próximos pagos | Calendario mensual |
| --- | --- |
| <img src="assets/screenshots/es/plan.png" alt="Lista de gastos mensuales con pagos pendientes y ahorro estimado" /> | <img src="assets/screenshots/es/plan-calendar.png" alt="Vista de calendario de los mismos gastos mensuales" /> |

| Presupuestos por categoría | Objetivos de ahorro |
| --- | --- |
| <img src="assets/screenshots/es/budgets.png" alt="Presupuesto por categoría con su límite y avance" /> | <img src="assets/screenshots/es/goals.png" alt="Objetivo de ahorro con su monto y progreso" /> |

## Hogar e informes

Puedes tener perfiles separados para tus finanzas personales y las del hogar. En pareja, consulta el plan de cada persona y el total conjunto. En familia, los integrantes tienen permisos por rol y pueden repartir gastos compartidos, registrar quién le debe a quién y anotar liquidaciones.

Los informes muestran ingresos, gastos, flujo de caja y tendencias por categoría o periodo. Puedes exportar las tablas a **Excel**, **PDF**, **CSV** o **Markdown para Notion**.

| Integrantes del hogar | Informes y exportación |
| --- | --- |
| <img src="assets/screenshots/es/family.png" alt="Integrantes, roles y gastos compartidos del hogar" /> | <img src="assets/screenshots/es/reports.png" alt="Informes financieros y opciones para exportar datos" /> |

## Cotizaciones y recibos

**El Cotizador** está disponible en los perfiles de Panamá. Cotiza en USD por unidad, hora o día. Configura la vigencia, agrega el país y los correos del cliente e incluye tu logo, instrucciones de pago y una nota opcional en el PDF. Puedes indicar ACH, ACH internacional, PayPal o Yappy.

Abre y edita las cotizaciones en el inventario. Adjunta la aprobación del cliente o retírala si necesitas editar y solicitar otra aprobación. Al cobrar, puedes adjuntar un comprobante y registrar el ingreso neto en Movimientos. Monto descuenta la comisión de ACH internacional que ingreses. La cotización sellada y el recibo se descargan como PDF separados.

![Cotización de servicios cobrada, desplegada en el inventario y con importes en USD](assets/screenshots/es/quotes.png)

Al crear una cotización, Monto prepara el PDF de la cotización y una factura de servicios pendiente de cobro. Al registrar el pago, prepara la factura con la misma referencia, los datos del cobro y el sello de pagado. Desde el inventario también puedes descargar la cotización y el recibo.

[Ver una factura cobrada con datos ficticios](assets/screenshots/es/paid-service-invoice.png)

## Privacidad y apariencia

La app de Windows guarda tus registros financieros en tu computadora. Monto admite almacenamiento cifrado, PIN de perfil, bloqueo automático y copias de seguridad. Guarda la clave de recuperación para abrir un respaldo cifrado en otro equipo. Las funciones financieras principales trabajan sin conexión. Monto consulta GitHub cuando busca actualizaciones.

Elige español o inglés y un estilo visual en Configuración. Cristal, Esencial, Cristal suave, Mica, Navidad y Año Nuevo admiten los modos Claro, Oscuro y Sistema. El menú puede quedar compacto o expandirse para mostrar los nombres de las secciones.

El logo de Monto adapta su paleta al tema y al modo de color activos.

![Logo de Monto con Cristal, Esencial, Cristal suave y Mica, en claro y oscuro](assets/brand/logo-themes.png)

| Mica en modo oscuro | Configuración de apariencia |
| --- | --- |
| <img src="assets/screenshots/es/dashboard-dark.png" alt="Resumen de Monto con Mica en modo oscuro" /> | <img src="assets/screenshots/es/appearance.png" alt="Cuatro estilos visuales y modos Claro, Oscuro y Sistema independientes" /> |

Todas las capturas usan datos ficticios.

## Primeros pasos

1. Descarga el ZIP de la [última versión](https://github.com/eperez98/monto/releases/latest), descomprímelo y ejecuta el instalador de Windows.
2. Selecciona Panamá, Colombia, Costa Rica o República Dominicana, elige la moneda y crea un perfil personal, de pareja o familiar.
3. Registra el saldo que tienes hoy y configura tus ingresos y gastos habituales. Abre **Gastos mensuales** para ver cuánto puedes apartar.

Los perfiles de Panamá admiten balboas y dólares, con métodos como Yappy y ACH. En Colombia, Costa Rica y República Dominicana puedes usar la moneda local y dólares, y definir la tasa de cambio de tu perfil.

## Novedades de 1.1A

- **Sincronización opcional.** Elige una carpeta que sincronices entre equipos. Monto cifra la copia y te pide elegir cuál conservar cuando hay cambios en ambos equipos.
- **Suscripciones.** Revisa los cargos recurrentes detectados en Movimientos y prográmalos desde Calendario.
- **Temas de temporada.** Elige Navidad o Año Nuevo en **Configuración → Apariencia**.

[Notas de la versión](https://github.com/eperez98/monto/releases/tag/v1.1.0)

## Cierre mensual

**Revisa el cierre del mes.** Compara el saldo de una cuenta con el de su estado bancario. Marca qué movimientos comprobaste y guarda la revisión para esa fecha de corte.

**Importa y exporta.** Revisa el CSV, corrige fechas e importes y decide qué filas importar. Guarda los filtros que más usas en Movimientos y aplícalos antes de exportar a PDF, Excel o CSV.

| Revisión de cuenta | Vista previa de CSV |
| --- | --- |
| <img src="assets/screenshots/es/account-review.png" alt="Conciliación de cuenta y movimientos confirmados" /> | <img src="assets/screenshots/es/csv-preview.png" alt="Filas editables de un CSV con posibles duplicados señalados" /> |

| Navidad | Año Nuevo |
| --- | --- |
| <img src="assets/screenshots/es/christmas-theme.png" alt="Monto con el tema Navidad en modo claro" /> | <img src="assets/screenshots/es/new-year-theme.png" alt="Monto con el tema Año Nuevo en modo oscuro" /> |

[Notas de la versión](https://github.com/eperez98/monto/releases/tag/v1.0.13) · [Registro de cambios](CHANGELOG.md#105a---2026-12-14--cierre-mensual)

## Exporta movimientos

Exporta **Movimientos** en CSV, PDF o Excel. Elige el periodo, busca por descripción o nota y filtra por cuenta, categoría, tipo o responsable. El archivo incluye todos los registros que coinciden, en el orden de la pantalla.

El PDF y Excel muestran el logo de Monto y los filtros usados. Excel también fija los encabezados y permite ordenar y filtrar por columna. El CSV queda listo para importar en otras aplicaciones.

![PDF de Movimientos con el logo de Monto y los filtros aplicados, con datos ficticios](assets/screenshots/es/transactions-export-pdf.png)

## Sobre el proyecto

Monto usa Tauri y Rust para la app de escritorio, React y TypeScript para la interfaz, y SQLite para guardar los datos localmente. El código se distribuye con licencia MIT. [Arquitectura](docs/arquitectura.md)

[Registro de cambios](CHANGELOG.md) · [Contribuir](CONTRIBUTING.md) · [Seguridad](SECURITY.md) · [Licencia MIT](LICENSE) · [WinNow](https://github.com/eperez98/WinNow)
