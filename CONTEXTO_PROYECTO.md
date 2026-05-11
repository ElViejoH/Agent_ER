# Contexto del Proyecto

## Vision general

Este proyecto implementa un simulador visual del **Agente ER**, un agente de accion-reaccion que recorre un oceano virtual representado como una malla discreta. Su objetivo es detectar residuos, inspeccionarlos usando la informacion de las **8 celdas vecinas** y eliminarlos despues de completar un recorrido de bordeo sobre su contorno.

El sistema combina tres partes:

- Una **interfaz web** construida con `HTML`, `CSS` y `Canvas 2D`.
- Una **logica de simulacion** escrita en JavaScript puro.
- Una **envoltura de escritorio** con `Electron` para ejecutar el simulador como aplicacion portable en Windows.

## Estructura de archivos

### `index.html`

Es la estructura base de la interfaz.

Contiene:

- La cabecera superior con el titulo `Agente ER`.
- Una barra de herramientas para insertar residuos:
  - circulo,
  - rectangulo,
  - modo dibujo de linea.
- El `canvas` principal donde se renderiza el oceano y se mueve el agente.
- Un panel de estado con:
  - modo del agente,
  - cantidad de objetos activos,
  - objeto actual,
  - metricas de inspeccion.
- Un panel de control con botones para:
  - pausar o reanudar el agente,
  - reiniciar la escena.

Este archivo no contiene logica compleja; su funcion principal es definir los nodos del DOM que luego son usados por `app.js`.

### `styles.css`

Define toda la presentacion visual del simulador.

Responsabilidades principales:

- Apariencia general inspirada en un entorno marino.
- Estilo translúcido tipo panel de control para toolbar, HUD y botones.
- Distribucion de la interfaz sobre el `canvas`.
- Ajustes responsivos para pantallas medianas y pequenas.

Tambien define variables CSS en `:root` para colores y tonos reutilizados, lo que facilita cambiar la identidad visual del proyecto.

### `app.js`

Es el nucleo del proyecto. Aqui vive practicamente toda la simulacion.

Sus responsabilidades estan divididas en varias areas:

#### 1. Referencias al DOM y configuracion inicial

Obtiene referencias a:

- `canvas` y su contexto `2d`,
- botones,
- paneles de estado,
- elementos de texto del HUD.

Tambien define constantes importantes como:

- `CELL_SIZE`: tamano de cada celda de la grilla.
- `AGENT_STEP_INTERVAL`: velocidad de actualizacion del agente.
- `DIRECTIONS`: las 8 direcciones de la vecindad de Moore.

#### 2. Estado global de la aplicacion

Se usan dos objetos principales:

- `state`: controla objetos en escena, modo linea, pausa del agente, metricas y temporizacion.
- `agent`: guarda la posicion, direccion, modo actual, reglas aplicadas y datos del objetivo inspeccionado.

Esto permite centralizar la simulacion sin depender de clases ni modulos externos.

#### 3. Sistema de malla

La simulacion funciona sobre una grilla discreta.

Funciones como:

- `cellKey`
- `parseCellKey`
- `isInsideGrid`
- `getCellCenter`

permiten convertir entre coordenadas logicas de celdas y posiciones visuales en el `canvas`.

#### 4. Redimensionamiento

El `canvas` se adapta al viewport y, cuando cambia el tamano de ventana, el sistema:

- recalcula filas y columnas,
- remapea celdas de los objetos,
- remapea la posicion del agente,
- conserva el estado general de la escena.

Esto evita perder completamente el contenido al redimensionar.

#### 5. Rasterizacion de residuos

Los objetos visuales no se manejan como figuras geometricas continuas, sino como conjuntos de celdas ocupadas.

Hay funciones para generar:

- `rasterizeCircle`
- `rasterizeRectangle`
- `rasterizeLine`
- `rasterizeStroke`

Cada una transforma una entrada geometrica o gestual en un `Set` de celdas ocupadas.

#### 6. Manejo de objetos

Los residuos se almacenan en `state.objects`.

Cada objeto tiene:

- `id`
- `type`
- `cells`

El sistema tambien puede:

- agregarlos,
- construir un mapa de ocupacion,
- recuperar objetos por id,
- agrupar residuos conectados en un mismo entorno de inspeccion.

Esto ultimo es importante porque el agente puede tratar varios residuos contiguos como un solo objetivo compuesto.

#### 7. Percepcion del agente

El agente inspecciona la vecindad de Moore, es decir, las 8 celdas alrededor de su posicion.

La funcion `buildMooreStateVector` clasifica cada celda vecina como:

- `LIMPIA`
- `BORDE`
- `RESIDUO`
- `OBJETIVO`

Ese vector de estado es la base del sistema de produccion.

#### 8. Sistema de produccion en modo busqueda

Cuando el agente esta en `search`, aplica reglas como:

- `R1`: si detecta residuo, cambia a inspeccion.
- `R2`: si el avance esta bloqueado, busca una direccion libre.
- `R3`: si todo esta limpio, sigue el patron de exploracion.
- `R4`: si hay mezcla de bloqueo y espacio libre, toma la mejor celda disponible.

La funcion principal de esta fase es `applySearchProductionSystem`.

