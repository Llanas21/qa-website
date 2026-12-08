// src/templates.js — correos a alumnos: inscripción, cobro de pagos, transferencia y certificado
// Variables: {{1}} nombre, {{2}} curso, {{3}} número de pago (solo "pago") o
// liga de descarga (solo "certificado"),
// {{4}} monto y {{5}} liga de pago (solo "pago").
// "transferencia" (datos para pagar por SPEI tras elegirlo en la página de
// pago) usa las suyas: {{3}} concepto, {{4}} monto, {{5}} CLABE, {{6}} banco,
// {{7}} titular y {{8}} liga de Stripe con las instrucciones.
// Para WhatsApp se envían como PLANTILLAS de Meta por nombre + parámetros
// (código dejado intacto aunque ya no se use — ver ESTADO.md, sitio solo correo
// desde el 1 oct 2026). Para correo / modo simulación se usa `render()` (texto
// plano, también lo que se guarda en el timeline de /admin) y `renderHtml()`
// (el correo real que recibe la persona — ver abajo).

const SITIO = 'https://querifyanalytics.com';
// Logo oficial horizontal (brand/01_Logotipo) sobre una placa blanca con
// esquinas redondeadas (marca/logo-correo.png, 612x218, se muestra a 204x73):
// en modo oscuro las apps de correo oscurecen el fondo pero no la imagen, y
// con el PNG transparente las letras azul marino no se veían. URL absoluta: el
// correo se abre fuera del sitio, así que el archivo debe estar publicado.
// (El anterior, querify-logo-correo.png, se conserva para los correos ya
// enviados, que lo siguen cargando con otras proporciones.)
const LOGO = `${SITIO}/assets/img/marca/logo-correo.png`;

// Tokens de la guía de marca (brand/, skill querify-brand; dic 2026) —
// los mismos valores que marca.css del sitio, copiados a mano porque el
// correo no puede leer el CSS del sitio.
const T = {
  surface: '#FFFFFF', hairline: '#E3E8F2',
  ink: '#0B1B3F', inkBody: '#1C2A47', muted: '#5A6782',
  brand900: '#012D87', brand700: '#0040D2', brand500: '#0064FC',
  brand50: '#F2F6FF',
};
// Color de cada curso: acento (etiqueta y línea bajo el título) y fondo suave
// del único bloque destacado. Un curso que no esté aquí usa el azul de marca.
const CURSOS = {
  'Excel':      { color: '#107C41', tint: '#F1F8F4' },
  'SQL Server': { color: '#CC2927', tint: '#FCF1F0' },
  'Python':     { color: '#306998', tint: '#FDF7E3' },
  'Power BI':   { color: '#8A6500', tint: '#FDF7E3' },
};
const colorCurso = curso => CURSOS[curso] || { color: T.brand500, tint: T.brand50 };
const FUENTE = "Poppins,'Segoe UI',Arial,sans-serif";

