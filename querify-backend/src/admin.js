// src/admin.js — panel de administración (login simple + vistas)
// Rediseño 15 oct 2026: antes era un panel de prospectos con tema oscuro
// genérico; ahora es la base de una plataforma de administración de la
// academia pensada mobile-first (se instalará como PWA en el celular —
// manifest.webmanifest abajo, service worker + push quedan pendientes como
// siguiente fase, ver ESTADO.md). Misma identidad visual que el sitio
// público anterior (tokens copiados de la antigua styles.css, retirada en el
// rediseño de marca de dic 2026; el panel aún no usa la paleta nueva).
const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { config, query } = require('./db');
const engine = require('./engine');
const certificados = require('./certificados');
const calendario = require('./calendario');
const providers = require('./providers');
const teams = require('./teams');
const planes = require('./planes');

// Estado del canal de Teams de un grupo (ver teams.js), para Cohortes y la
// página del grupo. Vacío si Teams no está activado o el grupo no tiene fecha.
function estadoTeams(c) {
  if (!teams.activo() || !c.fecha_inicio) return '';
  const p = (clase, texto) => `<p class="pill ${clase}" style="margin:10px 0 0;font-size:12.5px">${texto}</p>`;
  if (!c.teams_auto) return p('', 'Teams: canal manejado a mano (ya existía antes de automatizarlo).');
  if (c.teams_canal_id) return p('ok', `✓ Teams: canal <b>${esc(c.teams_canal_nombre)}</b> en ${esc(teams.nombreEquipo(c))}.`);
  if (c.teams_error) return p('bad', `✗ Teams: ${esc(c.teams_error)}`);
  const cuando = teams.momentoCanal(c).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Mexico_City' });
  return p('', `Teams: el canal <b>${esc(teams.nombreCanal(c))}</b> se crea el ${cuando} en ${esc(teams.nombreEquipo(c))}.`);
}

const router = express.Router();
const esc = s => (s ?? '').toString().replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// timeZone fijo a propósito: el servidor (Railway) corre en UTC, y sin esto se
// mostraba la hora del servidor en vez de la del negocio (Saltillo/CDMX, UTC-6
// todo el año desde que México eliminó el horario de verano en 2022 — no aplica
// el horario de la franja fronteriza aquí). No usar la zona del navegador porque
// esto se renderiza del lado del servidor, no llega a ejecutarse en el cliente.
const fmt = d => d ? new Date(d).toLocaleString('es-MX',
  { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/Mexico_City' }) : '—';
const fmtDia = d => d ? new Date(d).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

/* --------------------------------- iconos --------------------------------- */
// Mismo estilo que el sitio público: trazo (stroke), sin relleno, viewBox 24x24.
const ICO = {
  alumnos: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  cohortes: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
  recordatorios: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  errores: '<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  pagos: '<rect x="1" y="4" width="22" height="16" rx="2"/><path d="M1 10h22"/>',
  salir: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>',
  atras: '<path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/>',
  menu: '<path d="M3 6h18"/><path d="M3 12h18"/><path d="M3 18h18"/>',
  cerrar: '<path d="M18 6 6 18"/><path d="M6 6l12 12"/>',
  mas: '<path d="M12 5v14"/><path d="M5 12h14"/>',
  copiar: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  listo: '<path d="M20 6 9 17l-5-5"/>',
};
const svg = (nombre, size = 22) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${ICO[nombre]}</svg>`;

// Texto con un iconito al lado para copiarlo al portapapeles (lo maneja el
// script de [data-copiar] de la página que lo use).
const copiable = (texto, html = esc(texto)) =>
  `<span class="copiable"><span>${html}</span><button class="copiar" type="button" data-copiar="${esc(texto)}" aria-label="Copiar" title="Copiar">${svg('copiar', 16)}</button></span>`;

// Botón flotante (FAB) + hoja/modal que se desliza desde abajo — patrón
// reutilizable para "agregar algo" (alumno, cohorte...) sin ocupar espacio
// fijo en la pantalla con un formulario siempre visible. `autoOpen` lo abre
// solo al cargar (ej. cuando el intento anterior falló y hay un error que
// mostrar ahí mismo, no en la página de fondo).
// Con `boton` el disparador es un botón normal con ese texto (en vez del FAB),
// para acciones sobre algo que ya existe (ej. "Editar datos" del alumno).
function fabModal({ id, label, titulo, contenido, autoOpen = false, boton = null }) {
  return `
    ${boton ? `<button class="btn ghost" id="${id}Btn" type="button">${esc(boton)}</button>`
      : `<button class="fab" id="${id}Btn" aria-label="${esc(label)}" type="button">${svg('mas', 26)}</button>`}
    <div class="modal-overlay" id="${id}Overlay"></div>
    <div class="modal-sheet" id="${id}" aria-hidden="true">
      <div class="modal-head"><h3>${esc(titulo)}</h3><button class="iconbtn" id="${id}Close" type="button" aria-label="Cerrar">${svg('cerrar', 18)}</button></div>
      <div class="modal-body">${contenido}</div>
    </div>
    <script>
      (function(){
        var btn=document.getElementById('${id}Btn'), overlay=document.getElementById('${id}Overlay'),
            panel=document.getElementById('${id}'), close=document.getElementById('${id}Close');
        function abrir(){panel.classList.add('open');overlay.classList.add('open');panel.setAttribute('aria-hidden','false')}
        function cerrar(){panel.classList.remove('open');overlay.classList.remove('open');panel.setAttribute('aria-hidden','true')}
        btn.addEventListener('click', abrir);
        overlay.addEventListener('click', cerrar);
        close.addEventListener('click', cerrar);
        ${autoOpen ? 'abrir();' : ''}
      })();
    </script>`;
}

/* ------------------------------ layout ------------------------------ */
function layout(title, body, { chrome = true, section = '', back = null } = {}) {
  const banner = config.admin.passHash ? '' :
    `<div class="warn">⚠ Estás usando la contraseña de demo. Genera un hash con <code>npm run hash -- "tu-clave"</code> y ponlo en <code>ADMIN_PASS_HASH</code>.</div>`;
  const bannerPausa = config.automatizacionPausada
    ? `<div class="warn">⏸ Automatización pausada — no se mandan los recordatorios de pago. La confirmación de inscripción al pagar sí sigue activa. Quita <code>AUTOMATIZACION_PAUSADA</code> en Railway para reanudar.</div>` : '';

  // `chrome` apaga TODO (topbar + menú) — solo para /login. Cualquier otra
  // página autenticada siempre trae el topbar: el botón de "volver" (cuando
  // `back` aplica) es un atajo corto para una página de detalle, y el botón
  // de hamburguesa de la derecha siempre abre el menú lateral con las
  // secciones + salir — nunca se deja a nadie "atrapado" sin salida.
  // Menú lateral en vez de barra inferior a propósito (15 oct 2026, pedido
  // del usuario): dijo que así puede seguir agregando pantallas después sin
  // pelearse por espacio horizontal, cosa que una tabbar de iconos sí limita.
  const tabs = [
    { id: 'alumnos', href: '/admin/alumnos', label: 'Grupos', ico: 'alumnos' },
    { id: 'pagos', href: '/admin/pagos', label: 'Pagos', ico: 'pagos' },
    { id: 'cohortes', href: '/admin/cohortes', label: 'Cohortes', ico: 'cohortes' },
    { id: 'recordatorios', href: '/admin/recordatorios', label: 'Recordatorios', ico: 'recordatorios' },
    { id: 'errores', href: '/admin/errores', label: 'Errores', ico: 'errores' },
  ];

  const topbar = chrome ? `<header class="topbar">
      ${back ? `<a class="iconbtn" href="${back}" aria-label="Volver">${svg('atras', 20)}</a>`
        : `<span class="brand"><img src="/assets/img/querify-logo-completo.png" alt="Querify Analytics Academy"></span>`}
      <button class="iconbtn" id="menuBtn" aria-label="Abrir menú" aria-expanded="false" aria-controls="drawer" type="button">${svg('menu', 20)}</button>
    </header>` : '';

  const drawer = chrome ? `
    <div class="drawer-overlay" id="drawerOverlay"></div>
    <nav class="drawer" id="drawer" aria-hidden="true" aria-label="Menú principal">
      <div class="drawer-head">
        <span class="brand"><img src="/assets/img/querify-logo-completo.png" alt="Querify Analytics Academy"></span>
      </div>
      <div class="drawer-links">
        ${tabs.map(t => `<a href="${t.href}" class="drawer-link ${section === t.id ? 'active' : ''}">${svg(t.ico, 20)}<span>${t.label}</span></a>`).join('')}
      </div>
      <div class="drawer-sep"></div>
      <a href="/admin/logout" class="drawer-link drawer-logout">${svg('salir', 20)}<span>Salir</span></a>
    </nav>
    <script>
      (function(){
        var btn=document.getElementById('menuBtn'), overlay=document.getElementById('drawerOverlay'),
            panel=document.getElementById('drawer');
        if(!btn||!panel) return;
        function abrir(){panel.classList.add('open');overlay.classList.add('open');btn.setAttribute('aria-expanded','true');panel.setAttribute('aria-hidden','false')}
        function cerrar(){panel.classList.remove('open');overlay.classList.remove('open');btn.setAttribute('aria-expanded','false');panel.setAttribute('aria-hidden','true')}
        btn.addEventListener('click', abrir);
        overlay.addEventListener('click', cerrar);
      })();
    </script>` : '';

  return `<!DOCTYPE html><html lang="es-MX"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)} — Querify Admin</title>
