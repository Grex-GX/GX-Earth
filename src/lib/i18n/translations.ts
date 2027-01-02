import type { AppLanguage } from "@/lib/settings/config-store";

export type TranslationDictionary = {
  landing: {
    exploreWord: string;
    earthWord: string;
    subtitle: string;
    enter: string;
    installApp: string;
    systemOnline: string;
    offlineCached: string;
  };
  nav: {
    exit: string;
    layers: string;
    settings: string;
    developer: string;
    handTracking: string;
    dragPanel: string;
    close: string;
    save: string;
    saved: string;
    reset: string;
  };
  layers: {
    title: string;
    realMode: string;
    demoMode: string;
    realNotice: string;
    demoNotice: string;
    aircraft: string;
    satellites: string;
    rockets: string;
    cables: string;
    statusStandby: string;
    statusDemoSimulated: string;
    statusLiveTelemetry: string;
    statusCachedStale: string;
    statusConnecting: string;
    statusOffline: string;
    statusUnavailable: string;
    enableAll: string;
    disableAll: string;
    footerHint: string;
  };
  settings: {
    title: string;
    tabGeneral: string;
    tabAppearance: string;
    tabDemo: string;
    language: string;
    defaultDataMode: string;
    rotationSection: string;
    resetRotation: string;
    autoRotation: string;
    rotationSpeed: string;
    rotationDirection: string;
    directionCounterclockwise: string;
    directionClockwise: string;
    pauseRotation: string;
    resumeRotation: string;
    handTrackingSection: string;
    autoExpandPanel: string;
    showReticle: string;
    interfaceSection: string;
    showHoverTooltips: string;
    enableShortcuts: string;
    developerSection: string;
    developerMode: string;
    developerHint: string;
    resetLayout: string;
    resetAll: string;
    resetColors: string;
    resetLighting: string;
    citiesToggle: string;
    bordersToggle: string;
    trailsToggle: string;
    lightingSection: string;
    cityIntensity: string;
    cityOpacity: string;
    borderOpacity: string;
    atmosphereGlow: string;
    trajectoryOpacity: string;
    sceneBrightness: string;
    markerSizesSection: string;
    aircraftMarkerSize: string;
    satelliteMarkerSize: string;
    resetMarkerSizes: string;
    transparencySection: string;
    resetTransparency: string;
    profileDepth: string;
    profileHolographic: string;
    profileXray: string;
    profileCustom: string;
    earthOceanOpacity: string;
    earthContinentOpacity: string;
    rearAircraftOpacity: string;
    rearSatelliteOpacity: string;
    rearOrbitOpacity: string;
    colorsSection: string;
    colorAircraft: string;
    colorSatellites: string;
    colorRockets: string;
    colorCables: string;
    colorCities: string;
    colorTrajectories: string;
    colorBorders: string;
    colorAtmosphere: string;
    demoBannerActive: string;
    demoBannerInactive: string;
    demoAircraft: string;
    demoSatellites: string;
    demoRockets: string;
    demoCables: string;
    footerNote: string;
  };
  entities: {
    aircraft: string;
    satellite: string;
    rocket: string;
    cable: string;
    focus: string;
    follow: string;
    following: string;
    focusPad: string;
    trackAscent: string;
    focusCorridor: string;
    landingStations: string;
    flightTrajectory: string;
    orbitalTrack: string;
    altitude: string;
    groundSpeed: string;
    heading: string;
    vertical: string;
    squawk: string;
    velocity: string;
    inclination: string;
    period: string;
    operator: string;
    capacity: string;
    rfs: string;
    length: string;
    agency: string;
    targetOrbit: string;
    azimuth: string;
    ascentProgress: string;
  };
  gesture: {
    title: string;
    start: string;
    stop: string;
    off: string;
    initializing: string;
    searching: string;
    calibrating: string;
    active: string;
    lost: string;
    error: string;
    neutral: string;
    zoomIn: string;
    zoomOut: string;
    pinchRotate: string;
    swipeRotate: string;
  };
  developer: {
    title: string;
    experimentalBadge: string;
    perfSection: string;
    entitiesSection: string;
    providersSection: string;
    renderingSection: string;
    experimentalSection: string;
    fps: string;
    renderingFps: string;
    handTrackingFps: string;
    networkLatency: string;
    frameTime: string;
    memory: string;
    dpr: string;
    drawCalls: string;
    triangles: string;
    cameraDist: string;
    cameraCoord: string;
    activeLayers: string;
    visibleVsGenerated: string;
    mode: string;
    latency: string;
    cache: string;
    lastUpdate: string;
    diagnosticOverlay: string;
    cameraMetrics: string;
    presetDefault: string;
    presetHigh: string;
    presetMax: string;
    resetExperimental: string;
    aircraftDiagSection: string;
    satelliteDiagSection: string;
    pipelineCounts: string;
    dupAndOverlaps: string;
    updateCpuAndRtt: string;
    regionalDistribution: string;
    orbitalRegimes: string;
    markerScale: string;
  };
};

