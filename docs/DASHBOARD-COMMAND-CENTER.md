# AEGIS Dashboard: Centro de Comando Configurable

> Propuesta tecnica y visual para transformar el Dashboard actual en un centro de comando altamente configurable.

---

## Diagnostico del Estado Actual

### Lo que existe (Dashboard.tsx, ~490 lineas)

| Card | Layout | Datos | Refresh |
|------|--------|-------|---------|
| Hora Mundial | Col 14/24 | `dayjs` + timezone selector (6 zonas) | 1s interval |
| Clima | Col 10/24 | OpenWeather + WeatherAPI (multi-source) | Manual |
| Cotizaciones Dolar | Col 24/24 | DolarAPI (7 casas: blue, oficial, bolsa, CCL, tarjeta, cripto, mayorista) | 60s auto |
| Criptomonedas | Col 24/24 | CoinGecko (BTC, ETH, etc. en USD + ARS) | 60s auto |
| Noticias Financieras | Col 14/24 | RSS Ambito Financiero (economia + finanzas), max 8 items | Manual |
| Proyectos Recientes | Col 10/24 | SQLite project store, top 5 por updatedAt | Manual |

### Problemas identificados

1. **Layout estatico**: `Row`/`Col` de Ant Design, sin reordenamiento ni resize
2. **Sin persistencia**: El dashboard se resetea en cada visita
3. **News monofuente**: Solo Ambito Financiero (2 feeds RSS), sin filtros por categoria
4. **Sin jerarquia visual**: Todas las cards tienen el mismo peso visual (`#1c1c1c`)
5. **Sin herramientas interactivas**: No hay calculadora, acciones rapidas, ni monitoreo
6. **Componente monolitico**: Todo en un solo archivo, dificil de extender

---

## 1. Sistema de Layout y Priorizacion

### 1.1 Libreria: `react-grid-layout`

```bash
cd web && npm install react-grid-layout @types/react-grid-layout
```

**Justificacion**: Es la libreria de referencia para grids draggable en React. Soporta:
- Drag-and-drop nativo
- Resize con handles
- Breakpoints responsivos (`ResponsiveGridLayout`)
- Serializable a JSON (perfecto para persistencia)
- ~25KB gzipped, sin dependencias pesadas
- Compatible con React 19

**Alternativas descartadas**:
- `@dnd-kit/core`: Mas bajo nivel, requiere construir el grid desde cero
- `muuri`: No es React-native, requiere wrappers
- `gridstack`: Mas pesado, orientado a jQuery

### 1.2 Grid de 12 Columnas

```
┌──────────────────────────────────────────────────────────────┐
│                    GRID: 12 columnas                         │
│  rowHeight: 80px  |  margin: [16, 16]  |  breakpoints:      │
│  lg: 1200px (12 cols)                                        │
│  md: 996px  (10 cols)                                        │
│  sm: 768px  (6 cols)                                         │
│  xs: 480px  (4 cols)                                         │
│  xxs: 0px   (2 cols)                                         │
└──────────────────────────────────────────────────────────────┘
```

### 1.3 Jerarquia Visual: Tres Niveles de Card

```
NIVEL          TAMAÑO DEFAULT     rowHeight    BACKGROUND       BORDER
─────────────────────────────────────────────────────────────────────────
Hero/Focus     w:12  h:4          320px        #1a1a1a          1px solid #1668dc (accent izq)
               (ancho completo)                                  box-shadow: 0 0 20px rgba(22,104,220,0.08)

Standard       w:4-6 h:3          240px        #1c1c1c          1px solid #303030
               (medio)                                           border-radius: 8px

Compact/Mini   w:2-3 h:2          160px        #1f1f1f          1px solid #252525
               (widget)                                          border-radius: 6px
```

**Ejemplo de layout default (primera visita)**:

```
┌─────────────────────────────────────────┬──────────────────┐
│                                         │                  │
│           NOTICIAS (Hero)               │   CLIMA          │
│           w:8 h:4                       │   (Standard)     │
│                                         │   w:4 h:4        │
│                                         │                  │
├───────────────┬─────────────────────────┼──────────────────┤
│  HORA         │   COTIZACIONES DOLAR    │  CONVERTER       │
│  (Compact)    │   (Standard)            │  (Compact)       │
│  w:2 h:2      │   w:7 h:3              │  w:3 h:2         │
│               │                         │                  │
├───────────────┼─────────┬───────────────┼──────────────────┤
│  QUICK        │  CRYPTO │  PROYECTOS    │  SYSTEM MON.     │
│  ACTIONS      │  (Std)  │  (Standard)   │  (Compact)       │
│  (Compact)    │  w:4 h:3│  w:4 h:3      │  w:2 h:3         │
│  w:2 h:3      │         │               │                  │
└───────────────┴─────────┴───────────────┴──────────────────┘
```

### 1.4 Componente DashboardCard (wrapper)

Cada card se wrappea con un componente que agrega:
- Header con titulo, icono, nivel visual, y boton de refresh
- Indicador de nivel (borde lateral coloreado para Hero)
- Handle de drag visible solo en Edit Mode
- Badge de "live" para cards con auto-refresh

```typescript
// web/src/components/dashboard/DashboardCard.tsx

interface DashboardCardProps {
  title: string;
  icon: React.ReactNode;
  level: "hero" | "standard" | "compact";
  refreshing?: boolean;
  onRefresh?: () => void;
  liveInterval?: number; // si tiene auto-refresh, mostrar badge
  editMode?: boolean;
  children: React.ReactNode;
}
```

**Estilos por nivel**:

| Propiedad | Hero | Standard | Compact |
|-----------|------|----------|---------|
| Background | `#1a1a1a` | `#1c1c1c` | `#1f1f1f` |
| Titulo font-size | 16px bold | 14px semibold | 13px medium |
| Padding | 20px | 16px | 12px |
| Border-left | 3px solid `#1668dc` | none | none |
| Header height | 48px | 40px | 32px |
| Icono tamanio | 22px | 18px | 14px |

---

## 2. Enriquecimiento de Contenido (Feeds)

### 2.1 Agregador de Noticias Multi-Categoria

**Backend: Expandir `src/integrations/news.ts`**

Agregar feeds RSS organizados por categoria:

```typescript
// src/integrations/news.ts

interface RSSFeedConfig {
  url: string;
  source: string;
  category: "finanzas" | "local" | "internacional" | "tecnologia";
}

const RSS_FEEDS: RSSFeedConfig[] = [
  // Finanzas (existentes + nuevos)
  { url: "https://www.ambito.com/rss/economia.xml", source: "Ambito", category: "finanzas" },
  { url: "https://www.ambito.com/rss/finanzas.xml", source: "Ambito", category: "finanzas" },
  { url: "https://www.cronista.com/MN/rss/", source: "Cronista", category: "finanzas" },
  { url: "https://www.infobae.com/feeds/rss/economia/", source: "Infobae", category: "finanzas" },

  // Local (Argentina / Buenos Aires)
  { url: "https://www.infobae.com/feeds/rss/sociedad/", source: "Infobae", category: "local" },
  { url: "https://www.lanacion.com.ar/arc/outboundfeeds/rss/", source: "La Nacion", category: "local" },
  { url: "https://www.pagina12.com.ar/rss/portada", source: "Pagina12", category: "local" },

  // Internacional
  { url: "https://feeds.bbci.co.uk/mundo/rss.xml", source: "BBC Mundo", category: "internacional" },
  { url: "https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/portada", source: "El Pais", category: "internacional" },

  // Tecnologia
  { url: "https://feeds.feedburner.com/TheHackersNews", source: "Hacker News", category: "tecnologia" },
  { url: "https://www.xataka.com/feedburner.xml", source: "Xataka", category: "tecnologia" },
];
```

**Nuevo endpoint con filtro**:

```
GET /api/dashboard/news?category=finanzas    // filtrado
GET /api/dashboard/news                      // todos (actual, pero ampliado)
```

**Modificar `DashboardService.getNews()`** para aceptar `category?: string` y filtrar feeds.

**Nuevo modelo de respuesta**:

```typescript
interface NewsResponseDto {
  items: NewsItem[];         // NewsItem ya tiene .source
  fetchedAt: string;
  categories: string[];      // ["finanzas", "local", "internacional", "tecnologia"]
}

interface NewsItem {
  title: string;
  link: string;
  pubDate: string;
  source: string;
  category: string;          // NUEVO
}
```

**Frontend: NewsCard con pestanias**:

```
┌─────────────────────────────────────────────────────────┐
│ 📰 Noticias                              [🔄] [⚙️]     │
├─────────────────────────────────────────────────────────┤
│ [Todas] [Finanzas] [Local] [Internacional] [Tech]       │
├─────────────────────────────────────────────────────────┤
│ ● Titulo de la noticia 1                   hace 5 min   │
│   Ambito Financiero  [finanzas]                         │
│ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─  │
│ ● Titulo de la noticia 2                   hace 12 min  │
│   BBC Mundo  [internacional]                            │
│ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─  │
│ ● ...                                                   │
└─────────────────────────────────────────────────────────┘
```

Usar `Tabs` de Ant Design dentro de la card. Cada tab hace `fetchNews(category)`.

### 2.2 Contexto Local: Alertas Meteo y Transito

**Card: AlertasLocales (Standard, w:4 h:3)**

Fuentes:
- **SMN (Servicio Meteorologico Nacional)**: RSS alerts `https://ssl.smn.gob.ar/dpd/alarmas.xml`
- **Trafico**: Google Maps Embed o endpoint alternativo para estado de rutas

Implementacion inicial: Un nuevo endpoint `GET /api/dashboard/alerts` que:
1. Fetche RSS del SMN para alertas vigentes en Buenos Aires / GBA Oeste
2. Parsee los items como `{ type: "meteo" | "transito", title, description, severity, zone }`
3. Frontend muestre un listado con iconos y colores por severidad

```
┌──────────────────────────────────┐
│ ⚠️ Alertas Locales         [🔄]  │
├──────────────────────────────────┤
│ 🌧️ Alerta amarilla por tormentas │
│   Buenos Aires - Hasta 22:00    │
│ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ │
│ 🌡️ Ola de calor                  │
│   GBA Oeste - Hasta mañana      │
│ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ │
│ ✅ Sin alertas de transito       │
└──────────────────────────────────┘
```

---

## 3. Herramientas de Utilidad

### 3.1 Quick Actions (Compact, w:2 h:3)

Card de accesos rapidos con botones configurables. Cada accion ejecuta un comando o navega.

```
┌──────────────────────────┐
│ ⚡ Acciones Rapidas       │
├──────────────────────────┤
│ [🔄 Re-analizar todos]    │
│ [📋 Nueva Tarea]          │
│ [💬 Chat con proyecto]    │
│ [📝 Nota rapida]          │
│ [🔍 Buscar en proyectos]  │
└──────────────────────────┘
```

**Implementacion**:
- No requiere backend nuevo
- Los botones disparan callbacks hacia el App.tsx (cambio de tab, apertura de modales)
- Las notas rapidas se guardan en localStorage
- Configurable: el usuario puede elegir que acciones mostrar (persistido en dashboard config)

**Acciones disponibles**:

| Accion | Handler |
|--------|---------|
| Re-analizar todos los proyectos | Loop `analyzeProject()` por cada proyecto |
| Nueva Tarea | `setActiveTab("workspace")` + abrir modal |
| Chat con proyecto | `setActiveTab("chat")` + seleccionar proyecto |
| Nota rapida | Modal con `TextArea`, guarda en localStorage |
| Buscar en proyectos | Input que filtra proyectos por nombre |

### 3.2 Calculadora de Conversion ARS-USD (Compact, w:3 h:2)

Usa los datos existentes de `crypto.dolares` para conversion en tiempo real.

```
┌──────────────────────────────────────┐
│ 💱 Conversor                          │
├──────────────────────────────────────┤
│ Tipo: [Blue ▾]                        │
│                                       │
│    ARS  [___________]                 │
│     ↕                                 │
│    USD  [___________]                 │
│                                       │
│  1 USD = $1.250 (compra)              │
│  1 USD = $1.280 (venta)              │
└──────────────────────────────────────┘
```

**Implementacion**:
- Componente puro frontend, sin backend nuevo
- Select con las casas disponibles (`crypto.dolares.map(d => d.casa)`)
- Dos inputs numericos vinculados: al cambiar uno, recalcula el otro
- Usa `d.compra` para USD->ARS y `d.venta` para ARS->USD
- Se actualiza automaticamente cuando `crypto` state se refresca (cada 60s)

### 3.3 Monitoreo de Sistema (Compact, w:2 h:3)

