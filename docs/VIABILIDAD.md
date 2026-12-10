# Análisis técnico de viabilidad (Argentina, 2026)

Regla de oro: **nunca** se piden ni guardan contraseñas, tokens de login bancario ni claves.
Solo se usan canales que el propio proveedor autoriza o que vos controlás (tu mail, tus archivos, tu iPhone).

| Fuente | ¿Conexión directa automática? | Alternativa que SÍ funciona | Etapa |
|---|---|---|---|
| **Mercado Pago** | API oficial (OAuth) pensada para *cobrar como vendedor*; no expone el historial personal de una cuenta de usuario común de forma simple. | Mail de comprobantes (cada pago/ingreso envía un mail) + exportar "Reporte de actividad" CSV desde la app + Atajo iOS con notificaciones. | 3 |
| **Banco Galicia** | No hay API pública para personas. Open Banking en Argentina (BCRA) todavía no está disponible para apps particulares. Agregadores (Belvo, etc.) piden tus credenciales → **descartado**. | Mails de aviso de movimientos / débitos (si los activás en Galicia), descarga de "Últimos movimientos" en CSV/Excel desde Home Banking, y Atajo iOS. | 3 |
| **Personal Pay** | Sin API pública para usuarios. | Mails/notificaciones de comprobante + captura asistida (pegar texto del comprobante o compartirlo al Atajo). | 3 |
| **Efectivo** | n/a | Formulario ultra rápido (ya en Etapa 1) + Atajo "Gasto rápido" desde la pantalla de inicio. | 1 / 3 |
| **Notificaciones push de apps** | iOS **no** permite que una app lea notificaciones de otras apps. | Atajos de iOS: automatización "Cuando recibo un mail de X" / "Cuando abro la app de X" → envía el texto a la app. | 3 |
| **Mails con comprobantes** | Sí, con tu autorización. | Reenvío automático de esos mails (filtro en Gmail) a una casilla/webhook propio — el backend solo ve esos mails, no tu casilla completa. Sin pedir tu clave. | 3 |
| **CSV / Excel** | Sí | Importador con mapeo de columnas, detección de duplicados y de transferencias propias. | 3 |

## Arquitectura elegida
- **PWA** (instalable en la pantalla de inicio del iPhone, offline, modo claro/oscuro). Sin App Store, sin costo.
- **Etapas 1–2: local-first.** Los datos viven en el iPhone (IndexedDB), nunca salen sin tu orden. Cero costo, máxima privacidad.
- **Etapa 3 (automatización): backend mínimo gratuito** (Cloudflare Workers + D1, plan gratuito) que solo recibe webhooks de tus Atajos / reenvíos de mail con un token secreto tuyo, y los deja en una cola que la app descarga y cifra. Se configura juntos, sin que compartas credenciales en el chat.
- **Backups:** exportación JSON/CSV desde la app (Etapa 1) y copia automática cifrada a tu iCloud/Drive vía Archivos (Etapa 4).
- **Dinero en centavos enteros** para evitar errores de redondeo.
- **Motor de reglas propio** (sin IA paga): categorías por comercio, aprendizaje de tus correcciones, detección de duplicados y de transferencias entre cuentas propias. El "asistente" (Etapa 6) responde con cálculos sobre tus datos reales, sin enviarlos a terceros.

## Limitaciones honestas
1. No habrá sincronización 100 % "mágica" con Galicia/Mercado Pago/Personal Pay: dependen de mails, CSV y Atajos que vos autorices.
2. Los Atajos de iOS requieren que los configures una vez (te doy los pasos exactos).
3. Un PWA en iOS no puede enviar notificaciones push hasta que esté instalada en la pantalla de inicio (iOS 16.4+); las notificaciones se activan en la Etapa 5.