<meta name="theme-color" content="#2563EB">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="Querify Admin">
<link rel="manifest" href="/admin/manifest.webmanifest">
<link rel="apple-touch-icon" href="/assets/img/querify-logo-apple-touch-icon.png">
<link rel="icon" type="image/png" href="/assets/img/querify-logo.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
  :root{
    --ink:#0F1E33;--bg:#F6F9FD;--surface:#FFFFFF;--surface-2:#EEF3FB;
    --line:#E1E9F4;--line-2:#CFDBEC;--text:#12233D;--muted:#51617C;--muted-2:#7A88A0;
    --accent:#3B82F6;--accent-strong:#2563EB;--accent-ink:#1D4ED8;--accent-soft:#E8F0FE;--accent-line:#C9DCFB;
    --on-accent:#FFFFFF;--ok:#16A34A;--ok-soft:#E7F7ED;--ok-line:#BBEBCB;--ok-ink:#166534;
    --warn-soft:#FEF3E0;--warn-line:#F7DCA6;--warn-ink:#92400E;
    --bad:#DC2626;--bad-soft:#FDEAEA;--bad-line:#F5C2C2;--bad-ink:#991B1B;
    --font:'Poppins',system-ui,-apple-system,sans-serif;
    --r-sm:9px;--r-md:13px;--r-lg:18px;
    --shadow-sm:0 1px 2px rgba(18,35,61,.05);--shadow-md:0 8px 20px rgba(18,35,61,.08);
    --drawer-w:280px;
  }
  *,*::before,*::after{box-sizing:border-box;min-width:0}
  html{-webkit-text-size-adjust:100%}
  body{margin:0;font-family:var(--font);background:var(--bg);color:var(--text);font-size:15px;-webkit-font-smoothing:antialiased;
    overflow-wrap:anywhere;overflow-x:hidden}
  a{color:var(--accent-ink);text-decoration:none}
  a:hover{text-decoration:underline}
  img{max-width:100%}

  .topbar{display:flex;align-items:center;justify-content:space-between;gap:10px;
    background:var(--surface);border-bottom:1px solid var(--line);
    padding:calc(12px + env(safe-area-inset-top,0px)) 16px 12px;position:sticky;top:0;z-index:10}
  .topbar .brand{display:flex;align-items:center}
  .topbar .brand img{height:34px;width:auto;display:block}
  .iconbtn{display:flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:999px;
    color:var(--muted);border:1.5px solid var(--line-2);flex:0 0 auto;background:none;cursor:pointer;padding:0;font-family:inherit}
  .iconbtn:hover{background:var(--surface-2);text-decoration:none;color:var(--text)}
  .iconbtn svg{stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}

  /* Menú lateral (hamburguesa) — reemplaza la barra inferior de pestañas:
     deja espacio para ir agregando más pantallas sin pelear por ancho. */
  .drawer-overlay{position:fixed;inset:0;background:rgba(15,30,51,.35);opacity:0;visibility:hidden;
    transition:opacity .2s ease;z-index:20}
  .drawer-overlay.open{opacity:1;visibility:visible}
  .drawer{position:fixed;top:0;bottom:0;left:0;width:min(var(--drawer-w),82vw);background:var(--surface);
    z-index:21;transform:translateX(-100%);transition:transform .22s ease;display:flex;flex-direction:column;
    box-shadow:var(--shadow-md);padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}
  .drawer.open{transform:translateX(0)}
  .drawer-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 14px 14px 18px;border-bottom:1px solid var(--line)}
  .drawer-head .brand{display:flex;align-items:center}
  .drawer-head .brand img{height:30px;width:auto;display:block}
  .drawer-links{display:flex;flex-direction:column;padding:10px}
  .drawer-link{display:flex;align-items:center;gap:13px;padding:12px 12px;border-radius:var(--r-sm);
    color:var(--muted);font-size:14.5px;font-weight:600}
  .drawer-link svg{stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:0 0 auto}
  .drawer-link:hover{background:var(--surface-2);text-decoration:none}
  .drawer-link.active{color:var(--accent-strong);background:var(--accent-soft)}
  .drawer-sep{height:1px;background:var(--line);margin:4px 14px}
  .drawer-logout{margin:6px 10px 14px}

  .wrap{max-width:720px;margin:0 auto;padding:18px 16px 24px}
  h1{font-size:21px;margin:0 0 4px;color:var(--ink);letter-spacing:-.01em;font-weight:700}
  h2{font-size:15.5px;margin:26px 0 10px;color:var(--ink);font-weight:700}
  h2:first-child{margin-top:0}
  .sub{color:var(--muted);margin:0 0 16px;font-size:13.5px;line-height:1.5}
  .warn{background:var(--warn-soft);color:var(--warn-ink);border:1px solid var(--warn-line);padding:10px 14px;border-radius:var(--r-sm);margin:0 0 14px;font-size:12.5px;line-height:1.5}
  code{background:var(--surface-2);padding:1px 6px;border-radius:5px;font-size:.9em}

  .card{background:var(--surface);border:1px solid var(--line);border-radius:var(--r-lg);padding:16px 18px;margin-bottom:12px;box-shadow:var(--shadow-sm);overflow:hidden}
  .empty{color:var(--muted);padding:34px 20px;text-align:center;font-size:13.5px;background:var(--surface);border:1px dashed var(--line-2);border-radius:var(--r-lg)}

  /* Listas de tarjetas (en vez de tablas) — pensadas para dedo, no para mouse */
  .list{display:flex;flex-direction:column;gap:9px;margin:0 0 16px}
  .list-item{display:block;background:var(--surface);border:1px solid var(--line);border-radius:var(--r-lg);
    padding:13px 16px;box-shadow:var(--shadow-sm);color:inherit}
  a.list-item:hover{border-color:var(--accent-line);text-decoration:none}
  .li-top{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}
  .li-title{font-weight:600;color:var(--ink);font-size:14.5px}
  .li-meta{color:var(--muted);font-size:12.5px;margin-top:3px;line-height:1.5}
  .li-right{text-align:right;flex:0 0 auto;font-size:12.5px;color:var(--muted)}

  .tag{display:inline-block;font-size:11px;padding:3px 9px;border-radius:999px;border:1px solid var(--line);color:var(--muted);font-weight:600;white-space:nowrap}
  .tag.ok{color:var(--ok-ink);border-color:var(--ok-line);background:var(--ok-soft)}
  .tag.bad{color:var(--bad-ink);border-color:var(--bad-line);background:var(--bad-soft)}
  .tag.whatsapp{color:var(--ok-ink);border-color:var(--ok-line);background:var(--ok-soft)}
  .tag.correo{color:var(--accent-ink);border-color:var(--accent-line);background:var(--accent-soft)}
  .pill{font-size:12.5px;color:var(--muted);margin:0 0 10px}
  .pill.ok{color:var(--ok-ink);font-weight:600}
  .pill.bad{color:var(--bad-ink);font-weight:600}

  .filters{display:flex;gap:9px;flex-wrap:wrap;margin:0 0 16px}
  .field{margin:0 0 14px}
  .field label{display:block;font-size:12.5px;font-weight:600;color:var(--muted);margin:0 0 6px}
  select,input[type=date],input[type=text],input[type=number],input[type=password],input[type=email],input[type=tel],textarea{
    background:var(--surface);color:var(--text);border:1.5px solid var(--line-2);border-radius:var(--r-sm);
    padding:11px 13px;font-size:14.5px;font-family:inherit;width:100%;max-width:100%;box-sizing:border-box}
  /* input[type=date] en Safari/iOS puede insistir en un ancho mínimo propio y
     salirse de su contenedor pase lo que diga width:100% — esto fuerza que al
     menos no se salga visualmente de la tarjeta blanca (ver ESTADO.md, 15 oct 2026). */
  input[type=date]{min-width:0;text-align:left}
  /* Safari centra el valor del input de fecha por dentro de un pseudo-elemento
     propio (::-webkit-date-and-time-value), que ignora el text-align normal
     del input — hace falta apuntarle directo para que quede a la izquierda
     igual que los demás campos (ver ESTADO.md, 15 oct 2026). */
  input[type=date]::-webkit-date-and-time-value{text-align:left}
  select:focus,input:focus,textarea:focus{outline:none;border-color:var(--accent)}
  textarea{resize:vertical}

  .btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;background:var(--accent-strong);color:var(--on-accent);
    font-weight:600;border:none;border-radius:999px;padding:12px 22px;cursor:pointer;font-size:14.5px;font-family:inherit;
    transition:transform .1s ease, filter .15s ease;white-space:nowrap}
  .btn:active{transform:translateY(1px)}
  .btn:hover{filter:brightness(1.08);text-decoration:none}
  .btn.ghost{background:transparent;color:var(--text);border:1.5px solid var(--line-2)}
  .btn.ghost:hover{background:var(--surface-2);filter:none}
  .btn.danger{background:var(--bad-soft);color:var(--bad-ink);border:1.5px solid var(--bad-line)}
  .btn.danger:hover{filter:none;background:#FBDADA}
  .btn.block{width:100%}

  .kv{display:grid;grid-template-columns:120px 1fr;gap:9px 12px;font-size:14px}
  .kv .k{color:var(--muted);font-size:12.5px;font-weight:600;padding-top:2px}
  .copiable{display:inline-flex;align-items:center;gap:4px;max-width:100%;vertical-align:middle}
  .copiable > span{overflow-wrap:anywhere}
  .copiar{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;padding:0;
    border:0;border-radius:999px;background:none;color:var(--muted);cursor:pointer}
  .copiar:hover{background:var(--surface-2);color:var(--text)}
  .copiar svg{stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
  .copiar.hecho{color:var(--ok, #15803d)}
  .st{font-size:11px;padding:2px 8px;border-radius:999px;font-weight:600;white-space:nowrap}
  .st.enviado{color:var(--ok-ink);background:var(--ok-soft)}
  .st.simulado{color:var(--warn-ink);background:var(--warn-soft)}
  .st.fallido{color:var(--bad-ink);background:var(--bad-soft)}
  .st.recibido{color:var(--accent-ink);background:var(--accent-soft)}
  .st.nota{color:var(--muted);background:var(--surface-2)}
  .actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:12px}

  /* Centrado real con flex + dvh (en vez de un margin-top en vh fijo) para que
     quede bien en cualquier alto de pantalla, no solo en el que se probó. */
  body:has(.login-wrap){display:flex;min-height:100dvh}
  body:has(.login-wrap) .wrap{display:flex;align-items:center;width:100%;padding-top:24px;padding-bottom:24px}
  .login-wrap{max-width:360px;width:100%;margin:0 auto;padding:0 20px}
  .login-wrap .logo{display:block;margin:0 auto 20px;height:60px;width:auto}
  .login-wrap h1{text-align:center}
  .login-wrap .sub{text-align:center}
  .err{color:var(--bad);font-size:13.5px;margin-top:10px}

  .grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
  @media(max-width:600px){.grid2{grid-template-columns:1fr}}

  /* Botón flotante + hoja modal — para formularios de "agregar algo" que no
     necesitan estar siempre visibles ocupando la pantalla (alumno, cohorte). */
  .fab{position:fixed;right:20px;bottom:calc(20px + env(safe-area-inset-bottom,0px));width:56px;height:56px;
    border-radius:50%;background:var(--accent-strong);color:var(--on-accent);border:none;cursor:pointer;
    display:flex;align-items:center;justify-content:center;box-shadow:var(--shadow-md);z-index:15}
  .fab:hover{filter:brightness(1.08)}
  .fab:active{transform:translateY(1px)}
  .fab svg{stroke:currentColor;fill:none;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
  .modal-overlay{position:fixed;inset:0;background:rgba(15,30,51,.35);opacity:0;visibility:hidden;
    transition:opacity .2s ease;z-index:30}
  .modal-overlay.open{opacity:1;visibility:visible}
  .modal-sheet{position:fixed;left:0;right:0;bottom:0;max-height:88vh;overflow-y:auto;background:var(--surface);
    border-radius:18px 18px 0 0;box-shadow:var(--shadow-md);z-index:31;transform:translateY(100%);
    transition:transform .22s ease;padding-bottom:env(safe-area-inset-bottom,0px)}
  .modal-sheet.open{transform:translateY(0)}
  .modal-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:16px 10px 10px 20px;
    position:sticky;top:0;background:var(--surface);border-bottom:1px solid var(--line)}
  .modal-head h3{margin:0;font-size:16px;color:var(--ink)}
  .modal-body{padding:16px 20px 22px}
  .backlink{display:inline-flex;align-items:center;gap:4px;margin-bottom:14px;color:var(--muted);font-size:13.5px;font-weight:600}

  .table-wrap{overflow-x:auto;background:var(--surface);border:1px solid var(--line);border-radius:var(--r-lg);margin-bottom:16px;-webkit-overflow-scrolling:touch}
  table{width:100%;border-collapse:collapse}
  th,td{text-align:left;padding:10px 13px;border-bottom:1px solid var(--line);font-size:13.5px;vertical-align:top;white-space:nowrap}
  th{color:var(--muted);font-weight:600;font-size:11px;text-transform:uppercase;letter-spacing:.03em;background:var(--surface-2)}
  tr:last-child td{border-bottom:none}

  /* Plan de pagos del alumno: lista tipo "stepper", no tabla */
  .pagos{display:flex;flex-direction:column;gap:8px;margin:0 0 16px}
  .pago-row{display:flex;align-items:center;gap:12px;background:var(--surface);border:1px solid var(--line);
    border-radius:var(--r-md);padding:12px 14px;box-shadow:var(--shadow-sm)}
  .pago-num{flex:0 0 auto;width:30px;height:30px;border-radius:50%;background:var(--surface-2);color:var(--muted);
    display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px}
  .pago-row.pagado .pago-num{background:var(--ok-soft);color:var(--ok-ink)}
  .pago-row.vencido .pago-num{background:var(--bad-soft);color:var(--bad-ink)}
  .pago-info{flex:1 1 auto;min-width:0}
  .pago-info .monto{font-weight:600;color:var(--ink);font-size:14px}
  .pago-info .venc{color:var(--muted);font-size:12.5px;margin-top:1px}
  .pago-right{flex:0 0 auto;text-align:right}
</style></head><body>${topbar}<div class="wrap">${banner}${bannerPausa}${body}</div>${drawer}</body></html>`;
}

// Manifest de la PWA — instalable desde el celular ("Agregar a pantalla de
// inicio"). El service worker + push de verdad quedan pendientes (próxima
// fase, ver ESTADO.md); esto solo deja la base de instalabilidad lista.
router.get('/manifest.webmanifest', (req, res) => {
  res.json({
    name: 'Querify Analytics — Admin',
    short_name: 'Querify Admin',
    start_url: '/admin/alumnos',
    scope: '/admin',
    display: 'standalone',
    background_color: '#F6F9FD',
    theme_color: '#2563EB',
    icons: [{ src: '/assets/img/querify-logo.png', sizes: '1254x1254', type: 'image/png', purpose: 'any' }],
  });
});

/* ------------------------------ auth ------------------------------ */
function requireAuth(req, res, next) {
  if (req.session?.admin) return next();
  return res.redirect('/admin/login');
}

router.get('/login', (req, res) => {
  res.send(layout('Entrar', `<div class="login-wrap">
    <img class="logo" src="/assets/img/querify-logo-completo.png" alt="Querify Analytics Academy">
    <h1>Panel de administración</h1><p class="sub">Ingresa para administrar la academia.</p>
    <div class="card">
      <form method="post" action="/admin/login">
        <div class="field"><label>Usuario</label><input type="text" name="user" autocomplete="username" autofocus></div>
        <div class="field" style="margin-bottom:6px"><label>Contraseña</label><input type="password" name="password" autocomplete="current-password"></div>
        ${req.query.e ? '<p class="err">Usuario o contraseña incorrectos.</p>' : ''}
        <button class="btn block" type="submit" style="margin-top:10px">Entrar</button>
      </form>
    </div></div>`, { chrome: false }));
});

router.post('/login', async (req, res) => {
  const { user, password } = req.body || {};
  let ok = false;
  if (config.admin.passHash) {
    ok = user === config.admin.user && await bcrypt.compare(password || '', config.admin.passHash);
  } else {
    ok = user === config.admin.user && password === 'querify'; // fallback SOLO si no hay hash configurado
  }
  if (!ok) return res.redirect('/admin/login?e=1');
  req.session.admin = { user };
  res.redirect('/admin/alumnos');
});

router.get('/logout', (req, res) => { req.session.destroy(() => res.redirect('/admin/login')); });

// La raíz del panel lleva a Grupos (antes era la lista de prospectos,
// retirada junto con la tabla el 29 oct 2026).
router.get('/', requireAuth, (req, res) => res.redirect('/admin/alumnos'));

/* ------------------------------ errores de envío ------------------------------ */
router.get('/errores', requireAuth, async (req, res) => {
  const { rows } = await query(
    `SELECT m.*, a.nombre
     FROM mensajes m
     JOIN alumnos a ON a.id = m.alumno_id
     WHERE m.estado = 'fallido' ORDER BY m.created_at DESC`);
  const lista = rows.length ? `<div class="list">${rows.map(m => `
    <a class="list-item" href="/admin/alumno/${m.alumno_id}">
      <div class="li-top">
        <div><div class="li-title">${esc(m.nombre)}</div>
          <div class="li-meta">${esc(m.tipo)} · ${esc(m.canal)}</div>
          <div class="li-meta" style="color:var(--bad-ink)">⚠ ${esc(m.error || '')}</div>
        </div>
        <div class="li-right">${fmt(m.created_at)}</div>
      </div>
    </a>`).join('')}</div>`
    : '<div class="empty">Sin errores de envío. 🎉</div>';
  res.send(layout('Errores de envío', `<h1>Errores de envío</h1>${lista}`, { section: 'errores' }));
});

/* ------------------------------ cohortes ------------------------------ */
// Reemplaza a la antigua vista de "fechas de inicio": además de la fecha,
// aquí se administra el cupo por cohorte (10 alumnos por default) y se dan
// de alta nuevas generaciones cuando una cohorte se llena o termina.
const label = m => m === 'entre_semana' ? 'Entre semana' : 'Sabatino';

// Aviso de cómo va el calendario de Outlook (Cohortes y Recordatorios).
async function avisoCalendario() {
  const e = await calendario.estado();
  if (!e.buzones.length) return `<p class="pill" style="margin:0 0 14px">📅 Calendario de Outlook sin configurar (falta <code>CALENDARIO_BUZONES</code>).</p>`;
  const quien = e.simulado ? 'modo simulación' : e.buzones.map(b => esc(b.split('@')[0].replace(/_/g, ' '))).join(' y ');
  if (e.ultimoError && e.pendientes) return `<p class="pill bad" style="margin:0 0 14px">⚠ No se pudo actualizar Outlook (${esc(e.ultimoError.mensaje)}). Se reintenta cada hora.</p>`;
  if (e.pendientes) return `<p class="pill" style="margin:0 0 14px">📅 Actualizando los calendarios de Outlook (${quien})…</p>`;
  return `<p class="pill ok" style="margin:0 0 14px">📅 Recordatorios al día en Outlook (${quien}).</p>`;
}

// Aviso de la conexión de Teams (ver teams.js: los alumnos se agregan
// actuando como la cuenta conectada aquí).
async function avisoTeams(req) {
  if (!teams.activo()) return '';
  const c = await teams.conexion();
  const pill = (clase, texto, boton) => `<div class="pill ${clase}" style="margin:0 0 14px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
    <span>${texto}</span><a class="btn ${clase === 'ok' ? 'ghost' : ''} sm" href="/admin/teams/conectar" style="padding:7px 13px;font-size:12.5px">${boton}</a></div>`;
  const recien = req.query.teams_conectado ? `<p class="pill ok" style="margin:0 0 10px">✓ Teams conectado.</p>` : '';
  const fallo = req.query.teams_error ? `<p class="pill bad" style="margin:0 0 10px">✗ ${esc(req.query.teams_error)}</p>` : '';
  if (c.conectado) return recien + pill('ok', `👥 Teams conectado como ${esc(c.usuario)}: los alumnos se agregan solos a su canal.`, 'Reconectar');
  if (c.error) return fallo + pill('bad', `⚠ Se perdió la conexión con Teams y los alumnos no se están agregando.`, 'Conectar Teams');
  return fallo + pill('bad', `👥 Falta conectar Teams para que los alumnos se agreguen solos a su canal.`, 'Conectar Teams');
}

// "Conectar Teams": inicio de sesión de Microsoft y regreso con el código.
const redirectTeams = req => `${req.protocol}://${req.get('host')}/admin/teams/callback`;
router.get('/teams/conectar', requireAuth, (req, res) => {
  req.session.teamsState = crypto.randomBytes(16).toString('hex');
  res.redirect(teams.urlConectar({ redirectUri: redirectTeams(req), state: req.session.teamsState }));
});
router.get('/teams/callback', requireAuth, async (req, res) => {
  const volver = q => res.redirect(`/admin/cohortes?${q}`);
  const { code, state, error_description: errorMs } = req.query;
  if (errorMs) return volver(`teams_error=${encodeURIComponent(`Microsoft: ${String(errorMs).split('\r\n')[0]}`)}`);
  if (!code || !state || state !== req.session.teamsState) return volver(`teams_error=${encodeURIComponent('La conexión expiró, inténtalo de nuevo.')}`);
  delete req.session.teamsState;
  const r = await teams.conectar({ code, redirectUri: redirectTeams(req) });
  if (!r.ok) return volver(`teams_error=${encodeURIComponent(`No se pudo conectar: ${r.error}`)}`);
  teams.sincronizarLuego();
  volver('teams_conectado=1');
});

router.get('/cohortes', requireAuth, async (req, res) => {
  const { rows } = await query(`SELECT * FROM cohortes ORDER BY curso, fecha_inicio NULLS LAST, modalidad, dias`);
  const cursos = ['Excel', 'SQL Server', 'Power BI', 'Python'];
  const iso = d => calendario.ymd(d) || '';

  const tarjetas = rows.map(r => {
    const codigo = calendario.codigoGrupo(r);
    return `
    <div class="card" style="margin-bottom:10px">
      <div class="li-top" style="margin-bottom:12px">
        <div class="li-title">${codigo ? esc(codigo) : `${esc(r.curso)} <span class="pill" style="margin:0">· ${label(r.modalidad)}</span>`}
          ${codigo ? `<div class="li-meta">${esc(r.curso)} · ${label(r.modalidad)}</div>` : ''}</div>
        <span class="tag ${r.lugares_ocupados >= r.cupo_maximo ? 'bad' : 'ok'}">${r.lugares_ocupados} / ${r.cupo_maximo} ocupados</span>
      </div>
      <div class="grid2">
        <div class="field" style="margin-bottom:10px"><label>Fecha de inicio</label>
          <input type="date" name="fecha_${r.id}" value="${iso(r.fecha_inicio)}"></div>
        <div class="field" style="margin-bottom:10px"><label>Último día</label>
          <input type="date" name="fin_${r.id}" value="${iso(r.fecha_fin)}"></div>
        <div class="field" style="margin-bottom:0"><label>Días</label>
          ${r.modalidad === 'sabatino'
            ? `<input type="text" value="SAB" disabled>`
            : `<select name="dias_${r.id}">${['LM', 'MJ'].map(d => `<option value="${d}"${(r.dias || calendario.diasPorDefecto(r.curso, r.modalidad)) === d ? ' selected' : ''}>${d}</option>`).join('')}</select>`}</div>
        <div class="field" style="margin-bottom:0"><label>Cupo máximo</label>
          <input type="text" inputmode="numeric" name="cupo_${r.id}" value="${r.cupo_maximo}"></div>
      </div>
      <div class="li-meta" style="margin-top:10px">Plan: ${planes.planesDe(r).map(k => esc(planes.plan(k).nombre)).join(' o ')} · ${planes.semanasDe(r)} semanas</div>
      ${estadoTeams(r)}
      <a href="/admin/grupo/${r.id}" style="display:inline-block;margin-top:12px;font-size:13px;font-weight:600">Ver alumnos de este grupo →</a>
    </div>`;
  }).join('');

  const aviso = req.query.error ? `<p class="pill bad" style="margin-top:10px;text-align:center">✗ ${esc(req.query.error)}</p>`
    : req.query.ok ? '<p class="pill ok" style="margin-top:10px;text-align:center">✓ Guardado</p>' : '';

  res.send(layout('Cohortes', `
    <h1>Cohortes</h1>
    <p class="sub">Si cambias la fecha de inicio, el último día se recorre igual, los pagos pendientes de sus alumnos se recalculan y sus recordatorios se mueven en Outlook. El último día se calcula solo a 8 semanas (10 en los grupos de 2026, que siguen con el plan de 5 pagos); cámbialo si hay días festivos.</p>
    ${await avisoCalendario()}
    ${await avisoTeams(req)}
    <form method="post" action="/admin/cohortes">
      ${tarjetas}
      <div style="margin:4px 0 24px">
        <button class="btn block" type="submit">Guardar cambios</button>
        ${aviso}
      </div>
    </form>
    ${fabModal({
      id: 'nuevaCohorte', label: 'Nueva cohorte', titulo: 'Nueva cohorte',
      contenido: `
        <form method="post" action="/admin/cohortes/nueva">
          <div class="field"><label>Curso</label>
            <select name="curso">${cursos.map(c => `<option value="${c}">${c}</option>`).join('')}</select></div>
          <div class="field"><label>Modalidad</label>
            <select name="modalidad" id="nc-modalidad"><option value="entre_semana">Entre semana</option><option value="sabatino">Sabatino</option></select></div>
          <div class="field" id="nc-dias"><label>Días</label>
            <select name="dias"><option value="">Los de siempre del curso</option><option value="LM">LM</option><option value="MJ">MJ</option></select></div>
          <div class="field"><label>Fecha de inicio</label><input type="date" name="fecha_inicio" required></div>
          <div class="field"><label>Último día <span style="font-weight:400;color:var(--muted)">(opcional, por defecto 8 semanas)</span></label><input type="date" name="fecha_fin"></div>
          <div class="field"><label>Cupo</label><input type="text" inputmode="numeric" name="cupo_maximo" placeholder="Cupo" value="10"></div>
          <button class="btn block" type="submit">Agregar cohorte</button>
        </form>
        <script>
          (function () {
            var m = document.getElementById('nc-modalidad'), d = document.getElementById('nc-dias');
            m.addEventListener('change', function () { d.style.display = m.value === 'sabatino' ? 'none' : ''; });
          })();
        </script>`,
    })}`, { section: 'cohortes' }));
});

router.post('/cohortes', requireAuth, async (req, res) => {
  // Junta los campos por grupo (fecha_7, fin_7, dias_7, cupo_7 → grupo 7).
  const grupos = {};
  for (const [key, val] of Object.entries(req.body || {})) {
    const m = key.match(/^(fecha|fin|dias|cupo)_(\d+)$/);
    if (m) (grupos[m[2]] ||= {})[m[1]] = String(val).trim();
  }
  const errores = [];
  for (const [id, g] of Object.entries(grupos)) {
    const r = await engine.actualizarCohorte(Number(id), {
      fechaInicio: g.fecha, fechaFin: g.fin, dias: g.dias,
      cupo: g.cupo !== undefined ? parseInt(g.cupo, 10) : undefined,
    });
    if (!r.ok) errores.push(r.error);
  }
  res.redirect(errores.length ? `/admin/cohortes?error=${encodeURIComponent(errores.join(' '))}` : '/admin/cohortes?ok=1');
});

router.post('/cohortes/nueva', requireAuth, async (req, res) => {
  const { curso, modalidad, dias, fecha_inicio, fecha_fin, cupo_maximo } = req.body || {};
  if (!curso || !modalidad || !fecha_inicio) return res.redirect('/admin/cohortes');
  const r = await engine.crearCohorte({
    curso, modalidad, dias, fechaInicio: fecha_inicio, fechaFin: fecha_fin || null,
    cupo: parseInt(cupo_maximo, 10) || 10,
  });
  res.redirect(r.ok ? '/admin/cohortes?ok=1' : `/admin/cohortes?error=${encodeURIComponent(r.error)}`);
});

/* ------------------------------ recordatorios ------------------------------
   Una sola lista para todos los grupos (ver calendario.js). Los días se
   cuentan desde el inicio del curso (negativos = antes) o desde el último
   día. Guardar vuelve a sincronizar todos los grupos en Outlook. */
const cuandoTexto = r => {
  const ref = r.ancla === 'fin' ? 'último día' : 'inicio';
  if (r.dia_hasta != null && r.dia_hasta !== r.dia_desde) return `Del día ${r.dia_desde} al ${r.dia_hasta}, contando desde el ${ref}`;
  const n = r.dia_desde;
  if (n === 0) return `El mismo día del ${ref}`;
  return `${Math.abs(n)} día${Math.abs(n) === 1 ? '' : 's'} ${n < 0 ? 'antes' : 'después'} del ${ref}`;
};

router.get('/recordatorios', requireAuth, async (req, res) => {
  const recs = (await query(`SELECT * FROM recordatorios ORDER BY (ancla = 'fin'), dia_desde, orden, id`)).rows;
  // Ejemplo con el próximo grupo, para ver en qué fechas caería cada uno.
  const ejemplo = (await query(
    `SELECT * FROM cohortes WHERE fecha_inicio >= CURRENT_DATE ORDER BY fecha_inicio, id LIMIT 1`)).rows[0];
  const fmtCorto = f => new Date(`${f}T12:00:00Z`).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const fechasEj = r => {
    if (!ejemplo) return '';
    const [a, b] = calendario.fechasDe(ejemplo, r);
    return `<div class="li-meta" style="margin-top:6px">En ${esc(calendario.codigoGrupo(ejemplo))}: ${fmtCorto(a)}${b ? ` – ${fmtCorto(b)}` : ''}</div>`;
  };
  const selAlcance = (name, val) => `<select name="${name}">
      <option value="grupo"${val !== 'general' ? ' selected' : ''}>Cada grupo (uno por grupo)</option>
      <option value="general"${val === 'general' ? ' selected' : ''}>General (uno solo si coinciden)</option></select>`;
  // Esquema de pagos de los grupos a los que aplica (ver planes.js): las
  // fechas límite "/5" son de los grupos de 2026 y las "/4" de los de 2027.
  const selPlan = (name, val) => `<select name="${name}">
      <option value=""${!val ? ' selected' : ''}>Todos los grupos</option>
      <option value="anterior"${val === 'anterior' ? ' selected' : ''}>Solo grupos de 2026 (plan de 5 pagos)</option>
      <option value="nuevo"${val === 'nuevo' ? ' selected' : ''}>Solo grupos desde 2027 (4 pagos o pago único)</option></select>`;
  const selAncla = (name, val) => `<select name="${name}">
      <option value="inicio"${val !== 'fin' ? ' selected' : ''}>Inicio del curso</option>
      <option value="fin"${val === 'fin' ? ' selected' : ''}>Último día del curso</option></select>`;

  const tarjetas = recs.map(r => `
    <div class="card" style="margin-bottom:10px">
      <div class="field" style="margin-bottom:10px"><label>Recordatorio</label>
        <input type="text" name="titulo_${r.id}" value="${esc(r.titulo)}" required></div>
      <div class="field" style="margin-bottom:10px"><label>Aplica a</label>${selAlcance(`alcance_${r.id}`, r.alcance)}</div>
      <div class="field" style="margin-bottom:10px"><label>Grupos</label>${selPlan(`plan_${r.id}`, r.plan_pagos)}</div>
      <div class="grid2">
        <div class="field" style="margin-bottom:10px"><label>Contar desde</label>${selAncla(`ancla_${r.id}`, r.ancla)}</div>
        <div class="field" style="margin-bottom:10px"><label>Día</label>
          <input type="number" name="desde_${r.id}" value="${r.dia_desde}" required></div>
        <div class="field" style="margin-bottom:10px"><label>Hasta el día <span style="font-weight:400;color:var(--muted)">(opcional)</span></label>
          <input type="number" name="hasta_${r.id}" value="${r.dia_hasta ?? ''}"></div>
      </div>
      <div class="field" style="margin-bottom:6px"><label>Notas <span style="font-weight:400;color:var(--muted)">(opcional)</span></label>
        <textarea name="notas_${r.id}" rows="2">${esc(r.notas || '')}</textarea></div>
      <label style="display:flex;align-items:center;gap:8px;margin:0 0 8px;font-size:13.5px">
        <input type="checkbox" name="solo_${r.id}"${r.solo_con_alumnos ? ' checked' : ''}> Solo en grupos con alumnos</label>
      <div class="li-meta">${esc(cuandoTexto(r))}</div>
      ${fechasEj(r)}
      <label style="display:flex;align-items:center;gap:8px;margin-top:10px;font-size:13.5px;color:var(--bad-ink)">
        <input type="checkbox" name="borrar_${r.id}"> Quitar este recordatorio</label>
    </div>`).join('');

  const aviso = req.query.ok ? '<p class="pill ok" style="margin-top:10px;text-align:center">✓ Guardado. Los calendarios se están actualizando.</p>' : '';
  res.send(layout('Recordatorios', `
    <h1>Recordatorios</h1>
    <p class="sub">Los mismos para todos los grupos. Se crean en Outlook con el nombre del grupo (ej. EXCEL-SAB-1026), a las ${esc(config.calendario.hora)}. Los "generales" salen una sola vez cuando varios grupos caen en la misma fecha ("Grupos del 31 oct · …"). El día 0 es el inicio del curso (o el último día); los negativos son días antes. Con "Hasta el día" se vuelve un evento de varios días, con aviso a las ${esc(config.calendario.hora)} del día anterior.</p>
    ${await avisoCalendario()}
    <form method="post" action="/admin/recordatorios">
      ${tarjetas || '<div class="empty">Sin recordatorios.</div>'}
      <div style="margin:4px 0 24px">
        <button class="btn block" type="submit">Guardar cambios</button>
        ${aviso}
      </div>
    </form>
    ${fabModal({
      id: 'nuevoRecordatorio', label: 'Nuevo recordatorio', titulo: 'Nuevo recordatorio',
      contenido: `
        <form method="post" action="/admin/recordatorios/nuevo">
          <div class="field"><label>Recordatorio</label><input type="text" name="titulo" required></div>
          <div class="field"><label>Aplica a</label>${selAlcance('alcance', 'grupo')}</div>
          <div class="field"><label>Grupos</label>${selPlan('plan', '')}</div>
          <div class="field"><label>Contar desde</label>${selAncla('ancla', 'inicio')}</div>
          <div class="grid2">
            <div class="field"><label>Día</label><input type="number" name="desde" value="0" required></div>
            <div class="field"><label>Hasta el día <span style="font-weight:400;color:var(--muted)">(opcional)</span></label><input type="number" name="hasta"></div>
          </div>
          <div class="field"><label>Notas <span style="font-weight:400;color:var(--muted)">(opcional)</span></label><textarea name="notas" rows="2"></textarea></div>
          <label class="field" style="display:flex;align-items:center;gap:8px;font-size:14px">
            <input type="checkbox" name="solo"> Solo en grupos con alumnos</label>
          <button class="btn block" type="submit">Agregar recordatorio</button>
        </form>`,
    })}`, { section: 'recordatorios' }));
});

const entero = v => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : null; };
const planRecordatorio = v => (['anterior', 'nuevo'].includes(v) ? v : null);

router.post('/recordatorios', requireAuth, async (req, res) => {
  const recs = {};
  for (const [key, val] of Object.entries(req.body || {})) {
    const m = key.match(/^(titulo|alcance|ancla|desde|hasta|notas|borrar|solo|plan)_(\d+)$/);
    if (m) (recs[m[2]] ||= {})[m[1]] = String(val).trim();
  }
  for (const [id, r] of Object.entries(recs)) {
    if (r.borrar) { await query(`DELETE FROM recordatorios WHERE id = $1`, [id]); continue; }
    const desde = entero(r.desde);
    if (!r.titulo || desde === null) continue;
    // Una casilla desmarcada no se envía: sin `solo_<id>` = desmarcada.
    await query(`UPDATE recordatorios SET titulo = $2, ancla = $3, dia_desde = $4, dia_hasta = $5, notas = $6, alcance = $7, solo_con_alumnos = $8, plan_pagos = $9 WHERE id = $1`,
      [id, r.titulo, r.ancla === 'fin' ? 'fin' : 'inicio', desde, entero(r.hasta), r.notas || null, r.alcance === 'general' ? 'general' : 'grupo', r.solo === 'on', planRecordatorio(r.plan)]);
  }
  await calendario.marcarPendientes();
  res.redirect('/admin/recordatorios?ok=1');
});

router.post('/recordatorios/nuevo', requireAuth, async (req, res) => {
  const { titulo, alcance, ancla, desde, hasta, notas, solo, plan } = req.body || {};
  if (titulo && entero(desde) !== null) {
    await query(
      `INSERT INTO recordatorios (titulo, ancla, dia_desde, dia_hasta, notas, alcance, solo_con_alumnos, plan_pagos, orden)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,(SELECT COALESCE(MAX(orden), 0) + 1 FROM recordatorios))`,
      [titulo.trim(), ancla === 'fin' ? 'fin' : 'inicio', entero(desde), entero(hasta), (notas || '').trim() || null, alcance === 'general' ? 'general' : 'grupo', solo === 'on', planRecordatorio(plan)]);
    await calendario.marcarPendientes();
  }
  res.redirect('/admin/recordatorios?ok=1');
});

/* ------------------------------ alumnos y pagos ------------------------------
   /admin/alumnos ya no lista alumnos directamente — lista los GRUPOS (una
   cohorte con al menos un alumno), más reciente primero. Cada grupo abre
   /admin/grupo/:id con sus alumnos. */
router.get('/alumnos', requireAuth, async (req, res) => {
  const { rows } = await query(`
    SELECT c.id, c.curso, c.modalidad, c.dias, c.fecha_inicio,
           COUNT(DISTINCT a.id) FILTER (WHERE a.fecha_baja IS NULL) AS total,
           COUNT(p.*) FILTER (WHERE p.estado = 'vencido') AS vencidos
    FROM cohortes c
    JOIN alumnos a ON a.cohorte_id = c.id
    LEFT JOIN pagos p ON p.alumno_id = a.id
    GROUP BY c.id
    ORDER BY c.fecha_inicio DESC NULLS LAST, c.id DESC`);

  const lista = rows.length ? `<div class="list">${rows.map(g => `
    <a class="list-item" href="/admin/grupo/${g.id}">
      <div class="li-top">
        <div><div class="li-title">${esc(calendario.codigoGrupo(g) || g.curso)}</div>
          <div class="li-meta">${esc(g.curso)} · ${label(g.modalidad)} · inicia ${fmtDia(g.fecha_inicio)}</div>
        </div>
        <div class="li-right">
          <span class="tag">${g.total} alumno${g.total == 1 ? '' : 's'}</span>
          ${g.vencidos > 0 ? `<div style="margin-top:5px"><span class="tag bad">${g.vencidos} vencido(s)</span></div>` : ''}
        </div>
      </div>
    </a>`).join('')}</div>` : '<div class="empty">Aún no hay alumnos inscritos.</div>';

  res.send(layout('Grupos', `<h1>Grupos</h1>${lista}`, { section: 'alumnos' }));
});

router.get('/grupo/:id', requireAuth, async (req, res) => {
  const cohorte = (await query(`SELECT * FROM cohortes WHERE id = $1`, [req.params.id])).rows[0];
  if (!cohorte) return res.status(404).send(layout('No encontrado', '<div class="empty">Grupo no encontrado.</div>', { back: '/admin/alumnos', section: 'alumnos' }));

  const { rows } = await query(`
    SELECT a.*,
           COUNT(p.*) FILTER (WHERE p.estado = 'pagado') AS pagados,
           COUNT(p.*) FILTER (WHERE p.estado = 'vencido') AS vencidos,
           COUNT(p.*) AS total
    FROM alumnos a
    LEFT JOIN pagos p ON p.alumno_id = a.id
    WHERE a.cohorte_id = $1
    GROUP BY a.id
    ORDER BY a.fecha_alta DESC`, [req.params.id]);

  const lista = rows.length ? `<div class="list">${rows.map(a => `
    <a class="list-item" href="/admin/alumno/${a.id}">
      <div class="li-top">
        <div class="li-title">${esc(a.nombre)}${a.fecha_baja ? ' <span class="tag bad">baja</span>' : a.archivado ? ' <span class="tag">archivado</span>' : ''}</div>
        <div class="li-right">
          <span class="tag ${a.vencidos > 0 ? 'bad' : Number(a.pagados) >= Number(a.total) ? 'ok' : ''}">${Number(a.total) === 1 ? (a.pagados > 0 ? 'pago único' : 'sin pagar') : `${a.pagados} / ${a.total} pagados`}</span>
          ${a.vencidos > 0 ? `<div style="margin-top:5px"><span class="tag bad">${a.vencidos} vencido(s)</span></div>` : ''}
        </div>
      </div>
    </a>`).join('')}</div>` : '<div class="empty">Aún no hay alumnos en este grupo.</div>';

  const aviso = req.query.error ? `<p class="pill bad">✗ ${esc(req.query.error)}</p>` : '';
  const sinCupo = cohorte.lugares_ocupados >= cohorte.cupo_maximo;
  // Sin fecha de inicio no hay de dónde calcular el plan de pagos: antes se
  // podía dar de alta igual y los pagos quedaban con vencimiento en 1970.
  const sinFecha = !cohorte.fecha_inicio;
  // Liga de inscripción del grupo (ver engine.grupoParaLiga): deja de servir
  // cuando el grupo termina o se llena, así que tampoco se ofrece aquí.
  const terminado = !!cohorte.fecha_inicio && calendario.ymd(cohorte.fecha_fin || cohorte.fecha_inicio) < calendario.ymd(new Date());
  const ligaInscripcion = `${req.protocol}://${req.get('host')}/cursos/inscripcion.html?grupo=${cohorte.id}`;

  const codigo = calendario.codigoGrupo(cohorte);
  res.send(layout(codigo || `${cohorte.curso} · ${label(cohorte.modalidad)}`, `
    <h1>${codigo ? esc(codigo) : `${esc(cohorte.curso)} <span class="pill" style="margin:0">· ${label(cohorte.modalidad)}</span>`}</h1>
    <p class="sub">${codigo ? `${esc(cohorte.curso)} · ${label(cohorte.modalidad)} · ` : ''}Inicia ${fmtDia(cohorte.fecha_inicio)}${cohorte.fecha_fin ? ` · termina ${fmtDia(cohorte.fecha_fin)}` : ''} · ${cohorte.lugares_ocupados} / ${cohorte.cupo_maximo} ocupados</p>
    ${sinFecha ? '<p class="pill bad">Sin fecha de inicio: asígnala en Cohortes para dar de alta alumnos.</p>' : ''}
    ${estadoTeams(cohorte) ? `<div style="margin:-6px 0 16px">${estadoTeams(cohorte)}</div>` : ''}
    ${sinFecha || sinCupo || terminado ? '' : `
    <div class="card" style="margin-bottom:16px">
      <p class="sub" style="margin:0 0 10px">Liga para que alguien se inscriba a este grupo aunque ya haya empezado: llena sus datos y paga el pago 1 con tarjeta o transferencia, y queda dado de alta solo.</p>
      <button class="btn ghost" type="button" data-copiar="${esc(ligaInscripcion)}">Copiar liga de inscripción</button>
    </div>
    <script>
      document.querySelectorAll('[data-copiar]').forEach(function (b) {
        b.addEventListener('click', function () {
          var antes = b.textContent;
          navigator.clipboard.writeText(b.dataset.copiar).then(function () {
            b.textContent = '✓ Copiada'; setTimeout(function () { b.textContent = antes; }, 1600);
          });
        });
      });
    </script>`}
    ${lista}
    ${sinCupo || sinFecha ? '' : fabModal({
      id: 'altaAlumno', label: 'Dar de alta un alumno', titulo: 'Dar de alta un alumno',
      autoOpen: !!req.query.error,
      contenido: `
        ${aviso}
        <form method="post" action="/admin/alumnos/nuevo">
          <input type="hidden" name="cohorteId" value="${cohorte.id}">
          <div class="field"><label>Nombre completo</label><input type="text" name="nombre" placeholder="Nombre completo" required></div>
          <div class="field"><label>Correo</label><input type="email" name="correo" placeholder="correo@ejemplo.com" required></div>
          <div class="field"><label>WhatsApp <span style="font-weight:400">(opcional, se asume +52)</span></label>
            <input type="tel" inputmode="numeric" name="whatsapp" placeholder="10 dígitos"></div>
          ${planes.planesDe(cohorte).length > 1 ? `<div class="field"><label>Plan de pago</label>
            <select name="plan">${planes.planesDe(cohorte).map(k => `<option value="${k}">${esc(planes.plan(k).nombre)}</option>`).join('')}</select>
            <p class="sub" style="margin:6px 0 0;font-size:12.5px">El primer pago (o el pago único) se marca como ya pagado.</p></div>` : ''}
          <label class="field" style="display:flex;align-items:center;gap:10px;font-size:14px;color:var(--text);cursor:pointer">
            <input type="checkbox" name="bienvenida" checked style="width:18px;height:18px;accent-color:var(--accent-strong)">
            Enviar correo de bienvenida
          </label>
          <button class="btn block" type="submit">Dar de alta</button>
        </form>`,
    })}`, { back: '/admin/alumnos', section: 'alumnos' }));
});

router.post('/alumnos/nuevo', requireAuth, async (req, res) => {
  const b = req.body || {};
  const cohorteId = Number(b.cohorteId);
  const nombre = (b.nombre || '').toString().trim();
  const correo = (b.correo || '').toString().trim();
  const numero = (b.whatsapp || '').toString().replace(/\D/g, '');
  const volver = Number.isInteger(cohorteId) && cohorteId > 0 ? `/admin/grupo/${cohorteId}` : '/admin/alumnos';

  if (!Number.isInteger(cohorteId) || cohorteId <= 0 || nombre.length < 2 || !correo) {
    return res.redirect(`${volver}?error=${encodeURIComponent('Llena nombre y correo.')}`);
  }

  const r = await engine.altaAlumnoManual({
    cohorteId, nombre, correo, plan: (b.plan || '').toString(),
    whatsapp: numero ? { pais: '+52', numero } : null,
    // Un checkbox desmarcado no se envía en el formulario.
    enviarBienvenida: b.bienvenida === 'on',
  });
  if (!r.ok) {
    const msg = r.motivo === 'sin_cupo' ? 'Esa cohorte ya no tiene cupo disponible.'
      : r.motivo === 'sin_fecha' ? 'Esa cohorte no tiene fecha de inicio.'
      : 'No se pudo dar de alta (cohorte no encontrada).';
    return res.redirect(`${volver}?error=${encodeURIComponent(msg)}`);
  }
  res.redirect(`/admin/alumno/${r.alumno.id}?creado=1`);
});

router.get('/alumno/:id', requireAuth, async (req, res) => {
  const { rows } = await query(
    `SELECT a.*, c.curso, c.modalidad, c.fecha_inicio FROM alumnos a JOIN cohortes c ON c.id = a.cohorte_id WHERE a.id = $1`,
    [req.params.id]);
  const a = rows[0];
  if (!a) return res.status(404).send(layout('No encontrado', '<div class="empty">Alumno no encontrado.</div>', { back: '/admin/alumnos' }));

  const pagos = (await query(`SELECT * FROM pagos WHERE alumno_id = $1 ORDER BY numero_pago ASC`, [req.params.id])).rows;
  const filasPago = pagos.map(p => `
    <div class="pago-row ${p.estado}">
      <div class="pago-num">${p.estado === 'pagado' ? '✓' : p.numero_pago}</div>
      <div class="pago-info">
        <div class="monto">${pagos.length === 1 ? 'Pago único' : `Pago ${p.numero_pago}/${pagos.length}`} — $${Number(p.monto).toLocaleString('en-US')} MXN</div>
        <div class="venc">Vence ${fmtDia(p.fecha_vencimiento)}${p.fecha_pago ? ` · pagado ${fmt(p.fecha_pago)}${p.metodo ? ` (${p.metodo})` : ''}` : ''}</div>
      </div>
      <div class="pago-right">
        ${p.estado === 'pagado' ? `<span class="tag ok">pagado</span>`
          : p.estado === 'cancelado' ? `<span class="tag">cancelado</span>`
          : p.estado === 'vencido' ? `<form method="post" action="/admin/alumno/${a.id}/pago/${p.id}/marcar-pagado"><button class="btn danger sm" type="submit" style="padding:7px 13px;font-size:12.5px">Vencido · marcar pagado</button></form>`
          : `<form method="post" action="/admin/alumno/${a.id}/pago/${p.id}/marcar-pagado"><button class="btn ghost sm" type="submit" style="padding:7px 13px;font-size:12.5px">Marcar pagado</button></form>`}
      </div>
    </div>`).join('');

  const aviso = req.query.creado ? `<p class="pill ok">✓ Alumno dado de alta (${esc(planes.plan(a.plan).nombre)}).</p>`
    : req.query.baja ? `<p class="pill ok">✓ Alumno dado de baja: su lugar quedó libre y sus pagos pendientes se cancelaron.</p>`
    : req.query.clabe_error ? `<p class="pill bad">✗ ${esc(req.query.clabe_error)}</p>`
    : req.query.editado ? `<p class="pill ok">✓ Datos actualizados.</p>`
    : '';

  // "Editar datos": cualquier grupo con fecha de inicio (los llenos solo si
  // es el suyo actual), del más reciente al más viejo.
  const grupos = (await query(
    `SELECT * FROM cohortes WHERE fecha_inicio IS NOT NULL OR id = $1 ORDER BY fecha_inicio DESC NULLS LAST, curso`, [a.cohorte_id])).rows;
  const opcionesGrupo = grupos.map(g => {
    const actual = g.id === a.cohorte_id;
    const lleno = !actual && !a.fecha_baja && g.lugares_ocupados >= g.cupo_maximo;
    return `<option value="${g.id}"${actual ? ' selected' : ''}${lleno ? ' disabled' : ''}>${esc(calendario.codigoGrupo(g) || g.curso)} · inicia ${fmtDia(g.fecha_inicio)}${lleno ? ' (lleno)' : ''}</option>`;
  }).join('');
  const editar = fabModal({
    id: 'editarAlumno', label: 'Editar datos', titulo: 'Editar datos', boton: 'Editar datos',
    autoOpen: !!req.query.editar_error,
    contenido: `
      ${req.query.editar_error ? `<p class="pill bad">✗ ${esc(req.query.editar_error)}</p>` : ''}
      <form method="post" action="/admin/alumno/${a.id}/editar">
        <div class="field"><label>Nombre completo</label><input type="text" name="nombre" value="${esc(a.nombre)}" required></div>
        <div class="field"><label>Correo</label><input type="email" name="correo" value="${esc(a.correo || '')}" required></div>
        <div class="field"><label>WhatsApp</label>
          <div style="display:flex;gap:8px">
            <input type="text" name="pais" value="${esc(a.whatsapp_pais || '+52')}" style="max-width:80px" aria-label="Lada del país">
            <input type="tel" inputmode="numeric" name="whatsapp" value="${esc(a.whatsapp || '')}" placeholder="10 dígitos" aria-label="Número">
          </div></div>
        <div class="field"><label>Grupo</label><select name="cohorteId">${opcionesGrupo}</select>
          <p class="sub" style="margin:6px 0 0;font-size:12.5px">Al cambiar de grupo se mueve su lugar y las fechas de sus pagos pendientes se recalculan desde el inicio del grupo nuevo. Los pagos ya hechos se conservan.</p></div>
        <button class="btn block" type="submit">Guardar</button>
      </form>`,
  });
  const pendientes = pagos.filter(p => p.estado === 'pendiente' || p.estado === 'vencido').length;

  // Dos pasos (18 nov 2026): "Generar vista previa" crea el PDF y lo muestra
  // aquí sin mandarlo; "Enviar al alumno" manda ese mismo PDF. Generar tarda
  // unos segundos (abre un Chrome en el servidor): se deshabilita el botón al
  // enviar para que un doble toque no lo haga dos veces.
  const deshabilitar = texto => `onsubmit="var b=this.querySelector('button');b.disabled=true;b.textContent='${texto}'"`;
  const generar = (texto, clase) => `
        <form method="post" action="/admin/alumno/${a.id}/certificado/vista-previa" ${deshabilitar('Generando…')}>
          <button class="btn ${clase}" type="submit">${texto}</button>
        </form>`;
  const vistaPrevia = `/admin/alumno/${a.id}/certificado/vista-previa.pdf?v=${a.certificado_borrador_en ? new Date(a.certificado_borrador_en).getTime() : ''}`;
  const certificado = a.fecha_baja ? '' : `
    <h2 id="certificado">Certificado</h2>
    <div class="card">
      ${req.query.cert_enviado ? `<p class="pill ok" style="margin:0 0 12px">✓ Certificado enviado por correo.</p>` : ''}
      ${req.query.cert_error ? `<p class="pill bad" style="margin:0 0 12px">✗ ${esc(req.query.cert_error)}</p>` : ''}
      ${a.certificado_token ? `<p class="pill" style="margin:0 0 12px">Enviado el ${fmt(a.certificado_subido_en)}
        · <a href="/certificados/${a.certificado_token}" target="_blank">ver el enviado</a></p>` : ''}
      ${a.certificado_borrador_en ? `
      <p class="sub" style="margin:0 0 10px">Vista previa del ${fmt(a.certificado_borrador_en)}. Revisa el nombre y el curso antes de enviarla.</p>
      <iframe src="${vistaPrevia}#view=FitH&toolbar=0" title="Vista previa del certificado"
              style="width:100%;aspect-ratio:1.414;border:1px solid var(--line);border-radius:10px;background:#fff;display:block"></iframe>
      <p style="margin:8px 0 0;font-size:13px"><a href="${vistaPrevia}" target="_blank">Abrir en pantalla completa →</a></p>
      <div class="actions">
        <form method="post" action="/admin/alumno/${a.id}/certificado/enviar" ${deshabilitar('Enviando…')}>
          <button class="btn" type="submit"${a.correo ? '' : ' disabled'}>Enviar al alumno</button>
        </form>
        ${generar('Volver a generar', 'ghost')}
        <form method="post" action="/admin/alumno/${a.id}/certificado/descartar">
          <button class="btn ghost" type="submit">Descartar</button>
        </form>
      </div>
      ${a.correo ? '' : '<p class="sub" style="margin:8px 0 0">Este alumno no tiene correo: agrégalo con "Editar datos" para poder enviarlo.</p>'}` : `
      <div class="actions" style="margin-top:0">${generar(a.certificado_token ? 'Generar otra vista previa' : 'Generar vista previa', '')}</div>`}
    </div>`;

  // CLABE fija del alumno (ver engine.generarClabe): lo que transfiera ahí
  // se registra solo como pagado. El saldo a favor se consulta en vivo a
  // Stripe — si falla, simplemente no se muestra.
  let saldo = 0;
  if (a.clabe && a.stripe_customer_id) {
    try { saldo = await providers.saldoTransferencias(a.stripe_customer_id); } catch (err) { console.error('[clabe] saldo:', err.message); }
  }
  const clabeFmt = a.clabe ? a.clabe.replace(/^(\d{3})(\d{3})(\d{11})(\d)$/, '$1 $2 $3 $4') : '';
  const mensajeClabe = a.clabe ? [
    `Hola ${a.nombre.split(' ')[0]}, para tus pagos del curso de ${a.curso} puedes transferir a esta CLABE, que es solo tuya:`,
    '', a.clabe, `Banco: ${a.clabe_banco}`, `A nombre de: ${a.clabe_titular}`, '',
    `Cada pago es de $${planes.plan(a.plan).monto} MXN y se registra solo en cuanto llega. Guárdala en tu banco para tus siguientes pagos.`,
  ].join('\n') : '';
  // Correos con los que está (o va a estar) en el canal de Teams de su grupo.
  let tarjetaTeams = '';
  const grupo = (await query(`SELECT * FROM cohortes WHERE id = $1`, [a.cohorte_id])).rows[0];
  if (teams.activo() && !a.fecha_baja && grupo.fecha_inicio) {
    const correos = (await query(`SELECT * FROM alumno_teams WHERE alumno_id = $1 ORDER BY id`, [a.id])).rows;
    // El de inscripción entra en la siguiente sincronización: se muestra desde ya.
    if (a.correo && !correos.some(t => t.correo === a.correo.toLowerCase())) correos.unshift({ correo: a.correo.toLowerCase() });
    const estadoCorreo = t => t.cohorte_id === a.cohorte_id ? `<span class="tag ok">en el canal</span>`
      : t.error ? `<span class="tag bad">error</span>`
      : grupo.teams_canal_id ? `<span class="tag">agregando…</span>`
      : `<span class="tag">cuando se cree el canal</span>`;
    tarjetaTeams = !grupo.teams_auto ? `
    <h2>Teams</h2>
    <div class="card"><p class="sub" style="margin:0">El canal de Teams de este grupo se maneja a mano (ya existía antes de automatizarlo).</p></div>` : `
    <h2>Teams</h2>
    <div class="card">
      ${estadoTeams(grupo).replace('margin:10px 0 0', 'margin:0 0 12px')}
      ${req.query.teams_error ? `<p class="pill bad" style="margin:0 0 12px">✗ ${esc(req.query.teams_error)}</p>` : ''}
      ${correos.map(t => `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;padding:6px 0;font-size:14px">
        <div style="min-width:0">${copiable(t.correo)}</div><div style="flex:0 0 auto">${estadoCorreo(t)}</div>
      </div>
      ${t.error && t.cohorte_id !== a.cohorte_id ? `<p class="sub" style="margin:0 0 6px;font-size:12.5px;color:var(--bad, #b91c1c)">${esc(t.error)} Se reintenta cada hora.</p>` : ''}`).join('')}
      <form method="post" action="/admin/alumno/${a.id}/teams" style="margin-top:14px;padding-top:14px;border-top:1px dashed #cbd5e1"
            onsubmit="var b=this.querySelector('button');b.disabled=true;b.textContent='Agregando…'">
        <p class="sub" style="margin:0 0 8px">¿Usa otro correo en Teams? Agrégalo y tendrá acceso con los dos.</p>
        <div class="actions" style="margin-top:0">
          <input type="email" name="correo" placeholder="otro@correo.com" required style="flex:1;min-width:0">
          <button class="btn ghost" type="submit">Agregar correo</button>
        </div>
      </form>
    </div>`;
  }

  const transferencia = a.fecha_baja ? '' : `
    <h2>Transferencia</h2>
    <div class="card">
      ${a.clabe ? `
      <div class="kv">
        <div class="k">CLABE</div><div style="font-family:'IBM Plex Mono',monospace;font-weight:600">${esc(clabeFmt)}</div>
        <div class="k">Banco</div><div>${esc(a.clabe_banco)}</div>
        <div class="k">A nombre de</div><div>${esc(a.clabe_titular)}</div>
        ${saldo > 0 ? `<div class="k">Saldo a favor</div><div>$${saldo} MXN</div>` : ''}
      </div>
      <div class="actions">
        <button class="btn ghost" type="button" data-copiar="${esc(a.clabe)}">Copiar CLABE</button>
        <button class="btn" type="button" data-copiar="${esc(mensajeClabe)}">Copiar mensaje</button>
      </div>
      ${providers.stripeEnPrueba() ? `
      <form method="post" action="/admin/alumno/${a.id}/simular-transferencia" style="margin-top:14px;padding-top:14px;border-top:1px dashed #cbd5e1"
            onsubmit="var b=this.querySelector('button');b.disabled=true;b.textContent='Esperando a Stripe…'">
        <p class="sub" style="margin:0 0 8px">Modo de prueba: simula que el alumno transfirió.</p>
        <div class="actions" style="margin-top:0">
          <input name="monto" type="number" min="1" step="1" value="${planes.plan(a.plan).monto}" style="max-width:130px" aria-label="Monto en MXN">
          <button class="btn ghost" type="submit">Simular transferencia</button>
        </div>
      </form>` : ''}` : `
      <p class="sub" style="margin:0 0 12px">Genera una CLABE solo para este alumno: lo que transfiera ahí se marca pagado automáticamente.</p>
      <form method="post" action="/admin/alumno/${a.id}/clabe" onsubmit="var b=this.querySelector('button');b.disabled=true;b.textContent='Generando…'">
        <button class="btn" type="submit">Generar CLABE</button>
      </form>`}
    </div>`;

  res.send(layout(a.nombre, `
    <h1>${copiable(a.nombre)}${a.fecha_baja ? ' <span class="tag bad">baja</span>' : a.archivado ? ' <span class="tag">archivado</span>' : ''}</h1>
    <p class="sub">Inscrito el ${fmt(a.fecha_alta)} · curso de ${esc(a.curso)} (${label(a.modalidad)}), inicia el ${fmtDia(a.fecha_inicio)} · plan: ${esc(planes.plan(a.plan).nombre)}${a.fecha_baja ? ` · baja el ${fmt(a.fecha_baja)}` : ''}</p>
    ${aviso}
    <div class="card"><h2 style="margin-top:0">Contacto</h2><div class="kv">
      <div class="k">WhatsApp</div><div>${a.whatsapp ? copiable(`${a.whatsapp_pais || ''} ${a.whatsapp}`.trim()) : '—'}</div>
      <div class="k">Correo</div><div>${a.correo ? copiable(a.correo) : '—'}</div>
    </div>
      <div class="actions">
        ${editar}
        ${a.fecha_baja ? '' : `<form method="post" action="/admin/alumno/${a.id}/baja" onsubmit="return confirm('¿Dar de baja a este alumno? Se libera su lugar y se cancelan sus pagos pendientes.')">
          <button class="btn danger" type="submit">Dar de baja</button>
        </form>`}
      </div></div>
    ${tarjetaTeams}
    <h2>Plan de pagos</h2>
    ${pendientes ? `<form method="post" action="/admin/alumno/${a.id}/liquidar" style="margin:-6px 0 14px" onsubmit="return confirm('¿Marcar los ${pendientes} pago(s) restantes como pagados?')">
      <button class="btn ghost" type="submit">Liquidar</button>
    </form>` : ''}
    <div class="pagos">${filasPago}</div>
    ${transferencia}
    ${certificado}
    <script>
      // Botones de copiar: los de texto (CLABE, mensaje) cambian su texto;
      // los iconitos de al lado del nombre/WhatsApp/correo cambian a una palomita.
      document.querySelectorAll('[data-copiar]').forEach(function (b) {
        b.addEventListener('click', function () {
          var antes = b.innerHTML, icono = b.classList.contains('copiar');
          navigator.clipboard.writeText(b.dataset.copiar).then(function () {
            if (icono) { b.innerHTML = '${svg('listo', 16)}'; b.classList.add('hecho'); }
            else b.textContent = '✓ Copiado';
            setTimeout(function () { b.innerHTML = antes; b.classList.remove('hecho'); }, 1600);
          });
        });
      });
    </script>`,
    { back: `/admin/grupo/${a.cohorte_id}`, section: 'alumnos' }));
});

// Certificado en dos pasos (18 nov 2026). 1) Vista previa: genera el PDF
// desde la plantilla HTML (certificados.js) y lo guarda en
// alumnos.certificado_borrador, sin tocar el certificado ya enviado.
const volverACert = (req, res, q) => res.redirect(`/admin/alumno/${req.params.id}?${q}#certificado`);
router.post('/alumno/:id/certificado/vista-previa', requireAuth, async (req, res) => {
  const { rows } = await query(
    `SELECT a.nombre, c.curso FROM alumnos a JOIN cohortes c ON c.id = a.cohorte_id WHERE a.id = $1`, [req.params.id]);
  const a = rows[0];
  if (!a) return res.status(404).send(layout('No encontrado', '<div class="empty">Alumno no encontrado.</div>', { back: '/admin/alumnos', section: 'alumnos' }));
  let buffer;
  try {
    buffer = await certificados.generarCertificado({ nombre: a.nombre, curso: a.curso });
  } catch (err) {
    console.error('[certificado] no se pudo generar el PDF:', err.message);
    return volverACert(req, res, `cert_error=${encodeURIComponent('No se pudo generar el certificado.')}`);
  }
  await query(`UPDATE alumnos SET certificado_borrador = $2, certificado_borrador_en = now() WHERE id = $1`, [req.params.id, buffer]);
  volverACert(req, res, 'cert_preview=1');
});

// El PDF de la vista previa, solo para el panel (no es la liga pública).
router.get('/alumno/:id/certificado/vista-previa.pdf', requireAuth, async (req, res) => {
  const { rows } = await query(`SELECT nombre, certificado_borrador FROM alumnos WHERE id = $1`, [req.params.id]);
  if (!rows[0]?.certificado_borrador) return res.status(404).send('Sin vista previa.');
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="Vista previa ${rows[0].nombre.replace(/"/g, '')}.pdf"`, 'Cache-Control': 'no-store' });
  res.send(rows[0].certificado_borrador);
});