#### 9. Sistema de produccion en modo inspeccion

Cuando el agente pasa a `inspect`, trata de mantenerse pegado al contorno del objetivo.

Reglas clave:

- `R5`: si el objetivo ya no existe, vuelve a busqueda.
- `R6`: si pierde contacto con el objetivo, abandona la inspeccion.
- `R7`: si existe una celda segura que mantiene contacto, sigue el borde.
- `R8`: si no hay camino seguro, interrumpe el bordeo.

La funcion `updateInspectMode` coordina este comportamiento.

#### 10. Metricas

El sistema estima metricas simples del residuo inspeccionado:

- area,
- perimetro,
- nivel de contaminacion.

Estas metricas se muestran en el HUD.

#### 11. Renderizado

El render se hace en `canvas` e incluye:

- fondo degradado del oceano,
- residuos dibujados como conjuntos de celdas,
- previsualizacion de trazos en modo linea,
- aura del agente,
- representacion grafica del agente.

Las funciones principales de dibujo son:

- `drawOceanBackground`
- `drawObject`
- `drawLinePreview`
- `drawAgentAura`
- `drawAgent`
- `render`

#### 12. Loop principal

La funcion `loop` usa `requestAnimationFrame`.

En cada iteracion:

- actualiza el agente segun el tiempo transcurrido,
- vuelve a renderizar la escena.

Esto separa la frecuencia de decision del agente de la frecuencia visual del navegador.

#### 13. Interaccion del usuario

El usuario puede:

- arrastrar un circulo o rectangulo al canvas,
- activar el modo linea,
- dibujar residuos manualmente,
- pausar o reanudar el agente,
- reiniciar la escena.

Los eventos de mouse y drag-and-drop estan conectados directamente en este archivo.

### `main.js`

Es el punto de entrada de Electron.

Su funcion es:

- crear una ventana de escritorio,
- cargar `index.html`,
- configurar tamano minimo,
- ocultar la barra de menu,
- cerrar correctamente la app fuera de macOS.

No contiene la simulacion; solo empaqueta la interfaz web dentro de una aplicacion nativa.

### `package.json`

Describe el proyecto como aplicacion Electron.

Incluye:

- nombre,
- version,
- scripts de ejecucion y build,
- dependencias de desarrollo,
- configuracion de `electron-builder`.

Scripts principales:

- `npm start`: abre la aplicacion con Electron.
- `npm run build:win`: genera una version portable para Windows.

### `README.md`

Resume la idea del agente, el sistema de produccion, la interaccion esperada y algunas mejoras futuras.

Sirve como documentacion breve de alto nivel para entender la intencion del prototipo.

### `dist/`

Contiene la salida de compilacion o empaquetado generada por `electron-builder`.

No suele ser el lugar donde se programa la logica; normalmente es un artefacto de distribucion.

### `node_modules/`

Carpeta de dependencias instaladas por `npm`.

No forma parte de la logica del proyecto y no deberia editarse manualmente.

## Flujo general del simulador

1. La interfaz carga `index.html`.
2. `styles.css` aplica la capa visual.
3. `app.js` inicializa el estado, redimensiona el canvas y arranca el loop.
4. El usuario agrega residuos al entorno.
5. El agente recorre la malla usando reglas de busqueda.
6. Cuando detecta un residuo cercano, entra en modo inspeccion.
7. Sigue el contorno del objetivo.
8. Al completar la vuelta, elimina el residuo y vuelve a buscar.

## Arquitectura actual

El proyecto sigue una arquitectura simple y compacta:

- **UI** en `index.html`
- **Estilos** en `styles.css`
- **Toda la logica** en `app.js`
- **Empaquetado desktop** en `main.js` y `package.json`

La principal ventaja es la simplicidad: el prototipo es facil de ejecutar y entender.

La principal limitacion es que `app.js` concentra demasiadas responsabilidades:

- logica del agente,
- control de estado,
- renderizado,
- eventos de usuario,
- calculo de metricas.

Si el proyecto sigue creciendo, convendria separarlo en modulos como:

- `agent.js`
- `grid.js`
- `objects.js`
- `renderer.js`
- `ui.js`

## Estado actual del proyecto

En su forma actual, el proyecto ya funciona como:

- demostracion interactiva,
- prototipo academico,
- base para experimentar con agentes reactivos,
- base para futuras mejoras de visualizacion, reglas o colaboracion multiagente.

## Posibles mejoras tecnicas

- Separar `app.js` en modulos.
- Agregar persistencia o exportacion de escenarios.
- Añadir pruebas para reglas del agente.
- Mostrar visualmente la vecindad de Moore y la regla activa.
- Registrar estadisticas acumuladas de limpieza.
- Permitir multiples agentes.
- Diferenciar tipos de residuos con estrategias distintas.

## Resumen corto

Este proyecto es un simulador de un agente de limpieza sobre una malla discreta. La interfaz esta hecha con `HTML/CSS/Canvas`, la logica vive casi por completo en `app.js` y Electron permite distribuirlo como app de escritorio. El comportamiento del agente se basa en reglas de produccion sobre percepcion local de 8 celdas, con modos de busqueda e inspeccion.