const EN: TranslationDictionary = {
  landing: {
    exploreWord: "EXPLORE",
    earthWord: "EARTH",
    subtitle: "One planet. Infinite perspective.",
    enter: "Enter",
    installApp: "Install app",
    systemOnline: "System online",
    offlineCached: "Offline · cached",
  },
  nav: {
    exit: "Exit",
    layers: "Layers",
    settings: "Settings",
    developer: "Dev",
    handTracking: "Hand tracking",
    dragPanel: "Drag panel",
    close: "Close",
    save: "Save",
    saved: "Saved",
    reset: "Reset",
  },
  layers: {
    title: "Data Layers",
    realMode: "REAL",
    demoMode: "DEMO",
    realNotice: "REAL mode uses live providers only. Unavailable feeds are never fabricated.",
    demoNotice: "DEMO mode uses geographically coherent synthetic simulation with zero API calls.",
    aircraft: "Aircraft",
    satellites: "Satellites",
    rockets: "Rockets & Launches",
    cables: "Submarine Cables",
    statusStandby: "STANDBY",
    statusDemoSimulated: "DEMO · SIMULATED",
    statusLiveTelemetry: "LIVE TELEMETRY",
    statusCachedStale: "CACHED · STALE",
    statusConnecting: "CONNECTING",
    statusOffline: "OFFLINE",
    statusUnavailable: "FEED UNAVAILABLE",
    enableAll: "Enable all",
    disableAll: "Disable all",
    footerHint: "L layers · S settings · D dev · F focus",
  },
  settings: {
    title: "Settings",
    tabGeneral: "GENERAL",
    tabAppearance: "APPEARANCE",
    tabDemo: "DEMO",
    language: "Language",
    defaultDataMode: "Default data mode",
    rotationSection: "Earth rotation",
    resetRotation: "Reset",
    autoRotation: "Automatic rotation",
    rotationSpeed: "Rotation speed",
    rotationDirection: "Rotation direction",
    directionCounterclockwise: "Counterclockwise",
    directionClockwise: "Clockwise",
    pauseRotation: "Pause rotation",
    resumeRotation: "Resume rotation",
    handTrackingSection: "Hand tracking",
    autoExpandPanel: "Auto-expand hand panel",
    showReticle: "Show targeting reticle",
    interfaceSection: "Interface",
    showHoverTooltips: "Aircraft hover tooltips",
    enableShortcuts: "Keyboard shortcuts",
    developerSection: "Developer environment",
    developerMode: "Developer mode",
    developerHint: "Exposes FPS, rendering stats, provider latency, and density stress presets.",
    resetLayout: "Reset layout",
    resetAll: "Reset all",
    resetColors: "Reset colors",
    resetLighting: "Reset lighting",
    citiesToggle: "Cities",
    bordersToggle: "Borders",
    trailsToggle: "Trails",
    lightingSection: "Earth & Glow",
    cityIntensity: "City light intensity",
    cityOpacity: "City light opacity",
    borderOpacity: "Border opacity",
    atmosphereGlow: "Atmosphere glow",
    trajectoryOpacity: "Trajectory opacity",
    sceneBrightness: "Scene brightness",
    markerSizesSection: "Marker sizes",
    aircraftMarkerSize: "Aircraft marker size",
    satelliteMarkerSize: "Satellite marker size",
    resetMarkerSizes: "Reset sizes",
    transparencySection: "Holographic transparency",
    resetTransparency: "Reset",
    profileDepth: "DEPTH",
    profileHolographic: "HOLOGRAPHIC",
    profileXray: "X-RAY",
    profileCustom: "Custom",
    earthOceanOpacity: "Earth ocean opacity",
    earthContinentOpacity: "Continent opacity",
    rearAircraftOpacity: "Rear aircraft visibility",
    rearSatelliteOpacity: "Rear satellite visibility",
    rearOrbitOpacity: "Rear orbital paths",
    colorsSection: "Color customization",
    colorAircraft: "Aircraft",
    colorSatellites: "Satellites",
    colorRockets: "Rockets",
    colorCables: "Submarine cables",
    colorCities: "City lights",
    colorTrajectories: "Trajectories",
    colorBorders: "Borders",
    colorAtmosphere: "Atmosphere",
    demoBannerActive: "DEMO active: sliders dynamically slice pre-built pools without recreating entities.",
    demoBannerInactive: "REAL active: density sliders only govern DEMO mode. Real feeds are never fabricated.",
    demoAircraft: "Aircraft (DEMO)",
    demoSatellites: "Satellites (DEMO)",
    demoRockets: "Rockets (DEMO)",
    demoCables: "Submarine cables (DEMO)",
    footerNote: "Settings persist locally · Drag desktop panels by header grip",
  },
  entities: {
    aircraft: "Aircraft",
    satellite: "Satellite",
    rocket: "Launch",
    cable: "Submarine Cable",
    focus: "Focus",
    follow: "Follow",
    following: "Following",
    focusPad: "Focus Pad",
    trackAscent: "Track Ascent",
    focusCorridor: "Focus Corridor",
    landingStations: "Landing stations",
    flightTrajectory: "Flight trajectory",
    orbitalTrack: "Orbital track",
    altitude: "Altitude",
    groundSpeed: "Ground speed",
    heading: "Heading",
    vertical: "Vertical",
    squawk: "Squawk",
    velocity: "Velocity",
    inclination: "Inclination",
    period: "Period",
    operator: "Operator",
    capacity: "Capacity",
    rfs: "RFS",
    length: "Length",
    agency: "Agency",
    targetOrbit: "Target orbit",
    azimuth: "Azimuth",
    ascentProgress: "Ascent progress",
  },
  gesture: {
    title: "Hand tracking",
    start: "Start tracking",
    stop: "Stop tracking",
    off: "Camera off",
    initializing: "Initializing",
    searching: "Awaiting hands",
    calibrating: "Calibrating",
    active: "Tracking active",
    lost: "Hands lost",
    error: "Camera error",
    neutral: "Neutral",
    zoomIn: "Zoom in",
    zoomOut: "Zoom out",
    pinchRotate: "Pinch rotate",
    swipeRotate: "Swipe rotate",
  },
  developer: {
    title: "Developer Mode",
    experimentalBadge: "EXPERIMENTAL",
    perfSection: "Performance",
    entitiesSection: "Entities",
    providersSection: "Data Providers",
    renderingSection: "Rendering",
    experimentalSection: "Experimental",
    fps: "FPS",
    renderingFps: "Rendering FPS",
    handTrackingFps: "Hand Tracking FPS",
    networkLatency: "Network Latency",
    frameTime: "Frame time",
    memory: "JS Heap",
    dpr: "DPR",
    drawCalls: "Draw calls",
    triangles: "Triangles",
    cameraDist: "Camera dist",
    cameraCoord: "Camera focus",
    activeLayers: "Active layers",
    visibleVsGenerated: "Visible / Pool",
    mode: "Mode",
    latency: "Latency",
    cache: "Cache",
    lastUpdate: "Updated",
    diagnosticOverlay: "HUD telemetry strip",
    cameraMetrics: "Show camera metrics",
    presetDefault: "Default",
    presetHigh: "High",
    presetMax: "Max",
    resetExperimental: "Reset experimental",
    aircraftDiagSection: "Aircraft Diagnostics",
    satelliteDiagSection: "Satellite Diagnostics",
    pipelineCounts: "Recv / Uniq / Rend",
    dupAndOverlaps: "Dup / Filt / Ovlp",
    updateCpuAndRtt: "Step CPU / RTT",
    regionalDistribution: "Regional distribution",
    orbitalRegimes: "Orbital altitude regimes",
    markerScale: "Scale",
  },
};