Mini-panel con indicadores de salud del sistema AEGIS.

```
┌───────────────────────────┐
│ 🖥️ Sistema           [🔄] │
├───────────────────────────┤
│ API:        ● Online      │
│ LMStudio:   ● Online      │
│ Gemini:     ○ Sin API Key │
│ Claude:     ● Online      │
│ DB:         ● 2.3 MB      │
│ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ │
│ Proyectos:  12            │
│ Tareas:     47            │
│ Epicas:     8             │
└───────────────────────────┘
```

**Backend**: Nuevo endpoint `GET /api/dashboard/system-status`

```typescript
// src/server/dashboard/system-status.dto.ts

interface SystemStatusDto {
  api: { status: "online"; uptimeSeconds: number };
  llms: { name: string; status: "online" | "no_key" | "offline"; tier: string }[];
  database: { sizeBytes: number; path: string };
  counts: { projects: number; tasks: number; epics: number };
}
```

**Implementacion backend**:
- API: `process.uptime()`
- LLMs: check si la env var existe para cada adapter, try ping LMStudio
- Database: `fs.stat()` del archivo `aegis.db`
- Counts: query count desde los stores

---

## 4. Configuracion y Persistencia

### 4.1 Esquema JSON: DashboardConfig

```typescript
interface DashboardWidgetConfig {
  /** ID unico del widget */
  id: string;
  /** Tipo del widget (determina que componente renderizar) */
  type: "clock" | "weather" | "dolar" | "crypto" | "news"
       | "projects" | "quick-actions" | "converter" | "system-monitor"
       | "alerts";
  /** Nivel visual */
  level: "hero" | "standard" | "compact";
  /** Visible o no */
  visible: boolean;
  /** Configuracion especifica del widget */
  settings: Record<string, unknown>;
}

interface DashboardLayoutItem {
  /** ID del widget (referencia a DashboardWidgetConfig.id) */
  i: string;
  /** Posicion X en la grilla (0-11) */
  x: number;
  /** Posicion Y */
  y: number;
  /** Ancho en columnas (1-12) */
  w: number;
  /** Alto en filas */
  h: number;
  /** Minimos para resize */
  minW?: number;
  minH?: number;
  maxW?: number;
  maxH?: number;
  /** Impedir drag/resize (para widgets fijos) */
  static?: boolean;
}

interface DashboardConfig {
  version: 1;
  /** Layouts por breakpoint (react-grid-layout format) */
  layouts: {
    lg: DashboardLayoutItem[];
    md: DashboardLayoutItem[];
    sm: DashboardLayoutItem[];
  };
  /** Configuracion de cada widget */
  widgets: DashboardWidgetConfig[];
  /** Ultima modificacion */
  updatedAt: string;
}
```

### 4.2 Persistencia: Dual (LocalStorage + DB)

**Primera fase: LocalStorage** (sin cambios al backend)

```typescript
const DASHBOARD_CONFIG_KEY = "aegis.dashboardConfig.v1";

function loadDashboardConfig(): DashboardConfig {
  const raw = localStorage.getItem(DASHBOARD_CONFIG_KEY);
  if (raw) return JSON.parse(raw);
  return DEFAULT_DASHBOARD_CONFIG;
}

function saveDashboardConfig(config: DashboardConfig): void {
  config.updatedAt = new Date().toISOString();
  localStorage.setItem(DASHBOARD_CONFIG_KEY, JSON.stringify(config));
}
```

**Segunda fase: Backend** (migration v6)

Agregar tabla `dashboard_configs` en SQLite:

```sql
CREATE TABLE IF NOT EXISTS dashboard_configs (
  id TEXT PRIMARY KEY DEFAULT 'default',
  config TEXT NOT NULL,  -- JSON stringified DashboardConfig
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```

Endpoints:
- `GET /api/dashboard/config` -> devuelve DashboardConfig
- `PUT /api/dashboard/config` -> guarda DashboardConfig

Esto permite sync entre dispositivos en el futuro.

### 4.3 Edit Mode

**Flujo de usuario**:

```
  Estado Normal                    Edit Mode
  ─────────────                    ─────────
  Cards estaticas                  Cards con borde punteado
  Sin drag handles                 Drag handles visibles (⣿)
  Sin resize handles               Resize handles en esquinas
  Click ejecuta accion             Click no ejecuta accion interna
                                   Toolbar flotante:
                                   [Guardar] [Cancelar] [Reset Default]
                                   [+ Agregar Widget]
```