// 2) Enviar: el PDF revisado pasa a ser el certificado vigente (token nuevo,
// ver engine.subirCertificado) y se manda el correo con la liga de descarga.
router.post('/alumno/:id/certificado/enviar', requireAuth, async (req, res) => {
  const { rows } = await query(`SELECT nombre, correo, certificado_borrador FROM alumnos WHERE id = $1`, [req.params.id]);
  const a = rows[0];
  if (!a) return res.status(404).send(layout('No encontrado', '<div class="empty">Alumno no encontrado.</div>', { back: '/admin/alumnos', section: 'alumnos' }));
  if (!a.certificado_borrador) return volverACert(req, res, `cert_error=${encodeURIComponent('Genera primero la vista previa.')}`);
  if (!a.correo) return volverACert(req, res, `cert_error=${encodeURIComponent('Este alumno no tiene correo registrado.')}`);

  await engine.subirCertificado({ alumnoId: req.params.id, buffer: a.certificado_borrador, nombreArchivo: `Certificado ${a.nombre}.pdf` });
  const r = await engine.enviarCertificado(req.params.id);
  // Si el correo falla se conserva la vista previa, para reintentar con un clic.
  if (!r.ok) return volverACert(req, res, `cert_error=${encodeURIComponent('No se pudo mandar el correo. Inténtalo de nuevo.')}`);
  await query(`UPDATE alumnos SET certificado_borrador = NULL, certificado_borrador_en = NULL WHERE id = $1`, [req.params.id]);
  volverACert(req, res, 'cert_enviado=1');
});