// Recordatorio de los pagos 2-5: el texto depende de la etapa (v[6]), que
// decide revisarPagosPorVencer — 2 días antes, 1 día antes, el día del pago
// y, ya vencido, uno diario hasta que pague o se dé de baja (9 nov 2026).
// v = [nombre, curso, n.º de pago, monto, liga, fecha ("14 de noviembre de 2026"), etapa,
//      total de pagos de su plan (5 o 4, ver planes.js)]
const ETAPAS_PAGO = {
  proximo: {
    asunto: 'Se acerca tu fecha de pago — pago {{3}}/{{8}} del curso de {{2}}',
    titulo: 'Se acerca tu fecha de pago',
    intro: 'te recordamos que tu pago {{3}}/{{8}} del curso de {{2}} vence el {{6}}.',
    fecha: 'Fecha límite de pago',
  },
  manana: {
    asunto: 'Mañana es tu fecha límite de pago — pago {{3}}/{{8}} del curso de {{2}}',
    titulo: 'Mañana es tu fecha límite de pago',
    intro: 'mañana, {{6}}, es la fecha límite de tu pago {{3}}/{{8}} del curso de {{2}}.',
    fecha: 'Fecha límite de pago',
  },
  hoy: {
    asunto: 'Hoy es tu fecha límite de pago — pago {{3}}/{{8}} del curso de {{2}}',
    titulo: 'Hoy es tu fecha límite de pago',
    intro: 'hoy, {{6}}, es la fecha límite de tu pago {{3}}/{{8}} del curso de {{2}}.',
    fecha: 'Fecha límite de pago',
  },
  vencido: {
    asunto: 'Tu pago {{3}}/{{8}} está vencido — curso de {{2}}',
    titulo: 'Tu pago está vencido',
    intro: 'tu pago {{3}}/{{8}} del curso de {{2}} venció el {{6}} y todavía no lo hemos recibido.',
    fecha: 'Venció el',
  },
};
const etapaPago = v => ETAPAS_PAGO[v[6]] || ETAPAS_PAGO.proximo;
const cierrePago = v => v[6] === 'vencido'
  ? 'Puedes ponerte al corriente con tarjeta o con transferencia bancaria (SPEI). Si ya lo pagaste, puede tardar un poco en reflejarse y no necesitas hacer nada más. Cualquier duda, responde este correo.'
  : 'Puedes pagar con tarjeta o con transferencia bancaria (SPEI). En cuanto se confirme, tu pago queda registrado solo. Cualquier duda, responde este correo.';

const asunto = {
  pago:        v => fill(etapaPago(v).asunto, v),
  inscripcion: '¡Tu lugar quedó apartado! — curso de {{2}}',
  certificado: 'Tu certificado de {{2}} ya está listo',
  transferencia: 'Datos para tu transferencia — curso de {{2}}',
};

const cuerpo = {
  pago: v => fill(`Hola {{1}}, ${etapaPago(v).intro}

${etapaPago(v).fecha}: {{6}}
Monto: $ {{4}} MXN
Liga de pago segura (Stripe): {{5}}

${cierrePago(v)}`, v),

  inscripcion: `¡Hola {{1}}! Tu lugar en el curso de {{2}} quedó apartado — {{4}}.

{{3}}

Te damos la bienvenida a Querify Analytics Academy.`,

  certificado: `¡Hola {{1}}! Terminaste el curso de {{2}}. Felicidades, el esfuerzo valió la pena.

Aquí puedes descargar tu certificado:
{{3}}

Gracias por tomar el curso con Querify Analytics Academy, esperamos verte pronto en otro.`,

  transferencia: `Hola {{1}}, aquí están los datos para tu transferencia del curso de {{2}} ({{3}}):

Monto: $ {{4}} MXN
CLABE: {{5}}
Banco: {{6}}
A nombre de: {{7}}

Transfiere el monto exacto. En cuanto llegue, tu pago se registra solo. Esta CLABE es solo tuya: guárdala para tus siguientes pagos.

Instrucciones completas: {{8}}`,
};

// Párrafo de en medio de "inscripcion" ({{3}}): cambia si el alumno entró a
// un grupo que ya empezó (liga de inscripción del grupo, ver admin.js) —
// ahí no tiene sentido "conforme se acerque tu primera clase" — y según su
// plan (ver planes.js): con pago único ya no hay pagos que explicarle.
const textoInscripcion = (grupoIniciado, plan = { pagos: 5 }) => {
  const pagos = plan.pagos === 1 ? '' : grupoIniciado
    ? ' y los detalles de tus siguientes pagos'
    : ` y las fechas de los siguientes ${plan.pagos - 1} pagos`;
  return grupoIniciado
    ? `Tu grupo ya está en curso, así que tu asesor se pondrá en contacto contigo muy pronto para darte la bienvenida, ponerte al día con lo que se ha visto en clase y contarte tu horario${pagos}.`
    : `Conforme se acerque la fecha de tu primera clase, tu asesor se pondrá en contacto contigo para darte la bienvenida y contarte los detalles del curso${pagos ? `, tu horario${pagos}` : ' y tu horario'}.`;
};
// Lo que se recibió al inscribirse ({{4}} de "inscripcion").
const pesos = n => `$${Number(n).toLocaleString('en-US')} MXN`;
const pagoInscripcion = (plan = { pagos: 5, monto: 500 }) => plan.pagos === 1
  ? `recibimos el pago completo de tu curso, ${pesos(plan.monto)}`
  : `recibimos tu primer pago de ${pesos(plan.monto)}`;

