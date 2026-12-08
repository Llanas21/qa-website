# Querify Analytics Academy

Manual de identidad visual de Querify Analytics Academy, la academia de análisis de datos que enseña Excel, SQL Server, Python y Power BI en vivo y en grupos pequeños. Este documento fija las reglas para que toda pieza de la marca (temarios, constancias, cotizaciones, publicaciones y presentaciones) se vea como parte de una misma familia. Las reglas salen del rediseño de los temarios oficiales, que son la pieza de referencia.

## 1. Esencia de la marca

**Clara, técnica y cercana.** La academia convierte herramientas complejas en habilidades concretas, y el diseño lo refleja:

- **Blanco y aire.** Las piezas respiran: el contenido se ordena con espacio y líneas finas, no con cajas ni fondos.
- **Un solo protagonista por página.** Cada página tiene una jerarquía clara: un título grande, un bloque destacado como máximo y el resto en texto limpio.
- **Azul de marca + color de la herramienta.** El azul identifica a Querify; el color del curso dice de qué herramienta se habla.
- **Degradados con intención.** Se usan en pocos elementos de alto impacto (la palabra de la herramienta, el número de nivel, las franjas y las líneas de acento), nunca como fondo general.

## 2. Logotipo

Los archivos están en **Activos › Logotipos**.

| Versión | Uso |
|---|---|
| Horizontal, isotipo a la izquierda | Versión principal. Portadas y encabezados de documentos. |
| Horizontal, isotipo a la derecha | Cuando la composición pide alinear el logo a la derecha. |
| Isotipo (la «Q») | Encabezados de páginas interiores (30px), avatar en redes, favicon y marca de agua. |

**Reglas**

- Siempre sobre fondo blanco o muy claro. Sobre las franjas azules se usa el isotipo en blanco (filtro a blanco puro), nunca el logo a color.
- Área de protección: deja alrededor del logo al menos la altura de la letra «Q» del logotipo libre de otros elementos.
- Tamaño mínimo: isotipo de 24px en pantalla; logo horizontal de 140px de ancho.
- **Marca de agua:** el isotipo grande (≈560px en A4), cortado por el borde derecho, con opacidad `marca-agua-opacidad` (0.09). Va solo en portadas y en la página de certificación, detrás del contenido.
- No cambies los colores del logo, no lo deformes, no le agregues sombras ni contornos y no lo pongas sobre fotografías.

## 3. Color

### Paleta de marca

| Token | Hex | Rol |
|---|---|---|
| `brand-900` | #012d87 | Azul profundo. Títulos, números de nivel, franjas. |
| `brand-700` | #0040d2 | Tramo medio de los degradados. |
| `brand-500` | #0064fc | Final de degradados y arranque de las líneas de acento. |
| `brand-400` | #2a88fe | Decorativo o texto de 24px o más. |
| `brand-200` | #8ebafd | Texto de apoyo sobre las franjas azules. |

### Neutros