router.post('/alumno/:id/certificado/descartar', requireAuth, async (req, res) => {
  await query(`UPDATE alumnos SET certificado_borrador = NULL, certificado_borrador_en = NULL WHERE id = $1`, [req.params.id]);
  volverACert(req, res, '');
});

router.post('/alumno/:id/pago/:pagoId/marcar-pagado', requireAuth, async (req, res) => {
  await engine.confirmarPago({ pagoId: req.params.pagoId, metodo: 'manual' });
  res.redirect(`/admin/alumno/${req.params.id}`);
});

// "Liquidar" — para cuando alguien paga de un jalón todo lo que le falta
// (en vez de repetir el registro pago por pago). Marca cada pago pendiente
// o vencido del alumno como pagado, uno por uno, reutilizando la misma
// confirmarPago() de siempre.
router.post('/alumno/:id/liquidar', requireAuth, async (req, res) => {
  const pendientes = (await query(`SELECT id FROM pagos WHERE alumno_id = $1 AND estado IN ('pendiente', 'vencido')`, [req.params.id])).rows;
  for (const p of pendientes) {
    await engine.confirmarPago({ pagoId: p.id, metodo: 'manual' });
  }
  res.redirect(`/admin/alumno/${req.params.id}`);
});

router.post('/alumno/:id/clabe', requireAuth, async (req, res) => {
  const r = await engine.generarClabe(req.params.id);
  res.redirect(`/admin/alumno/${req.params.id}${r.ok ? '' : `?clabe_error=${encodeURIComponent(r.error)}`}`);
});