// Cuántos parámetros usa cada plantilla (para armar el componente body de Meta)
const numVars = { pago: 5, inscripcion: 2, certificado: 3, transferencia: 8 };

// {{N}} genérico (antes solo soportaba {{1}}..{{3}}) para poder agregar la
// plantilla de "pago" sin tocar el reemplazo de las 4 plantillas existentes.
function fill(str, vars) {
  return str.replace(/\{\{(\d+)\}\}/g, (_, i) => vars[Number(i) - 1] ?? '');
}

// Devuelve el texto y asunto ya renderizados (correo / simulación / lo que se
// guarda en mensajes.contenido — el timeline de /admin siempre se ve en texto
// plano, nunca con el markup del HTML de abajo).
function render(tipo, vars) {
  // Una plantilla puede ser texto con {{N}} o una función (la de pago cambia por etapa).
  const armar = t => typeof t === 'function' ? t(vars) : fill(t || '', vars);
  return { asunto: armar(asunto[tipo]), cuerpo: armar(cuerpo[tipo]) };
}

// Devuelve los parámetros del body para la plantilla de Meta
function metaBodyParams(tipo, vars) {
  return vars.slice(0, numVars[tipo] || 0).map(v => ({ type: 'text', text: String(v ?? '') }));
}

/* ----------------------------- versión HTML ----------------------------- */
// Correo real que recibe la persona, con la guía de marca: fondo blanco,
// contenido separado por líneas finas, Poppins (con Segoe UI/Arial de respaldo
// en los clientes que no cargan fuentes web), un solo bloque con fondo (el
// tono suave del curso), sin emojis, y la franja de marca al pie. Todo con
// estilos en línea (inline) a propósito — los clientes de correo (Outlook
// sobre todo) ignoran o rompen <style> en el <head>, así que el único layout
// confiable es tabla + estilos inline. Los degradados llevan un color sólido
// de respaldo (bgcolor) para Outlook de escritorio, que no los dibuja.
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const montoFmt = n => Number(n).toLocaleString('en-US');

const p = (html, extra = '') =>
  `<p style="margin:0 0 16px;font-family:${FUENTE};font-size:15px;font-weight:400;line-height:1.65;color:${T.inkBody};${extra}">${html}</p>`;

// Botón "a prueba de balas" para correo: <a> con padding/color en línea, sin
// depender de CSS externo ni de <button> (muchos clientes lo ignoran). Píldora
// en brand-900, igual que el botón principal del sitio.
function boton(texto, href) {
  // <a style="display:inline-block"> dentro de un <div> a propósito — más
  // confiable entre clientes (Gmail, Apple Mail, Outlook) que una <table>
  // con el atributo align, que los motores modernos ignoran por obsoleto.
  return `<div style="margin:22px 0 2px"><a href="${esc(href)}" target="_blank" style="display:inline-block;padding:14px 30px;font-family:${FUENTE};font-size:15px;font-weight:600;color:#FFFFFF;background:${T.brand900};text-decoration:none;border-radius:999px">${esc(texto)}</a></div>`;
}