**Toggle de Edit Mode**:

Un boton en el header del Dashboard:

```
┌────────────────────────────────────────────────────────────┐
│ Dashboard                                    [✏️ Editar]   │
└────────────────────────────────────────────────────────────┘
```

Al entrar en Edit Mode:
- Se clona el `DashboardConfig` actual como snapshot (para cancelar)
- Las cards muestran drag handle (icono `⣿` arriba a la izquierda)
- Se habilita resize (handles en esquina inferior derecha)
- Aparece un panel flotante inferior con:
  - **Guardar**: Persiste el layout actual en localStorage/DB
  - **Cancelar**: Restaura el snapshot
  - **Reset**: Vuelve a `DEFAULT_DASHBOARD_CONFIG`
  - **+ Widget**: Modal con lista de widgets disponibles para agregar

**Estado visual en Edit Mode**:

```css
/* Card en edit mode */
.dashboard-card-editing {
  border: 1px dashed #1668dc;
  opacity: 0.95;
  cursor: grab;
}

.dashboard-card-editing:active {
  cursor: grabbing;
}

/* Drag handle */
.drag-handle {
  cursor: grab;
  color: #555;
  font-size: 16px;
  padding: 4px;
}

/* Resize handle */
.react-resizable-handle {
  background: #1668dc;
  width: 12px;
  height: 12px;
  border-radius: 2px;
}
```

---

## 5. Estructura de Componentes

### Arbol de archivos propuesto

```
web/src/components/dashboard/
├── DashboardContainer.tsx      ← Reemplaza Dashboard.tsx
├── DashboardCard.tsx           ← Wrapper con nivel visual + edit mode
├── EditModeToolbar.tsx         ← Barra flotante de edicion
├── AddWidgetModal.tsx          ← Modal para agregar widgets
├── useDashboardConfig.ts       ← Hook: load/save/edit mode state
│
├── widgets/
│   ├── ClockWidget.tsx         ← Hora mundial (Compact)
│   ├── WeatherWidget.tsx       ← Clima (Standard)
│   ├── DolarWidget.tsx         ← Cotizaciones Dolar (Standard/Hero)
│   ├── CryptoWidget.tsx        ← Criptomonedas (Standard)
│   ├── NewsWidget.tsx          ← Noticias multi-categoria (Hero)
│   ├── ProjectsWidget.tsx      ← Proyectos Recientes (Standard)
│   ├── QuickActionsWidget.tsx  ← Acciones Rapidas (Compact)
│   ├── ConverterWidget.tsx     ← Conversor ARS-USD (Compact)
│   ├── SystemMonitorWidget.tsx ← Monitor del sistema (Compact)
│   └── AlertsWidget.tsx        ← Alertas locales (Standard)
│
└── widgetRegistry.ts           ← Mapa type -> componente + metadata
```

### Widget Registry

```typescript
// web/src/components/dashboard/widgetRegistry.ts

interface WidgetRegistryEntry {
  type: string;
  label: string;
  icon: React.ReactNode;
  component: React.ComponentType<WidgetProps>;
  defaultLevel: "hero" | "standard" | "compact";
  defaultSize: { w: number; h: number };
  minSize: { w: number; h: number };
  maxSize?: { w: number; h: number };
}

const WIDGET_REGISTRY: WidgetRegistryEntry[] = [
  {
    type: "news",
    label: "Noticias",
    icon: <ReadOutlined />,
    component: NewsWidget,
    defaultLevel: "hero",
    defaultSize: { w: 8, h: 4 },
    minSize: { w: 4, h: 3 },
  },
  {
    type: "weather",
    label: "Clima",
    icon: <CloudOutlined />,
    component: WeatherWidget,
    defaultLevel: "standard",
    defaultSize: { w: 4, h: 4 },
    minSize: { w: 3, h: 3 },
  },
  {
    type: "clock",
    label: "Hora Mundial",
    icon: <ClockCircleOutlined />,
    component: ClockWidget,
    defaultLevel: "compact",
    defaultSize: { w: 2, h: 2 },
    minSize: { w: 2, h: 2 },
    maxSize: { w: 4, h: 3 },
  },
  // ... etc para cada widget
];
```