// Solo modo de prueba (ver providers.simularTransferencia). El webhook llega
// unos segundos después, así que se espera un poco antes de volver a la
// ficha para que ya se vean los pagos marcados.
router.post('/alumno/:id/simular-transferencia', requireAuth, async (req, res) => {
  const { rows } = await query(`SELECT stripe_customer_id FROM alumnos WHERE id = $1`, [req.params.id]);
  const monto = Number(req.body.monto);
  if (!rows[0]?.stripe_customer_id || !(monto > 0)) return res.redirect(`/admin/alumno/${req.params.id}`);
  try {
    await providers.simularTransferencia({ customerId: rows[0].stripe_customer_id, monto });
  } catch (err) {
    return res.redirect(`/admin/alumno/${req.params.id}?clabe_error=${encodeURIComponent(err.message)}`);
  }
  await new Promise(r => setTimeout(r, 6000));
  res.redirect(`/admin/alumno/${req.params.id}`);
});

// Otro correo de Teams para el alumno (ver teams.js): se agrega al canal sin
// quitar los que ya tenía. Se espera a la sincronización para que al volver
// a la ficha ya se vea si quedó o si falló.
router.post('/alumno/:id/teams', requireAuth, async (req, res) => {
  const correo = (req.body.correo || '').toString().trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correo)) {
    return res.redirect(`/admin/alumno/${req.params.id}?teams_error=${encodeURIComponent('Ese correo no es válido.')}`);
  }
  await teams.agregarCorreo(req.params.id, correo);
  await teams.sincronizar().catch(err => console.error('[teams]', err.message));
  res.redirect(`/admin/alumno/${req.params.id}`);
});