// Etiqueta en mayúsculas con el color del curso + título + línea de acento
// (56 x 3 px, del azul de marca al color del curso).
function encabezado({ etiqueta, titulo, curso }) {
  const c = colorCurso(curso);
  return `
    <p style="margin:0 0 10px;font-family:${FUENTE};font-size:11.5px;font-weight:600;letter-spacing:2.5px;text-transform:uppercase;color:${c.color}">${esc(etiqueta)}</p>
    <h1 style="margin:0;font-family:${FUENTE};font-size:25px;font-weight:600;line-height:1.3;color:${T.ink}">${esc(titulo)}</h1>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:16px 0 26px"><tr><td width="56" height="3" bgcolor="${T.brand500}" style="width:56px;height:3px;line-height:3px;font-size:0;background:${T.brand500};background-image:linear-gradient(90deg,${T.brand500},${c.color})">&nbsp;</td></tr></table>`;
}

// El único bloque con fondo del correo: tono suave del curso, radio 14.
const bloque = (curso, html) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:6px 0 24px"><tr><td bgcolor="${colorCurso(curso).tint}" style="background:${colorCurso(curso).tint};border-radius:14px;padding:24px 26px">${html}</td></tr></table>`;

// Etiqueta pequeña + dato (para montos, fechas y la CLABE dentro del bloque).
const dato = (etiqueta, valor, { tam = 20, mono = false, ultimo = false } = {}) => `
      <p style="margin:0 0 4px;font-family:${FUENTE};font-size:11px;font-weight:600;letter-spacing:2px;text-transform:uppercase;color:${T.muted}">${esc(etiqueta)}</p>
      <p style="margin:0 0 ${ultimo ? 0 : 18}px;font-family:${mono ? "Consolas,'Courier New',monospace" : FUENTE};font-size:${tam}px;font-weight:600;line-height:1.3;letter-spacing:${mono ? '.5px' : '0'};color:${T.ink}">${valor}</p>`;
const montoHtml = n => `$${esc(montoFmt(n))} <span style="font-size:14px;font-weight:400;color:${T.muted}">MXN</span>`;