### DashboardContainer (componente principal)

```typescript
// Pseudocodigo de DashboardContainer.tsx

function DashboardContainer({ onOpenProject }) {
  const {
    config, layouts, editMode,
    enterEditMode, exitEditMode, saveConfig,
    cancelEdit, resetToDefault, addWidget, removeWidget,
  } = useDashboardConfig();

  // Datos compartidos (se levantan una vez y se pasan a widgets)
  const [crypto, setCrypto] = useState(null);
  const [weather, setWeather] = useState(null);
  // ... etc

  return (
    <>
      {/* Header con toggle de edit mode */}
      <DashboardHeader
        editMode={editMode}
        onToggleEdit={() => editMode ? exitEditMode() : enterEditMode()}
      />

      {/* Grid */}
      <ResponsiveGridLayout
        layouts={layouts}
        breakpoints={{ lg: 1200, md: 996, sm: 768, xs: 480, xxs: 0 }}
        cols={{ lg: 12, md: 10, sm: 6, xs: 4, xxs: 2 }}
        rowHeight={80}
        margin={[16, 16]}
        isDraggable={editMode}
        isResizable={editMode}
        draggableHandle=".drag-handle"
        onLayoutChange={(layout, allLayouts) => {
          if (editMode) updateLayouts(allLayouts);
        }}
      >
        {config.widgets
          .filter(w => w.visible)
          .map(widget => (
            <div key={widget.id}>
              <DashboardCard
                title={getWidgetTitle(widget.type)}
                level={widget.level}
                editMode={editMode}
                onRemove={() => removeWidget(widget.id)}
              >
                <WidgetRenderer
                  type={widget.type}
                  settings={widget.settings}
                  crypto={crypto}
                  weather={weather}
                  onOpenProject={onOpenProject}
                />
              </DashboardCard>
            </div>
          ))}
      </ResponsiveGridLayout>

      {/* Edit mode toolbar */}
      {editMode && (
        <EditModeToolbar
          onSave={saveConfig}
          onCancel={cancelEdit}
          onReset={resetToDefault}
          onAddWidget={() => setShowAddModal(true)}
        />
      )}
    </>
  );
}
```

---

## 6. Guia de Diseno Visual

### Paleta: Aluminio y Antracita

Mantenemos la estetica actual y la refinamos:

```
NOMBRE              HEX         USO
──────────────────────────────────────────────────
Void                #0a0a0a     Fondo principal (layout)
Antracita           #141414     Container, sidebar
Carbono             #1a1a1a     Hero cards background
Grafito             #1c1c1c     Standard cards background
Plomo               #1f1f1f     Compact cards, elevated
Aluminio Oscuro     #252525     Cards internas (sub-cards)
Borde               #303030     Bordes por defecto
Borde Sutil         #252525     Bordes compact cards
Texto               #e5e5e5     Texto principal
Texto Secundario    #a3a3a3     Labels, timestamps
Texto Terciario     #666666     Placeholders, hints
Accent Primario     #1668dc     Botones, bordes hero, edit mode
Accent Success      #52c41a     Online, positivo
Accent Warning      #faad14     Alertas, reloj
Accent Error        #ff4d4f     Offline, critico
Accent Info         #1890ff     Links, iconos
```

### Tipografia

| Elemento | Font | Tamano | Weight | Color |
|----------|------|--------|--------|-------|
| Dashboard title | System (Ant Design) | 20px | 600 | `#e5e5e5` |
| Card title (Hero) | System | 16px | 600 | `#e5e5e5` |
| Card title (Standard) | System | 14px | 600 | `#e5e5e5` |
| Card title (Compact) | System | 13px | 500 | `#a3a3a3` |
| Valor principal | Monospace | 28px | 700 | `#e5e5e5` |
| Valor secundario | System | 14px | 600 | `#e5e5e5` |
| Label | System | 12px | 400 | `#a3a3a3` |
| Timestamp | System | 11px | 400 | `#666666` |

### Iconografia

Usar exclusivamente `@ant-design/icons` (ya instalado). Iconos relevantes:

| Widget | Icono |
|--------|-------|
| Noticias | `ReadOutlined` |
| Clima | `CloudOutlined` |
| Reloj | `ClockCircleOutlined` |
| Dolar | `DollarOutlined` |
| Crypto | `StockOutlined` (o caracter ₿) |
| Quick Actions | `ThunderboltOutlined` |
| Conversor | `SwapOutlined` |
| Sistema | `DesktopOutlined` |
| Alertas | `AlertOutlined` |
| Proyectos | `ProjectOutlined` |

### Animaciones (sutiles)

- **Card hover**: `transform: translateY(-2px)` + `box-shadow` sutil, 200ms ease
- **Data refresh**: Icono `ReloadOutlined` gira (`spin`) durante fetch
- **Valor cambia**: Flash de color breve (verde si subio, rojo si bajo) en precios
- **Edit mode enter/exit**: `transition: border-color 300ms, opacity 300ms`
- **Widget add**: `fadeIn` 200ms
- **Widget remove**: `fadeOut` 150ms

### Responsive

| Breakpoint | Columnas | Comportamiento |
|------------|----------|----------------|
| >= 1200px | 12 | Layout completo, Hero de ancho completo |
| 996-1199px | 10 | Cards se reorganizan, Hero pierde 2 cols |
| 768-995px | 6 | Stack vertical, Hero y Standard de ancho completo |
| 480-767px | 4 | Todo apilado, Compact side-by-side |
| < 480px | 2 | Una columna, todo apilado |

---

## 7. Plan de Implementacion por Fases

### Fase 1: Infraestructura del Grid (estimacion: 1 sesion)

1. `npm install react-grid-layout @types/react-grid-layout` en `web/`
2. Crear `web/src/components/dashboard/` con:
   - `DashboardCard.tsx`
   - `useDashboardConfig.ts` (localStorage)
   - `widgetRegistry.ts`
3. Migrar los 6 widgets actuales a componentes individuales
4. Crear `DashboardContainer.tsx` con `ResponsiveGridLayout`
5. Actualizar `App.tsx` para usar `DashboardContainer`
6. Verificar que el dashboard existente funcione identico con el nuevo grid

### Fase 2: Edit Mode + Persistencia (1 sesion)

1. `EditModeToolbar.tsx`
2. `AddWidgetModal.tsx`
3. Logica de edit mode en `useDashboardConfig.ts`
4. `DEFAULT_DASHBOARD_CONFIG` con el layout de la seccion 1.3
5. Persistencia localStorage
6. Boton de edicion en header

### Fase 3: Nuevos Widgets (1-2 sesiones)

1. `ConverterWidget.tsx` (puro frontend, usa datos existentes)
2. `QuickActionsWidget.tsx` (callbacks al App.tsx)
3. Expandir `news.ts` con multi-categoria + endpoint con filtro
4. `NewsWidget.tsx` con pestanias de filtro
5. Backend `GET /api/dashboard/system-status`
6. `SystemMonitorWidget.tsx`

### Fase 4: Alertas + Refinamiento (1 sesion)

1. Backend `GET /api/dashboard/alerts` (RSS SMN)
2. `AlertsWidget.tsx`
3. Persistencia en SQLite (migration v6, tabla `dashboard_configs`)
4. Polish visual: animaciones, responsive fine-tuning

---

## 8. Dependencias Nuevas

| Paquete | Version | Tamano | Justificacion |
|---------|---------|--------|---------------|
| `react-grid-layout` | ^1.5.0 | ~25KB gzip | Drag-and-drop grid, standard de facto para dashboards React |
| `@types/react-grid-layout` | ^1.5.0 | dev only | TypeScript types |

**Total de nuevas deps**: 1 runtime + 1 dev. Minimalista.

No se requieren libs adicionales: Ant Design, dayjs, y react ya cubren charts basicos, iconos, tabs, modals, inputs, etc.

---

## 9. Metricas de Exito

| Metrica | Antes | Despues |
|---------|-------|---------|
| Widgets disponibles | 6 | 10 |
| Layouts posibles | 1 (fijo) | Infinitos (usuario configura) |
| Fuentes de noticias | 2 RSS | 11+ RSS multi-categoria |
| Persistencia | Ninguna | LocalStorage + SQLite |
| Interactividad | Solo refresh | Drag, resize, convert, quick actions |
| Tiempo al dato util | Scroll manual | Jerarquia visual, Hero al tope |