const ES: TranslationDictionary = {
  landing: {
    exploreWord: "EXPLORA",
    earthWord: "LA TIERRA",
    subtitle: "Un planeta. Perspectiva infinita.",
    enter: "Entrar",
    installApp: "Instalar app",
    systemOnline: "Sistema en línea",
    offlineCached: "Sin conexión · caché",
  },
  nav: {
    exit: "Salir",
    layers: "Capas",
    settings: "Ajustes",
    developer: "Dev",
    handTracking: "Manos",
    dragPanel: "Arrastrar panel",
    close: "Cerrar",
    save: "Guardar",
    saved: "Guardado",
    reset: "Restablecer",
  },
  layers: {
    title: "Capas de Datos",
    realMode: "REAL",
    demoMode: "DEMO",
    realNotice: "El modo REAL usa solo proveedores reales. Nunca inventa datos faltantes.",
    demoNotice: "El modo DEMO usa simulación sintética global sin llamadas externas.",
    aircraft: "Aviones",
    satellites: "Satélites",
    rockets: "Cohetes y Lanzamientos",
    cables: "Cables Submarinos",
    statusStandby: "EN ESPERA",
    statusDemoSimulated: "DEMO · SIMULADO",
    statusLiveTelemetry: "TELEMETRÍA EN VIVO",
    statusCachedStale: "CACHÉ · ANTIGUO",
    statusConnecting: "CONECTANDO",
    statusOffline: "SIN CONEXIÓN",
    statusUnavailable: "NO DISPONIBLE",
    enableAll: "Activar todas",
    disableAll: "Desactivar todas",
    footerHint: "L capas · S ajustes · D dev · F enfocar",
  },
  settings: {
    title: "Ajustes",
    tabGeneral: "GENERAL",
    tabAppearance: "APARIENCIA",
    tabDemo: "DEMO",
    language: "Idioma",
    defaultDataMode: "Modo predeterminado",
    rotationSection: "Rotación terrestre",
    resetRotation: "Restablecer",
    autoRotation: "Rotación automática",
    rotationSpeed: "Velocidad de rotación",
    rotationDirection: "Dirección de rotación",
    directionCounterclockwise: "Antihorario",
    directionClockwise: "Horario",
    pauseRotation: "Pausar rotación",
    resumeRotation: "Reanudar rotación",
    handTrackingSection: "Seguimiento manual",
    autoExpandPanel: "Abrir panel automáticamente",
    showReticle: "Mostrar retícula central",
    interfaceSection: "Interfaz",
    showHoverTooltips: "Etiquetas al pasar el ratón",
    enableShortcuts: "Atajos de teclado",
    developerSection: "Entorno de desarrollo",
    developerMode: "Modo desarrollador",
    developerHint: "Muestra FPS, métricas WebGL, latencia de APIs y pruebas de densidad.",
    resetLayout: "Restablecer paneles",
    resetAll: "Restablecer todo",
    resetColors: "Restablecer colores",
    resetLighting: "Restablecer luz",
    citiesToggle: "Ciudades",
    bordersToggle: "Fronteras",
    trailsToggle: "Rutas",
    lightingSection: "Tierra e iluminación",
    cityIntensity: "Intensidad de ciudades",
    cityOpacity: "Opacidad de ciudades",
    borderOpacity: "Opacidad de fronteras",
    atmosphereGlow: "Brillo atmosférico",
    trajectoryOpacity: "Opacidad de trayectorias",
    sceneBrightness: "Brillo general",
    markerSizesSection: "Tamaño de marcadores",
    aircraftMarkerSize: "Tamaño de aviones",
    satelliteMarkerSize: "Tamaño de satélites",
    resetMarkerSizes: "Restablecer tamaños",
    transparencySection: "Transparencia holográfica",
    resetTransparency: "Restablecer",
    profileDepth: "DEPTH",
    profileHolographic: "HOLOGRAPHIC",
    profileXray: "X-RAY",
    profileCustom: "Personalizado",
    earthOceanOpacity: "Opacidad de océanos",
    earthContinentOpacity: "Opacidad de continentes",
    rearAircraftOpacity: "Aviones tras la Tierra",
    rearSatelliteOpacity: "Satélites tras la Tierra",
    rearOrbitOpacity: "Órbitas tras la Tierra",
    colorsSection: "Personalización de colores",
    colorAircraft: "Aviones",
    colorSatellites: "Satélites",
    colorRockets: "Cohetes",
    colorCables: "Cables submarinos",
    colorCities: "Luces de ciudades",
    colorTrajectories: "Trayectorias",
    colorBorders: "Fronteras",
    colorAtmosphere: "Atmósfera",
    demoBannerActive: "DEMO activo: ajusta entidades desde pools pregenerados sin recrearlas.",
    demoBannerInactive: "REAL activo: estos límites solo aplican en modo DEMO.",
    demoAircraft: "Aviones (DEMO)",
    demoSatellites: "Satélites (DEMO)",
    demoRockets: "Cohetes (DEMO)",
    demoCables: "Cables submarinos (DEMO)",
    footerNote: "Guardado local automático · Arrastra paneles desde su cabecera",
  },
  entities: {
    aircraft: "Avión",
    satellite: "Satélite",
    rocket: "Lanzamiento",
    cable: "Cable submarino",
    focus: "Enfocar",
    follow: "Seguir",
    following: "Siguiendo",
    focusPad: "Plataforma",
    trackAscent: "Seguir ascenso",
    focusCorridor: "Ver corredor",
    landingStations: "Estaciones de amarre",
    flightTrajectory: "Trayectoria de vuelo",
    orbitalTrack: "Órbita",
    altitude: "Altitud",
    groundSpeed: "Velocidad",
    heading: "Rumbo",
    vertical: "Vertical",
    squawk: "Squawk",
    velocity: "Velocidad",
    inclination: "Inclinación",
    period: "Periodo",
    operator: "Operador",
    capacity: "Capacidad",
    rfs: "RFS",
    length: "Longitud",
    agency: "Agencia",
    targetOrbit: "Órbita objetivo",
    azimuth: "Acimut",
    ascentProgress: "Progreso ascenso",
  },
  gesture: {
    title: "Control manual",
    start: "Activar cámara",
    stop: "Detener",
    off: "Cámara apagada",
    initializing: "Iniciando",
    searching: "Esperando manos",
    calibrating: "Calibrando",
    active: "Seguimiento activo",
    lost: "Manos perdidas",
    error: "Error de cámara",
    neutral: "Neutral",
    zoomIn: "Acercar",
    zoomOut: "Alejar",
    pinchRotate: "Girar con pinza",
    swipeRotate: "Deslizar",
  },
  developer: {
    title: "Modo Desarrollador",
    experimentalBadge: "EXPERIMENTAL",
    perfSection: "Rendimiento",
    entitiesSection: "Entidades",
    providersSection: "Proveedores de datos",
    renderingSection: "Renderizado",
    experimentalSection: "Experimental",
    fps: "FPS",
    renderingFps: "FPS de renderizado",
    handTrackingFps: "FPS de manos",
    networkLatency: "Latencia de red",
    frameTime: "Tiempo frame",
    memory: "Memoria JS",
    dpr: "DPR",
    drawCalls: "Draw calls",
    triangles: "Triángulos",
    cameraDist: "Dist. cámara",
    cameraCoord: "Centro cámara",
    activeLayers: "Capas activas",
    visibleVsGenerated: "Visibles / Pool",
    mode: "Modo",
    latency: "Latencia",
    cache: "Caché",
    lastUpdate: "Actualizado",
    diagnosticOverlay: "Franja de telemetría",
    cameraMetrics: "Métricas de cámara",
    presetDefault: "Base",
    presetHigh: "Alto",
    presetMax: "Máx",
    resetExperimental: "Restablecer",
    aircraftDiagSection: "Diagnóstico de Aviones",
    satelliteDiagSection: "Diagnóstico de Satélites",
    pipelineCounts: "Rec / Únic / Rend",
    dupAndOverlaps: "Dup / Filt / Solap",
    updateCpuAndRtt: "CPU frame / RTT",
    regionalDistribution: "Distribución regional",
    orbitalRegimes: "Altitud orbital (regímenes)",
    markerScale: "Escala",
  },
};