// "Editar datos" de la ficha: ver engine.editarAlumno.
router.post('/alumno/:id/editar', requireAuth, async (req, res) => {
  const b = req.body || {};
  const nombre = (b.nombre || '').toString().trim();
  const correo = (b.correo || '').toString().trim();
  const numero = (b.whatsapp || '').toString().replace(/\D/g, '');
  const pais = '+' + ((b.pais || '').toString().replace(/\D/g, '') || '52');
  const cohorteId = Number(b.cohorteId);
  const error = (msg) => res.redirect(`/admin/alumno/${req.params.id}?editar_error=${encodeURIComponent(msg)}`);

  if (nombre.length < 2) return error('Escribe el nombre.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correo)) return error('Ese correo no es válido.');
  if (numero && (numero.length < 7 || numero.length > 15)) return error('Ese número de WhatsApp no es válido.');
  if (!Number.isInteger(cohorteId) || cohorteId <= 0) return error('Elige un grupo.');

  const r = await engine.editarAlumno(req.params.id, {
    nombre, correo, cohorteId, whatsapp: numero ? { pais, numero } : null,
  });
  if (!r.ok) return error(r.error);
  res.redirect(`/admin/alumno/${req.params.id}?editado=1`);
});

// Reemplaza a "Archivar"/"Reactivar" (20 oct 2026): ver engine.darDeBaja.
router.post('/alumno/:id/baja', requireAuth, async (req, res) => {
  await engine.darDeBaja(req.params.id);
  res.redirect(`/admin/alumno/${req.params.id}?baja=1`);
});

/* ------------------------------ pagos (ledger global) ------------------------------
   A diferencia del plan de pagos dentro de /admin/alumno/:id (acotado a un
   alumno), esta pantalla junta los pagos de TODOS los alumnos — pendientes,
   vencidos y ya pagados (de Stripe o manuales) — en un solo lugar, con un
   acceso rápido para registrar un pago manual (transferencia) sin tener
   que entrar primero al alumno correspondiente. */
router.get('/pagos', requireAuth, async (req, res) => {
  const { estado = '' } = req.query;
  const cond = [], params = [];
  if (estado) { params.push(estado); cond.push(`p.estado = $${params.length}`); }
  const where = cond.length ? `WHERE ${cond.join(' AND ')}` : '';

  const { rows } = await query(`
    SELECT p.*, a.nombre AS alumno_nombre, c.curso, c.modalidad,
           (SELECT count(*) FROM pagos x WHERE x.alumno_id = p.alumno_id)::int AS total
    FROM pagos p
    JOIN alumnos a ON a.id = p.alumno_id
    JOIN cohortes c ON c.id = a.cohorte_id
    ${where}
    ORDER BY
      CASE p.estado WHEN 'vencido' THEN 0 WHEN 'pendiente' THEN 1 ELSE 2 END,
      (CASE WHEN p.estado = 'pagado' THEN p.fecha_pago END) DESC NULLS LAST,
      p.fecha_vencimiento ASC`, params);

  const opt = (v, cur, lbl) => `<option value="${v}"${cur === v ? ' selected' : ''}>${lbl}</option>`;
  const filtros = `<form class="filters" method="get">
      <select name="estado">${opt('', estado, 'Todos los estados')}${opt('vencido', estado, 'Vencidos')}${opt('pendiente', estado, 'Pendientes')}${opt('pagado', estado, 'Pagados')}</select>
      <button class="btn ghost" type="submit">Filtrar</button>
      ${estado ? '<a class="btn ghost" href="/admin/pagos">Limpiar</a>' : ''}
    </form>`;

  const lista = rows.length ? `<div class="list">${rows.map(p => `
    <a class="list-item" href="/admin/alumno/${p.alumno_id}">
      <div class="li-top">
        <div><div class="li-title">${esc(p.alumno_nombre)} <span class="pill" style="margin:0">· ${p.total === 1 ? 'pago único' : `pago ${p.numero_pago}/${p.total}`}</span></div>
          <div class="li-meta">${esc(p.curso)} · ${label(p.modalidad)} · ${p.estado === 'pagado'
            ? `pagado ${fmt(p.fecha_pago)}${p.metodo ? ` (${p.metodo})` : ''}`
            : `vence ${fmtDia(p.fecha_vencimiento)}`}</div>
        </div>
        <div class="li-right">
          <div style="font-weight:600;color:var(--ink)">$${Number(p.monto)} MXN</div>
          <span class="tag ${p.estado === 'pagado' ? 'ok' : p.estado === 'vencido' ? 'bad' : ''}" style="margin-top:4px;display:inline-block">${p.estado}</span>
        </div>
      </div>
    </a>`).join('')}</div>` : '<div class="empty">No hay pagos que mostrar.</div>';

  const pendientesRows = (await query(`
    SELECT p.id, p.numero_pago, p.monto, p.fecha_vencimiento, a.nombre AS alumno_nombre, c.curso, c.modalidad,
           (SELECT count(*) FROM pagos x WHERE x.alumno_id = p.alumno_id)::int AS total
    FROM pagos p JOIN alumnos a ON a.id = p.alumno_id JOIN cohortes c ON c.id = a.cohorte_id
    WHERE p.estado IN ('pendiente','vencido')
    ORDER BY p.fecha_vencimiento ASC`)).rows;
  const pagoOpts = pendientesRows.map(p =>
    `<option value="${p.id}">${esc(p.alumno_nombre)} — ${esc(p.curso)} ${label(p.modalidad)} — pago ${p.numero_pago}/${p.total} — $${Number(p.monto)} MXN — vence ${fmtDia(p.fecha_vencimiento)}</option>`
  ).join('');

  const aviso = req.query.error ? `<p class="pill bad">✗ ${esc(req.query.error)}</p>` : '';

  res.send(layout('Pagos', `
    <h1>Pagos</h1>
    ${filtros}
    ${lista}
    ${pendientesRows.length ? fabModal({
      id: 'registrarPago', label: 'Registrar pago manual', titulo: 'Registrar pago manual',
      autoOpen: !!req.query.error,
      contenido: `
        ${aviso}
        <form method="post" action="/admin/pagos/marcar-pagado">
          <div class="field"><label>Pago</label>
            <select name="pagoId" required>
              <option value="">Elige un pago…</option>
              ${pagoOpts}
            </select></div>
          <button class="btn block" type="submit">Marcar como pagado</button>
        </form>`,
    }) : ''}`, { section: 'pagos' }));
});

router.post('/pagos/marcar-pagado', requireAuth, async (req, res) => {
  const pagoId = Number((req.body || {}).pagoId);
  if (!Number.isInteger(pagoId) || pagoId <= 0) {
    return res.redirect(`/admin/pagos?error=${encodeURIComponent('Elige un pago.')}`);
  }
  const pago = await engine.confirmarPago({ pagoId, metodo: 'manual' });
  if (!pago) {
    return res.redirect(`/admin/pagos?error=${encodeURIComponent('Ese pago ya no se pudo marcar (puede que ya estuviera pagado).')}`);
  }
  res.redirect('/admin/pagos?ok=1');
});

module.exports = { router, requireAuth };
