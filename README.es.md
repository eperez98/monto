<div align="center">

[English](README.md) · **Español**

<img src="assets/brand/readme-hero-es.png" alt="Monto. Tus finanzas, en orden. Vista previa de la app para Windows." width="100%" />

[![Descargar para Windows](https://img.shields.io/badge/Descargar%20para%20Windows-x64-226D66?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/eperez98/monto/releases/latest)

</div>

> **Aviso de versión.** Monto **1.0.2.2C — Cotizador Update** se retiró de GitHub Releases mientras se preparan correcciones críticas. [Versiones disponibles](https://github.com/eperez98/monto/releases)

Monto es una app de escritorio para Windows 10 y 11. Te ayuda a ver cuánto tienes hoy, organizar lo que debes pagar este mes y decidir cuánto puedes ahorrar. Puedes llevar un perfil personal o administrar las finanzas en pareja o en familia.

[Dinero y movimientos](#dinero-y-movimientos) · [Planificación mensual](#planificación-mensual) · [Hogar e informes](#hogar-e-informes) · [Cotizaciones y recibos](#cotizaciones-y-recibos) · [Primeros pasos](#primeros-pasos)

## Dinero y movimientos

- **Resumen.** Consulta el saldo disponible, los ingresos y gastos del mes, los próximos pagos y tus metas de ahorro. Elige un estilo de resumen y organiza las tarjetas que quieres ver.
- **Cuentas y tarjetas.** Lleva efectivo, cuentas bancarias y tarjetas. El saldo inicial registra lo que ya tienes. Si un salario recibido ya está incluido en ese saldo, puedes confirmar el cobro sin volver a sumarlo.
- **Movimientos.** Registra ingresos, gastos y transferencias con su cuenta, categoría, método de pago y notas. Busca y filtra registros, adjunta comprobantes o importa movimientos desde CSV. En la app de escritorio, puedes usar una foto o un PDF del comprobante para completar datos y revisarlos antes de guardar.
- **Ingresos y salario.** Configura cobros semanales, cada dos semanas, quincenales, mensuales, por hora o variables. Monto muestra los cobros estimados y lleva aparte los que ya confirmaste. Los perfiles de Panamá también tienen una calculadora de salario y décimo.

| Movimientos | Ingresos y salario |
| --- | --- |
| <img src="assets/screenshots/es/transactions.png" alt="Movimientos con filtros por fecha, cuenta y categoría" /> | <img src="assets/screenshots/es/income.png" alt="Fuentes de ingreso y estimaciones de cobros" /> |

## Planificación mensual

El **Plan mensual** parte de los gastos que indicaste al configurar Monto. Elige un mes para revisar los pendientes por vencimiento y abre **Gastos pagados** para ver lo que ya cubriste. Cada mes conserva sus propios importes, fechas y estados de pago.

- **Marca un gasto como pagado** para llevar su control. Activa **Descontar del saldo actual** cuando quieras registrar el gasto en tu cuenta.
- **Corregir pago** actualiza un gasto que ya descontaste y ajusta el mismo movimiento. El saldo de la cuenta refleja el importe corregido.
- **Presupuestos y objetivos.** Define un límite por categoría, consulta cuánto has usado y registra aportes para cada meta de ahorro.
- **Préstamos y calendario.** Revisa cuotas, intereses y montos adeudados. El calendario reúne los cobros programados, los vencimientos y los pagos recurrentes.

![Plan mensual con selector de mes, fondo restante y gastos pendientes](assets/screenshots/es/plan.png)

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

**El Cotizador** está disponible en los perfiles de Panamá. Agrega los datos de contacto del cliente y cobra por unidad, hora o día. Si cotizas por horas, indica el servicio, la cantidad y el precio por hora. Monto calcula el total. Puedes incluir en el PDF los datos para una transferencia internacional a BAC y una nota extra.

Una cotización pendiente muestra el aviso de aprobación y la vigencia de 15 días. Exporta un PDF con espacios para las firmas, adjunta la aprobación y genera un recibo cuando confirmes el pago.

| Servicio por horas | Datos para girar a BAC |
| --- | --- |
| <img src="src/assets/whatsnew/cotizador-hours-es.jpg" alt="Servicio, cantidad de horas y precio por hora" /> | <img src="src/assets/whatsnew/cotizador-wire-es.jpg" alt="SWIFT de BAC, dirección del beneficiario y aviso de comisión" /> |

![El Cotizador con una cotización de ejemplo en balboas](assets/screenshots/es/quotes.png)

## Privacidad y apariencia

La app de Windows guarda tus registros financieros en tu computadora. Monto admite almacenamiento cifrado, PIN de perfil, bloqueo automático y copias de seguridad. Guarda la clave de recuperación para abrir un respaldo cifrado en otro equipo. Las funciones financieras principales trabajan sin conexión. Monto consulta GitHub cuando busca actualizaciones.

Elige español o inglés, modo claro u oscuro y el tema desde Configuración. El menú puede quedar como una barra compacta o expandirse para mostrar los nombres de cada sección.

![Resumen de Monto en modo oscuro con el logo Cristal](assets/screenshots/es/dashboard-dark.png)

Todas las capturas usan datos ficticios.

## Primeros pasos

1. Descarga el ZIP de la [última versión](https://github.com/eperez98/monto/releases/latest), descomprímelo y ejecuta el instalador de Windows.
2. Selecciona Panamá o Colombia, elige la moneda y crea un perfil personal, de pareja o familiar.
3. Registra el saldo que tienes hoy y configura tus ingresos y gastos habituales. Abre el **Plan mensual** para ver cuánto puedes apartar.

Los perfiles de Panamá admiten balboas y dólares, con métodos como Yappy y ACH. Los perfiles de Colombia usan pesos colombianos y ofrecen bancos locales.

## Última versión

La última versión disponible es **1.0.2.2A — Confianza**. [Notas y descarga](https://github.com/eperez98/monto/releases/latest)

## Sobre el proyecto

Monto usa Tauri y Rust para la app de escritorio, React y TypeScript para la interfaz, y SQLite para guardar los datos localmente. El código se distribuye con licencia MIT. [Arquitectura](docs/arquitectura.md)

[Registro de cambios](CHANGELOG.md) · [Contribuir](CONTRIBUTING.md) · [Seguridad](SECURITY.md) · [Licencia MIT](LICENSE) · [WinNow](https://github.com/eperez98/WinNow)

## Vista previa de QL Update

El próximo diseño reúne el saldo disponible y la actividad reciente, añade vistas de lista y calendario a Gastos mensuales y adapta el logo de Monto a sus cuatro temas.

<img src="assets/brand/ql-preview-es.png" alt="Vista previa del Resumen rediseñado de Monto" width="100%" />

<img src="assets/brand/logo-themes.png" alt="Logo de Monto en los cuatro temas con modo claro y oscuro" width="720" />