const ZH: TranslationDictionary = {
  landing: {
    exploreWord: "探索",
    earthWord: "地球",
    subtitle: "一颗行星，无限视角。",
    enter: "进入",
    installApp: "安装应用",
    systemOnline: "系统在线",
    offlineCached: "离线 · 已缓存",
  },
  nav: {
    exit: "退出",
    layers: "图层",
    settings: "设置",
    developer: "开发",
    handTracking: "手势追踪",
    dragPanel: "拖动面板",
    close: "关闭",
    save: "保存",
    saved: "已保存",
    reset: "重置",
  },
  layers: {
    title: "数据图层",
    realMode: "实时",
    demoMode: "演示",
    realNotice: "实时模式仅使用真实数据源，绝不伪造缺失数据。",
    demoNotice: "演示模式使用全球连贯模拟数据，无需外部 API。",
    aircraft: "航班",
    satellites: "卫星",
    rockets: "火箭与发射",
    cables: "海底光缆",
    statusStandby: "待机",
    statusDemoSimulated: "演示 · 模拟",
    statusLiveTelemetry: "实时遥测",
    statusCachedStale: "缓存 · 过期",
    statusConnecting: "连接中",
    statusOffline: "离线",
    statusUnavailable: "数据不可用",
    enableAll: "全部开启",
    disableAll: "全部关闭",
    footerHint: "L 图层 · S 设置 · D 开发 · F 聚焦",
  },
  settings: {
    title: "设置",
    tabGeneral: "常规",
    tabAppearance: "外观",
    tabDemo: "演示",
    language: "语言",
    defaultDataMode: "默认数据模式",
    rotationSection: "地球自转",
    resetRotation: "重置",
    autoRotation: "自动自转",
    rotationSpeed: "自转速度",
    rotationDirection: "自转方向",
    directionCounterclockwise: "逆时针",
    directionClockwise: "顺时针",
    pauseRotation: "暂停自转",
    resumeRotation: "恢复自转",
    handTrackingSection: "手势追踪",
    autoExpandPanel: "自动展开手势面板",
    showReticle: "显示中心准星",
    interfaceSection: "界面",
    showHoverTooltips: "悬停航班提示",
    enableShortcuts: "键盘快捷键",
    developerSection: "开发环境",
    developerMode: "开发者模式",
    developerHint: "显示帧率、渲染统计、API 延迟和密度压力预设。",
    resetLayout: "重置布局",
    resetAll: "全部重置",
    resetColors: "重置颜色",
    resetLighting: "重置光照",
    citiesToggle: "城市",
    bordersToggle: "国界",
    trailsToggle: "轨迹",
    lightingSection: "地球与光效",
    cityIntensity: "城市灯光强度",
    cityOpacity: "城市灯光透明度",
    borderOpacity: "国界透明度",
    atmosphereGlow: "大气辉光",
    trajectoryOpacity: "轨迹透明度",
    sceneBrightness: "场景亮度",
    markerSizesSection: "标记尺寸",
    aircraftMarkerSize: "航班标记尺寸",
    satelliteMarkerSize: "卫星标记尺寸",
    resetMarkerSizes: "重置尺寸",
    transparencySection: "全息透明度",
    resetTransparency: "重置",
    profileDepth: "深度",
    profileHolographic: "全息",
    profileXray: "透视",
    profileCustom: "自定义",
    earthOceanOpacity: "海洋不透明度",
    earthContinentOpacity: "大陆不透明度",
    rearAircraftOpacity: "地球背面航班可见度",
    rearSatelliteOpacity: "地球背面卫星可见度",
    rearOrbitOpacity: "地球背面轨道可见度",
    colorsSection: "颜色自定义",
    colorAircraft: "航班",
    colorSatellites: "卫星",
    colorRockets: "火箭",
    colorCables: "海底光缆",
    colorCities: "城市灯光",
    colorTrajectories: "轨迹",
    colorBorders: "国界",
    colorAtmosphere: "大气层",
    demoBannerActive: "演示模式已启用：从预建对象池动态切片，不重建实体。",
    demoBannerInactive: "实时模式已启用：密度滑块仅影响演示模式，绝不伪造真实数据。",
    demoAircraft: "航班 (演示)",
    demoSatellites: "卫星 (演示)",
    demoRockets: "火箭 (演示)",
    demoCables: "海底光缆 (演示)",
    footerNote: "设置自动保存于本地 · 可拖动桌面面板标题栏",
  },
  entities: {
    aircraft: "航班",
    satellite: "卫星",
    rocket: "发射任务",
    cable: "海底光缆",
    focus: "聚焦",
    follow: "跟随",
    following: "正在跟随",
    focusPad: "发射台",
    trackAscent: "追踪上升",
    focusCorridor: "查看线路",
    landingStations: "登陆站",
    flightTrajectory: "航迹",
    orbitalTrack: "轨道",
    altitude: "高度",
    groundSpeed: "地速",
    heading: "航向",
    vertical: "升降率",
    squawk: "应答机",
    velocity: "速度",
    inclination: "倾角",
    period: "周期",
    operator: "运营商",
    capacity: "容量",
    rfs: "投产",
    length: "长度",
    agency: "机构",
    targetOrbit: "目标轨道",
    azimuth: "方位角",
    ascentProgress: "上升进度",
  },
  gesture: {
    title: "手势追踪",
    start: "开启追踪",
    stop: "停止追踪",
    off: "摄像头关闭",
    initializing: "初始化中",
    searching: "等待手势",
    calibrating: "校准中",
    active: "追踪已激活",
    lost: "手势丢失",
    error: "摄像头错误",
    neutral: "中性",
    zoomIn: "放大",
    zoomOut: "缩小",
    pinchRotate: "捏合旋转",
    swipeRotate: "滑动旋转",
  },
  developer: {
    title: "开发者模式",
    experimentalBadge: "实验性",
    perfSection: "性能",
    entitiesSection: "实体诊断",
    providersSection: "数据源",
    renderingSection: "渲染统计",
    experimentalSection: "实验控制",
    fps: "帧率",
    renderingFps: "渲染帧率",
    handTrackingFps: "手势追踪帧率",
    networkLatency: "网络延迟",
    frameTime: "帧耗时",
    memory: "JS 内存",
    dpr: "DPR",
    drawCalls: "绘制调用",
    triangles: "三角形数",
    cameraDist: "相机距离",
    cameraCoord: "相机焦点",
    activeLayers: "启用图层",
    visibleVsGenerated: "可见 / 总池",
    mode: "模式",
    latency: "延迟",
    cache: "缓存",
    lastUpdate: "更新",
    diagnosticOverlay: "遥测状态栏",
    cameraMetrics: "显示相机参数",
    presetDefault: "默认",
    presetHigh: "高密度",
    presetMax: "最大",
    resetExperimental: "重置实验",
    aircraftDiagSection: "航班管线诊断",
    satelliteDiagSection: "卫星轨道诊断",
    pipelineCounts: "接收 / 唯一 / 渲染",
    dupAndOverlaps: "重复 / 过滤 / 重叠",
    updateCpuAndRtt: "帧耗时 / 网络RTT",
    regionalDistribution: "全球区域分布",
    orbitalRegimes: "轨道高度分层",
    markerScale: "缩放",
  },
};

const DICTIONARIES: Record<AppLanguage, TranslationDictionary> = {
  en: EN,
  es: ES,
  zh: ZH,
};

export function getTranslations(language: AppLanguage): TranslationDictionary {
  return DICTIONARIES[language];
}