`surface` (#ffffff) es el fondo de todo. El texto usa `ink` (#0b1b3f) para títulos, `ink-body` (#1c2a47) para párrafos, `ink-soft` (#33415c) para viñetas y `muted` (#5a6782) para etiquetas y pies. Las divisiones son líneas de 1px en `hairline` (#e3e8f2).

### Color de la herramienta (secundario)

Cada curso suma el color de su herramienta como secundario. Se usa en las etiquetas «NIVEL», los números de módulo, los marcadores de viñeta, las palomitas de logros, el fondo del proyecto integrador (versión `-tint`) y la palabra de la portada (degradado).

| Curso | Texto pequeño | Degradado | Fondo suave |
|---|---|---|---|
| Excel | `excel` #107c41 | `excel-dark` → `excel` → `excel-light` | `excel-tint` |
| SQL Server | `sql` #cc2927 | `sql-dark` → `sql` → `sql-light` | `sql-tint` |
| Python | `python` #306998 | `python` → `python-blue` → `python-yellow` | `python-tint` |
| Power BI | `powerbi` #8a6500 | `powerbi-dark` → `powerbi-mid` → `powerbi-yellow` | `powerbi-tint` |

**Regla de legibilidad:** los amarillos (`python-yellow`, `powerbi-yellow`) nunca van en texto pequeño sobre blanco. En texto pequeño se usa la versión oscura del curso; el amarillo queda para degradados y elementos decorativos.

**Un curso nuevo** (por ejemplo, Tableau) toma el color oficial de su logo: una versión oscura legible (4.5:1 o más sobre blanco) para texto pequeño, un degradado de tres tonos y un fondo suave casi blanco.

### Degradados

| Nombre | Definición | Dónde |
|---|---|---|
| Marca | `brand-900` → `brand-700` (60%) → `brand-500`, a 120° | Franjas de portada y certificación. |
| Número de nivel | `brand-900` → `brand-500`, a 120° | Números 01, 02, 03 (en el texto). |
| Herramienta | los tres tonos del curso, a 120° | Palabra de la herramienta en portada; cifras de certificación. |
| Línea de acento | `brand-500` → color del curso, a 90° | Línea de 56 × 3px bajo los títulos. Python y Power BI usan su propio azul y amarillo. |

No uses degradados como fondo de página, en cuerpos de texto ni con colores fuera de esta paleta.

## 4. Tipografía

**Poppins** es la familia única de la marca (Google Fonts, pesos 300 a 800). La jerarquía se construye con el peso y el tamaño, no con otras fuentes. Respaldo: Segoe UI y la fuente del sistema.

| Estilo | Tamaño / peso | Uso |
|---|---|---|
| `display-herramienta` | 150px / 800 | Nombre de la herramienta en portada, en mayúsculas. |
| `display-intro` | 38px / 300 | «Aprende». |
| `display-subtitulo` | 28px / 500, espaciado 7px | «DE CERO A EXPERTO». |
| `numero-nivel` | 72px / 700 | 01, 02, 03. |
| `titulo-nivel` | 30px / 600 | Nombre del nivel. |
| `titulo-seccion` | 18px / 600 | Temario, Al terminar este nivel podrás. |
| `cuerpo` | 14px / 300 | Objetivos y párrafos. |
| `lista` / `vineta` | 12.5px y 12px / 400 | Perfiles, logros y temas. |
| `eyebrow` / `etiqueta` | 11px y 10.5px / 600, MAYÚSCULAS espaciadas | NIVEL 1, OBJETIVO. |

- Las etiquetas pequeñas van **siempre en mayúsculas con espaciado amplio** (2.5–3px).
- Los títulos van en **mayúscula inicial solamente** («Fórmulas y referencias», no «Fórmulas Y Referencias»).
- El peso 300 es para párrafos y frases de promesa; nunca para títulos.

## 5. Retícula y espaciado

- **Formato base:** A4 vertical (`pagina-ancho` × `pagina-alto`, 794 × 1123px a 96 ppp).
- **Márgenes:** 64px a los lados (`space-3xl`) y 40px arriba (`space-2xl`).
- **Columnas:** el contenido se reparte en 2 columnas con 40px de separación. La ruta de aprendizaje usa 3 y los datos clave 4.
- **Ritmo vertical:** 30px entre bloques, 14px entre un título y su contenido y 26px entre filas de módulos.
- **Separadores:** líneas de 1px en `hairline`. No se usan cajas con borde ni sombras.
- **Esquinas:** cuadradas por defecto. Solo el bloque de proyecto integrador lleva `radius-m` (14px).

## 6. Estructura de un documento

Toda pieza de varias páginas sigue el modelo del temario:

1. **Portada:** logo horizontal, marca de agua, palabra de la herramienta en degradado, datos clave, ruta y franja de marca al pie.
2. **Páginas interiores:** encabezado (isotipo + nombre del curso + etiqueta), contenido y pie (nombre de la academia + número de página en dos dígitos).
3. **Cierre:** página de certificación o de contacto con franja de marca, firmas y @querify_analytics.

Los componentes de cada parte están en **Componentes**.

## 7. Iconografía y elementos gráficos

- Íconos de **línea** (trazo de 2–2.5px, puntas redondeadas), en el color del curso o en blanco sobre franjas. Nada de íconos rellenos, 3D ni emojis.
- La palomita (✓ de línea) es el ícono de logros y criterios.
- **Sin mascotas ni ilustraciones.** El búho de los temarios anteriores quedó retirado.
- Si se usan fotografías (redes, sitio web), que sean luminosas, con personas trabajando con datos y sin filtros de color.

## 8. Redacción

La marca escribe en español de México, en un tono profesional y directo.

- **Ortografía completa:** acentos (también en mayúsculas: CERTIFICACIÓN, MÍNIMA) y signos de apertura (¿Qué es SQL?).
- **Listas sin punto final** cuando son frases cortas (perfiles, temas). Los logros, que son oraciones completas, sí llevan punto.
- **Términos técnicos:** el nombre en español y el original entre paréntesis cuando ayuda (Puerta de enlace (gateway), Depuración (debugging)). Funciones y comandos van tal cual (BUSCARX, SELECT, CALCULATE).
- Abreviatura **vs.** con punto.
- **Sin modalidad en documentos generales:** los temarios no mencionan horarios, días, sesiones ni horas por nivel. Esos datos van en la comunicación de cada grupo.
- **Contacto:** @querify_analytics. Los teléfonos no van en documentos que circulan de forma abierta.
- **Nombres:** «Querify Analytics Academy» o «Querify Analytics». No «Academia Querify Analytics».

## 9. Lo que no se hace

- Fondos oscuros o de color en páginas completas.
- Cajas con borde para cada bloque de contenido, sombras o bordes laterales de color.
- Más de un bloque con fondo por página.
- Mezclar los colores de dos cursos en una misma pieza (salvo piezas de oferta general, donde cada curso conserva su color).
- Texto amarillo pequeño, texto gris más claro que `muted` o párrafos en peso 200 o menos.
- Otras tipografías, cursivas decorativas o mayúsculas en párrafos.