function shell({ preheader = '', contenido }) {
  return `<!DOCTYPE html>
<html lang="es-MX">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>Querify Analytics Academy</title>
<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;600&display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background:${T.surface};font-family:${FUENTE}">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${T.surface}" style="background:${T.surface}">
    <tr><td align="center" style="padding:28px 16px 32px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px">
        <tr><td style="padding:0 4px 22px;border-bottom:1px solid ${T.hairline}">
          <a href="${SITIO}" target="_blank"><img src="${LOGO}" width="204" height="73" alt="Querify Analytics Academy" style="display:block;border:0;width:204px;height:auto;max-width:100%;margin-left:-12px"></a>
        </td></tr>
        <tr><td style="padding:34px 4px 14px">
          ${contenido}
        </td></tr>
        <tr><td style="padding:22px 4px 26px;border-top:1px solid ${T.hairline}">
          <p style="margin:0 0 6px;font-family:${FUENTE};font-size:13px;font-weight:600;color:${T.ink}">Querify Analytics Academy</p>
          <p style="margin:0 0 10px;font-family:${FUENTE};font-size:12.5px;font-weight:400;line-height:1.6;color:${T.muted}">Cursos en vivo de Excel, SQL Server, Power BI y Python.<br>Recibes este correo porque estás inscrito en uno de nuestros cursos. Si tienes cualquier duda, responde este correo.</p>
          <p style="margin:0;font-family:${FUENTE};font-size:12.5px;font-weight:400;color:${T.muted}"><a href="${SITIO}" target="_blank" style="color:${T.brand700};text-decoration:none">querifyanalytics.com</a> &nbsp;·&nbsp; <a href="https://instagram.com/querify_analytics" target="_blank" style="color:${T.brand700};text-decoration:none">@querify_analytics</a></p>
        </td></tr>
        <tr><td height="4" bgcolor="${T.brand900}" style="height:4px;line-height:4px;font-size:0;background:${T.brand900};background-image:linear-gradient(120deg,${T.brand900} 0%,${T.brand700} 60%,${T.brand500} 100%)">&nbsp;</td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

const contenidoHtml = {
  pago: (v) => `
    ${encabezado({ etiqueta: `Pago ${v[2]} de ${v[7] || 5} · ${v[1]}`, titulo: etapaPago(v).titulo, curso: v[1] })}
    ${p(`Hola ${esc(v[0])}, ${esc(fill(etapaPago(v).intro, v))}`)}
    ${bloque(v[1], `
      ${dato(etapaPago(v).fecha, esc(v[5]), { tam: 17 })}
      ${dato('Monto a pagar', montoHtml(v[3]), { tam: 26, ultimo: true })}
      ${boton('Pagar ahora', v[4])}`)}
    ${p(esc(cierrePago(v)), `font-size:14px;color:${T.muted};margin:0`)}`,

  inscripcion: (v) => `
    ${encabezado({ etiqueta: `Inscripción · ${v[1]}`, titulo: 'Tu lugar quedó apartado', curso: v[1] })}
    ${p(`¡Hola ${esc(v[0])}! Tu lugar en el curso de <b style="font-weight:600;color:${T.ink}">${esc(v[1])}</b> quedó apartado: ${esc(v[3] || pagoInscripcion())}.`)}
    ${p(esc(v[2] || textoInscripcion(false)))}
    ${p('Te damos la bienvenida a Querify Analytics Academy.', 'margin:0')}`,

  certificado: (v) => `
    ${encabezado({ etiqueta: `Certificado · ${v[1]}`, titulo: 'Tu certificado está listo', curso: v[1] })}
    ${p(`¡Hola ${esc(v[0])}! Terminaste el curso de <b style="font-weight:600;color:${T.ink}">${esc(v[1])}</b>. Felicidades, el esfuerzo valió la pena.`)}
    ${bloque(v[1], `
      ${dato('Certificado de competencias', esc(v[1]), { tam: 20, ultimo: true })}
      ${boton('Descargar certificado', v[2])}`)}
    ${p('Gracias por tomar el curso con Querify Analytics Academy, esperamos verte pronto en otro.', 'margin:0')}`,
};

// Agrupa la CLABE (3-3-11-1) para que se lea y se dicte fácil.
const clabeFmt = c => String(c ?? '').replace(/^(\d{3})(\d{3})(\d{11})(\d)$/, '$1 $2 $3 $4');
contenidoHtml.transferencia = (v) => `
    ${encabezado({ etiqueta: `Transferencia · ${v[1]}`, titulo: 'Datos para tu transferencia', curso: v[1] })}
    ${p(`Hola ${esc(v[0])}, aquí están los datos para tu transferencia del curso de <b style="font-weight:600;color:${T.ink}">${esc(v[1])}</b> (${esc(v[2])}):`)}
    ${bloque(v[1], `
      ${dato('Monto a transferir', montoHtml(v[3]), { tam: 26 })}
      ${dato('CLABE', esc(clabeFmt(v[4])), { tam: 20, mono: true })}
      ${dato('Banco', esc(v[5]), { tam: 15 })}
      ${dato('A nombre de', esc(v[6]), { tam: 15, ultimo: true })}`)}
    ${p(`Transfiere el monto exacto. En cuanto llegue, tu pago se registra solo. <b style="font-weight:600;color:${T.ink}">Esta CLABE es solo tuya:</b> guárdala para tus siguientes pagos.`, v[7] ? '' : 'margin:0')}
    ${v[7] ? boton('Ver instrucciones', v[7]) : ''}`;

// Devuelve el HTML completo listo para mandar (el que de verdad ve la persona).
function renderHtml(tipo, vars) {
  const { asunto: asuntoTxt } = render(tipo, vars);
  const gen = contenidoHtml[tipo];
  if (!gen) return null;
  return shell({ preheader: asuntoTxt, contenido: gen(vars) });
}

module.exports = { render, renderHtml, metaBodyParams, numVars, textoInscripcion, pagoInscripcion };
