const canvas = document.getElementById("ocean-canvas");
const ctx = canvas.getContext("2d");

const lineModeBtn = document.getElementById("line-mode-btn");
const toggleAgentBtn = document.getElementById("toggle-agent-btn");
const resetBtn = document.getElementById("reset-btn");
const topbarEl = document.querySelector(".topbar");
const agentModeEl = document.getElementById("agent-mode");
const objectCountEl = document.getElementById("object-count");
const activeObjectEl = document.getElementById("active-object");
const metricsEl = document.getElementById("metrics");
const drawModeStateEl = document.getElementById("draw-mode-state");

const CELL_SIZE = 4;
const AGENT_STEP_INTERVAL = 24;
const MIN_CANVAS_WIDTH = 320;
const MIN_CANVAS_HEIGHT = 320;
const DIRECTIONS = [
  { dc: 1, dr: 0, name: "E" },
  { dc: 1, dr: 1, name: "SE" },
  { dc: 0, dr: 1, name: "S" },
  { dc: -1, dr: 1, name: "SW" },
  { dc: -1, dr: 0, name: "W" },
  { dc: -1, dr: -1, name: "NW" },
  { dc: 0, dr: -1, name: "N" },
  { dc: 1, dr: -1, name: "NE" }
];

const state = {
  objects: [],
  nextId: 1,
  isLineMode: false,
  isDrawingLine: false,
  strokePoints: [],
  agentPaused: false,
  inspectedMetrics: "Sin inspeccion",
  lastStepAt: 0
};

const layout = {
  width: canvas.width,
  height: canvas.height,
  cols: Math.floor(canvas.width / CELL_SIZE),
  rows: Math.floor(canvas.height / CELL_SIZE)
};

const agent = {
  col: 1,
  row: Math.floor(layout.rows / 2),
  heading: 0,
  scanDirection: 1,
  mode: "search",
  lastRule: "R3",
  targetObjectIds: new Set(),
  targetCells: new Set(),
  targetLabel: null,
  contourStartKey: null,
  contourStartHeading: 0,
  contourSteps: 0,
  contourVisited: new Set(),
  targetBoundarySize: 0
};

function randomInRange(min, max) {
  return Math.random() * (max - min) + min;
}

function cellKey(col, row) {
  return `${col},${row}`;
}

function parseCellKey(key) {
  const [col, row] = key.split(",").map(Number);
  return { col, row };
}

function isInsideGrid(col, row) {
  return col >= 0 && col < layout.cols && row >= 0 && row < layout.rows;
}

function cloneCells(cells) {
  return new Set(cells);
}

function getCellCenter(col, row) {
  return {
    x: col * CELL_SIZE + CELL_SIZE / 2,
    y: row * CELL_SIZE + CELL_SIZE / 2
  };
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function getViewportCanvasSize() {
  const topbarHeight = topbarEl ? topbarEl.getBoundingClientRect().height : 52;
  return {
    width: Math.max(MIN_CANVAS_WIDTH, window.innerWidth),
    height: Math.max(MIN_CANVAS_HEIGHT, window.innerHeight - topbarHeight)
  };
}

function remapCellKey(key, oldCols, oldRows, newCols, newRows) {
  const { col, row } = parseCellKey(key);
  const nextCol = clamp(Math.round((col / Math.max(oldCols - 1, 1)) * Math.max(newCols - 1, 1)), 0, newCols - 1);
  const nextRow = clamp(Math.round((row / Math.max(oldRows - 1, 1)) * Math.max(newRows - 1, 1)), 0, newRows - 1);
  return cellKey(nextCol, nextRow);
}

function resizeObjectCells(oldCols, oldRows, newCols, newRows) {
  state.objects = state.objects.map((object) => ({
    ...object,
    cells: new Set([...object.cells].map((key) => remapCellKey(key, oldCols, oldRows, newCols, newRows)))
  }));
}

function resizeAgentState(oldCols, oldRows, newCols, newRows) {
  agent.col = clamp(Math.round((agent.col / Math.max(oldCols - 1, 1)) * Math.max(newCols - 1, 1)), 0, newCols - 1);
  agent.row = clamp(Math.round((agent.row / Math.max(oldRows - 1, 1)) * Math.max(newRows - 1, 1)), 0, newRows - 1);

  if (agent.contourStartKey) {
    agent.contourStartKey = remapCellKey(agent.contourStartKey, oldCols, oldRows, newCols, newRows);
  }

  agent.contourVisited = new Set(
    [...agent.contourVisited].map((key) => remapCellKey(key, oldCols, oldRows, newCols, newRows))
  );
  agent.targetCells = new Set(
    [...agent.targetCells].map((key) => remapCellKey(key, oldCols, oldRows, newCols, newRows))
  );
}

function resizeSceneToViewport() {
  const nextSize = getViewportCanvasSize();
  const oldCols = layout.cols;
  const oldRows = layout.rows;

  canvas.width = nextSize.width;
  canvas.height = nextSize.height;
  layout.width = nextSize.width;
  layout.height = nextSize.height;
  layout.cols = Math.floor(nextSize.width / CELL_SIZE);
  layout.rows = Math.floor(nextSize.height / CELL_SIZE);

  if (oldCols === layout.cols && oldRows === layout.rows) {
    return;
  }

  resizeObjectCells(oldCols, oldRows, layout.cols, layout.rows);
  resizeAgentState(oldCols, oldRows, layout.cols, layout.rows);
}

function getGridPoint(event) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const x = (event.clientX - rect.left) * scaleX;
  const y = (event.clientY - rect.top) * scaleY;
  return {
    col: Math.max(0, Math.min(layout.cols - 1, Math.floor(x / CELL_SIZE))),
    row: Math.max(0, Math.min(layout.rows - 1, Math.floor(y / CELL_SIZE)))
  };
}

function pointsEqual(a, b) {
  return a && b && a.col === b.col && a.row === b.row;
}

function rasterizeCircle(centerCol, centerRow) {
  const radiusCells = Math.round(randomInRange(7, 11));
  const cells = new Set();

  for (let row = centerRow - radiusCells - 1; row <= centerRow + radiusCells + 1; row += 1) {
    for (let col = centerCol - radiusCells - 1; col <= centerCol + radiusCells + 1; col += 1) {
      if (!isInsideGrid(col, row)) {
        continue;
      }

      const dx = col - centerCol;
      const dy = row - centerRow;
      if (Math.hypot(dx, dy) <= radiusCells + 0.2) {
        cells.add(cellKey(col, row));
      }
    }
  }

  return cells;
}

function rasterizeRectangle(centerCol, centerRow) {
  const halfWidth = Math.round(randomInRange(7, 11));
  const halfHeight = Math.round(randomInRange(6, 12));
  const cells = new Set();

  for (let row = centerRow - halfHeight; row <= centerRow + halfHeight; row += 1) {
    for (let col = centerCol - halfWidth; col <= centerCol + halfWidth; col += 1) {
      if (isInsideGrid(col, row)) {
        cells.add(cellKey(col, row));
      }
    }
  }

  return cells;
}

function rasterizeLine(start, end) {
  const cells = new Set();
  const dCol = end.col - start.col;
  const dRow = end.row - start.row;
  const steps = Math.max(Math.abs(dCol), Math.abs(dRow));

  for (let i = 0; i <= steps; i += 1) {
    const col = Math.round(start.col + (dCol * i) / Math.max(steps, 1));
    const row = Math.round(start.row + (dRow * i) / Math.max(steps, 1));
    if (isInsideGrid(col, row)) {
      cells.add(cellKey(col, row));
    }
  }

  return cells;
}

function rasterizeStroke(points) {
  const cells = new Set();
  if (points.length < 2) {
    return cells;
  }

  for (let index = 1; index < points.length; index += 1) {
    const segmentCells = rasterizeLine(points[index - 1], points[index]);
    for (const key of segmentCells) {
      cells.add(key);
    }
  }

  const thickness = 1;
  const expandedCells = new Set();
  for (const key of cells) {
    const { col, row } = parseCellKey(key);
    for (let rowOffset = -thickness; rowOffset <= thickness; rowOffset += 1) {
      for (let colOffset = -thickness; colOffset <= thickness; colOffset += 1) {
        const nextCol = col + colOffset;
        const nextRow = row + rowOffset;
        if (isInsideGrid(nextCol, nextRow)) {
          expandedCells.add(cellKey(nextCol, nextRow));
        }
      }
    }
  }

  return expandedCells;
}

function createObject(type, cells) {
  return {
    id: state.nextId++,
    type,
    cells: cloneCells(cells)
  };
}

function addObject(type, cells) {
  if (cells.size === 0) {
    return;
  }
  state.objects.push(createObject(type, cells));
}

function getOccupiedMap() {
  const occupied = new Map();
  for (const object of state.objects) {
    for (const key of object.cells) {
      occupied.set(key, object.id);
    }
  }
  return occupied;
}

function getObjectById(objectId) {
  return state.objects.find((object) => object.id === objectId) || null;
}

function getObjectTypeSummary(typeSet) {
  const orderedTypes = ["circle", "rectangle", "line"].filter((type) => typeSet.has(type));
  if (orderedTypes.length === 0) {
    return "entorno";
  }
  return orderedTypes.join("+");
}

function buildConnectedEnvironment(seedObjectId, occupiedMap) {
  const seedObject = getObjectById(seedObjectId);
  if (!seedObject) {
    return null;
  }

  const pendingCells = [...seedObject.cells];
  const visitedCells = new Set();
  const objectIds = new Set([seedObjectId]);
  const cells = new Set();
  const typeSet = new Set([seedObject.type]);

  while (pendingCells.length > 0) {
    const currentKey = pendingCells.pop();
    if (visitedCells.has(currentKey)) {
      continue;
    }

    visitedCells.add(currentKey);
    cells.add(currentKey);
    const { col, row } = parseCellKey(currentKey);

    for (const neighbor of getNeighborCells(col, row)) {
      const neighborKey = cellKey(neighbor.col, neighbor.row);
      const neighborObjectId = occupiedMap.get(neighborKey);
      if (!neighborObjectId) {
        continue;
      }

      const neighborObject = getObjectById(neighborObjectId);
      if (!neighborObject) {
        continue;
      }

      if (!objectIds.has(neighborObjectId)) {
        objectIds.add(neighborObjectId);
        typeSet.add(neighborObject.type);
        pendingCells.push(...neighborObject.cells);
      }

      if (!visitedCells.has(neighborKey)) {
        pendingCells.push(neighborKey);
      }
    }
  }

  return {
    id: `env:${[...objectIds].sort((a, b) => a - b).join("-")}`,
    objectIds,
    cells,
    type: getObjectTypeSummary(typeSet),
    label: `Entorno ${getObjectTypeSummary(typeSet)}`
  };
}

function getNeighborCells(col, row) {
  return DIRECTIONS.map((direction, index) => ({
    col: col + direction.dc,
    row: row + direction.dr,
    directionIndex: index
  })).filter((cell) => isInsideGrid(cell.col, cell.row));
}

function buildMooreStateVector(col, row, occupiedMap, targetIds = new Set()) {
  return DIRECTIONS.map((direction, directionIndex) => {
    const nextCol = col + direction.dc;
    const nextRow = row + direction.dr;
    const inside = isInsideGrid(nextCol, nextRow);
    const occupantId = inside ? occupiedMap.get(cellKey(nextCol, nextRow)) || null : null;
    let state = "LIMPIA";

    if (!inside) {
      state = "BORDE";
    } else if (occupantId !== null && targetIds.has(occupantId)) {
      state = "OBJETIVO";
    } else if (occupantId !== null) {
      state = "RESIDUO";
    }

    return {
      directionIndex,
      directionName: direction.name,
      col: nextCol,
      row: nextRow,
      inside,
      occupantId,
      state
    };
  });
}

function pickFirstFreeDirection(stateVector, candidateOrder) {
  for (const directionIndex of candidateOrder) {
    const cell = stateVector[directionIndex];
    if (cell && cell.state === "LIMPIA") {
      return cell;
    }
  }
  return null;
}

function pickInspectableObject(stateVector) {
  const residueCell = stateVector.find((cell) => cell.state === "RESIDUO");
  return residueCell ? residueCell.occupantId : null;
}

function hasTargetNeighbor(col, row, targetCells) {
  return getNeighborCells(col, row).some((neighbor) => targetCells.has(cellKey(neighbor.col, neighbor.row)));
}

function getTouchingObjectsInNeighborhood(col, row, occupiedMap) {
  return getNeighborCells(col, row)
    .map((neighbor) => occupiedMap.get(cellKey(neighbor.col, neighbor.row)))
    .filter((value, index, values) => value && values.indexOf(value) === index);
}

function countBoundaryCells(targetCells) {
  let boundaryCount = 0;

  for (const key of targetCells) {
    const { col, row } = parseCellKey(key);
    const orthogonal = [0, 2, 4, 6];
    const touchesExterior = orthogonal.some((directionIndex) => {
      const direction = DIRECTIONS[directionIndex];
      const neighborCol = col + direction.dc;
      const neighborRow = row + direction.dr;
      return !isInsideGrid(neighborCol, neighborRow) || !targetCells.has(cellKey(neighborCol, neighborRow));
    });

    if (touchesExterior) {
      boundaryCount += 1;
    }
  }

  return boundaryCount;
}

function hasReturnedToContourStart(nextCell) {
  const start = parseCellKey(agent.contourStartKey);
  const colDistance = Math.abs(nextCell.col - start.col);
  const rowDistance = Math.abs(nextCell.row - start.row);
  return colDistance <= 1 && rowDistance <= 1;
}

function hasCompletedContourLoop(nextCell) {
  const closedNearStart = hasReturnedToContourStart(nextCell);
  const expectedContour = Math.max(10, Math.floor(agent.targetBoundarySize * 0.45));
  const visitedEnoughContour = agent.contourVisited.size >= expectedContour;
  const steppedEnough = agent.contourSteps > 10;
  return closedNearStart && visitedEnoughContour && steppedEnough;
}

function estimateMetrics(object) {
  const area = object.cells.size * CELL_SIZE * CELL_SIZE;
  let perimeterUnits = 0;

  for (const key of object.cells) {
    const { col, row } = parseCellKey(key);
    const orthogonal = [0, 2, 4, 6];
    for (const directionIndex of orthogonal) {
      const direction = DIRECTIONS[directionIndex];
      const neighborCol = col + direction.dc;
      const neighborRow = row + direction.dr;
      if (!isInsideGrid(neighborCol, neighborRow) || !object.cells.has(cellKey(neighborCol, neighborRow))) {
        perimeterUnits += 1;
      }
    }
  }

  const perimeter = perimeterUnits * CELL_SIZE;
  let contamination = "Baja";
  if (area >= 3600 || perimeter >= 240) {
    contamination = "Alta";
  } else if (area >= 1600 || perimeter >= 120) {
    contamination = "Media";
  }

  return { area, perimeter, contamination };
}

function formatMetrics(object) {
  const metrics = estimateMetrics(object);
  return `Tipo ${object.type}, area ${metrics.area}, perimetro ${metrics.perimeter}, contaminacion ${metrics.contamination}`;
}

function setAgentModeLabel() {
  const modeMap = {
    search: "Busqueda 8 celdas",
    inspect: "Bordeando superficie",
    paused: "Pausado"
  };
  agentModeEl.textContent = state.agentPaused ? modeMap.paused : modeMap[agent.mode];
}

function updateHud(activeObject) {
  setAgentModeLabel();
  objectCountEl.textContent = String(state.objects.length);
  activeObjectEl.textContent = activeObject ? activeObject.label || `${activeObject.type} #${activeObject.id}` : "Ninguno";
  metricsEl.textContent = state.inspectedMetrics;
  drawModeStateEl.textContent = state.isLineMode ? "ON" : "OFF";
}

function resetAgent() {
  agent.col = 1;
  agent.row = Math.floor(layout.rows / 2);
  agent.heading = 0;
  agent.scanDirection = 1;
  agent.mode = "search";
  agent.lastRule = "R3";
  agent.targetObjectIds = new Set();
  agent.targetCells = new Set();
  agent.targetLabel = null;
  agent.contourStartKey = null;
  agent.contourStartHeading = 0;
  agent.contourSteps = 0;
  agent.contourVisited = new Set();
  agent.targetBoundarySize = 0;
}

function resetScene() {
  state.objects = [];
  state.nextId = 1;
  state.inspectedMetrics = "Sin inspeccion";
  state.isDrawingLine = false;
  state.strokePoints = [];
  state.lastStepAt = 0;
  resetAgent();
}

function getSearchCandidates() {
  const horizontal = agent.scanDirection === 1 ? 0 : 4;
  return [
    horizontal,
    (horizontal + 7) % 8,
    (horizontal + 1) % 8,
    2,
    6,
    (horizontal + 6) % 8,
    (horizontal + 2) % 8,
    (horizontal + 4) % 8
  ];
}

function moveAgentTo(col, row, heading) {
  agent.col = col;
  agent.row = row;
  agent.heading = heading;
}

function inspectTarget(target) {
  agent.mode = "inspect";
  agent.targetObjectIds = new Set(target.objectIds);
  agent.targetCells = cloneCells(target.cells);
  agent.targetLabel = target.label;
  agent.contourStartKey = cellKey(agent.col, agent.row);
  agent.contourStartHeading = agent.heading;
  agent.contourSteps = 0;
  agent.contourVisited = new Set([agent.contourStartKey]);
  agent.targetBoundarySize = countBoundaryCells(target.cells);
  state.inspectedMetrics = formatMetrics(target);
}

function removeTarget(targetObjectIds) {
  state.objects = state.objects.filter((object) => !targetObjectIds.has(object.id));
  agent.mode = "search";
  agent.targetObjectIds = new Set();
  agent.targetCells = new Set();
  agent.targetLabel = null;
  agent.contourStartKey = null;
  agent.contourStartHeading = 0;
  agent.contourSteps = 0;
  agent.contourVisited = new Set();
  agent.targetBoundarySize = 0;
}

function findInspectableTarget(occupiedMap, seedObjectId = null) {
  const nearbyIds = seedObjectId === null
    ? getTouchingObjectsInNeighborhood(agent.col, agent.row, occupiedMap)
    : [seedObjectId];
  if (nearbyIds.length === 0 || !nearbyIds[0]) {
    return null;
  }
  return buildConnectedEnvironment(nearbyIds[0], occupiedMap);
}

const SEARCH_PRODUCTION_RULES = [
  {
    id: "R1",
    description: "Si la vecindad de Moore contiene residuo, cambiar de busqueda a analisis.",
    when: (context) => context.detectedObjectId !== null,
    execute: (context) => {
      const target = findInspectableTarget(context.occupiedMap, context.detectedObjectId);
      if (target) {
        inspectTarget(target);
      }
    }
  },
  {
    id: "R2",
    description: "Si la direccion de avance esta bloqueada, cambiar a una direccion libre.",
    when: (context) => context.forwardCell && context.forwardCell.state !== "LIMPIA",
    execute: (context) => {
      const fallbackCell = pickFirstFreeDirection(context.stateVector, context.searchCandidates);
      if (fallbackCell) {
        moveAgentTo(fallbackCell.col, fallbackCell.row, fallbackCell.directionIndex);
      }
    }
  },
  {
    id: "R3",
    description: "Si las 8 celdas estan limpias, seguir el patron de busqueda.",
    when: (context) => context.allClean,
    execute: (context) => {
      const nextCell = pickFirstFreeDirection(context.stateVector, context.searchCandidates);
      if (nextCell) {
        moveAgentTo(nextCell.col, nextCell.row, nextCell.directionIndex);
      }
    }
  },
  {
    id: "R4",
    description: "Si hay mezcla de celdas limpias y obstaculos, avanzar por la mejor opcion libre.",
    when: () => true,
    execute: (context) => {
      const nextCell = pickFirstFreeDirection(context.stateVector, context.searchCandidates);
      if (nextCell) {
        moveAgentTo(nextCell.col, nextCell.row, nextCell.directionIndex);
      }
    }
  }
];

function applySearchProductionSystem(occupiedMap) {
  const stateVector = buildMooreStateVector(agent.col, agent.row, occupiedMap);
  const detectedObjectId = pickInspectableObject(stateVector);
  const searchCandidates = getSearchCandidates();
  const forwardCell = stateVector[searchCandidates[0]] || null;
  const allClean = stateVector.every((cell) => cell.state === "LIMPIA");

  const context = {
    stateVector,
    detectedObjectId,
    searchCandidates,
    forwardCell,
    allClean,
    occupiedMap
  };

  for (const rule of SEARCH_PRODUCTION_RULES) {
    if (!rule.when(context)) {
      continue;
    }

    agent.lastRule = rule.id;
    rule.execute(context);

    if (agent.col === layout.cols - 2) {
      agent.scanDirection = -1;
    } else if (agent.col === 1) {
      agent.scanDirection = 1;
    }
    return;
  }
}

function getContourCandidateOrder() {
  return [6, 7, 0, 1, 2, 3, 4, 5].map((offset) => (agent.heading + offset) % 8);
}

const INSPECT_PRODUCTION_RULES = [
  {
    id: "R5",
    description: "Si el objetivo ya no existe, volver al modo de busqueda.",
    when: (context) => !context.target,
    execute: () => {
      agent.mode = "search";
      agent.targetObjectIds = new Set();
      agent.targetCells = new Set();
      agent.targetLabel = null;
      agent.targetBoundarySize = 0;
    }
  },
  {
    id: "R6",
    description: "Si el agente perdio contacto con el objetivo, salir del analisis.",
    when: (context) => context.target && !context.touchingTarget,
    execute: () => {
      agent.mode = "search";
      agent.targetObjectIds = new Set();
      agent.targetCells = new Set();
      agent.targetLabel = null;
      agent.contourVisited = new Set();
      agent.targetBoundarySize = 0;
    }
  },
  {
    id: "R7",
    description: "Si hay una celda libre que mantiene contacto con el objetivo, seguir el contorno.",
    when: (context) => Boolean(context.contourCell),
    execute: (context) => {
      const nextCell = context.contourCell;
      moveAgentTo(nextCell.col, nextCell.row, nextCell.directionIndex);
      agent.contourSteps += 1;
      agent.contourVisited.add(cellKey(nextCell.col, nextCell.row));

      if (hasCompletedContourLoop(nextCell)) {
        removeTarget(context.target.objectIds);
      }
    }
  },
  {
    id: "R8",
    description: "Si no hay forma segura de continuar el bordeo, abandonar el analisis.",
    when: () => true,
    execute: () => {
      agent.mode = "search";
      agent.targetObjectIds = new Set();
      agent.targetCells = new Set();
      agent.targetLabel = null;
      agent.contourVisited = new Set();
      agent.targetBoundarySize = 0;
    }
  }
];

function updateInspectMode(occupiedMap) {
  const seedTargetId = [...agent.targetObjectIds][0] || null;
  const target = seedTargetId ? findInspectableTarget(occupiedMap, seedTargetId) : null;
  if (target) {
    agent.targetObjectIds = new Set(target.objectIds);
    agent.targetCells = cloneCells(target.cells);
    agent.targetLabel = target.label;
    agent.targetBoundarySize = countBoundaryCells(target.cells);
  }
  const touchingTarget = target ? hasTargetNeighbor(agent.col, agent.row, target.cells) : false;
  let contourCell = null;

  if (target && touchingTarget) {
    const stateVector = buildMooreStateVector(agent.col, agent.row, occupiedMap, target.objectIds);
    const candidateOrder = getContourCandidateOrder();
    contourCell = candidateOrder
      .map((directionIndex) => stateVector[directionIndex])
      .find((cell) => cell && cell.state === "LIMPIA" && hasTargetNeighbor(cell.col, cell.row, target.cells)) || null;
  }

  const context = {
    target,
    touchingTarget,
    contourCell
  };

  for (const rule of INSPECT_PRODUCTION_RULES) {
    if (!rule.when(context)) {
      continue;
    }

    agent.lastRule = rule.id;
    rule.execute(context);
    return;
  }
}

function updateAgent() {
  if (state.agentPaused) {
    updateHud(agent.targetLabel ? { label: agent.targetLabel } : null);
    return;
  }

  const occupiedMap = getOccupiedMap();
  if (agent.mode === "search") {
    applySearchProductionSystem(occupiedMap);
  } else if (agent.mode === "inspect") {
    updateInspectMode(occupiedMap);
  }

  updateHud(agent.targetLabel ? { label: agent.targetLabel } : null);
}

function drawOceanBackground() {
  const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, "#6da8be");
  gradient.addColorStop(0.24, "#3c7993");
  gradient.addColorStop(0.58, "#174f69");
  gradient.addColorStop(1, "#082d40");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const haze = ctx.createRadialGradient(
    canvas.width * 0.5,
    canvas.height * 0.08,
    10,
    canvas.width * 0.5,
    canvas.height * 0.08,
    canvas.height * 0.86
  );
  haze.addColorStop(0, "rgba(255,255,255,0.14)");
  haze.addColorStop(0.32, "rgba(210,236,245,0.06)");
  haze.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function drawAgentAura() {
  const { x, y } = getCellCenter(agent.col, agent.row);
  ctx.save();

  const glow = ctx.createRadialGradient(x, y, CELL_SIZE * 2, x, y, CELL_SIZE * 34);
  glow.addColorStop(0, "rgba(255,255,255,0.18)");
  glow.addColorStop(0.45, "rgba(203,228,238,0.08)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, CELL_SIZE * 34, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "rgba(226, 238, 244, 0.1)";
  ctx.lineWidth = 1;
  for (const radius of [CELL_SIZE * 7, CELL_SIZE * 15, CELL_SIZE * 24]) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawObject(object) {
  ctx.save();
  ctx.fillStyle = object.type === "line" ? "#e26d5a" : "rgba(242, 232, 201, 0.92)";

  for (const key of object.cells) {
    const { col, row } = parseCellKey(key);
    const x = col * CELL_SIZE;
    const y = row * CELL_SIZE;
    ctx.beginPath();
    ctx.arc(x + CELL_SIZE / 2, y + CELL_SIZE / 2, CELL_SIZE * 0.72, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawLinePreview() {
  if (state.strokePoints.length < 2) {
    return;
  }

  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.95)";
  ctx.lineWidth = CELL_SIZE * 2.4;
  ctx.setLineDash([8, 6]);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  const firstPoint = getCellCenter(state.strokePoints[0].col, state.strokePoints[0].row);
  ctx.moveTo(firstPoint.x, firstPoint.y);
  for (let index = 1; index < state.strokePoints.length; index += 1) {
    const point = getCellCenter(state.strokePoints[index].col, state.strokePoints[index].row);
    ctx.lineTo(point.x, point.y);
  }
  ctx.stroke();
  ctx.restore();
}

function drawAgent() {
  const { x, y } = getCellCenter(agent.col, agent.row);
  const heading = DIRECTIONS[agent.heading];
  ctx.save();
  ctx.translate(x, y);

  ctx.fillStyle = "#fff6d7";
  ctx.beginPath();
  ctx.arc(0, 0, CELL_SIZE * 0.9, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#0f8ea8";
  ctx.beginPath();
  ctx.moveTo(heading.dc * 5, heading.dr * 5);
  ctx.lineTo(-heading.dc * 4 + heading.dr * 3, -heading.dr * 4 - heading.dc * 3);
  ctx.lineTo(-heading.dc * 4 - heading.dr * 3, -heading.dr * 4 + heading.dc * 3);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#16323f";
  ctx.beginPath();
  ctx.arc(2, -2, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function render() {
  drawOceanBackground();
  state.objects.forEach(drawObject);
  drawLinePreview();
  drawAgentAura();
  drawAgent();
}

function loop(timestamp) {
  if (timestamp - state.lastStepAt >= AGENT_STEP_INTERVAL) {
    updateAgent();
    state.lastStepAt = timestamp;
  }
  render();
  requestAnimationFrame(loop);
}

document.querySelectorAll(".shape-card").forEach((card) => {
  card.addEventListener("dragstart", (event) => {
    event.dataTransfer.setData("shape", card.dataset.shape);
  });
});

canvas.addEventListener("dragover", (event) => {
  event.preventDefault();
});

canvas.addEventListener("drop", (event) => {
  event.preventDefault();
  const shape = event.dataTransfer.getData("shape");
  const point = getGridPoint(event);

  if (shape === "circle") {
    addObject("circle", rasterizeCircle(point.col, point.row));
  } else if (shape === "rectangle") {
    addObject("rectangle", rasterizeRectangle(point.col, point.row));
  }
});

canvas.addEventListener("mousedown", (event) => {
  if (!state.isLineMode) {
    return;
  }
  state.isDrawingLine = true;
  state.strokePoints = [getGridPoint(event)];
});

canvas.addEventListener("mousemove", (event) => {
  if (!state.isDrawingLine) {
    return;
  }
  const point = getGridPoint(event);
  const previousPoint = state.strokePoints[state.strokePoints.length - 1];
  if (!pointsEqual(point, previousPoint)) {
    state.strokePoints.push(point);
  }
});

canvas.addEventListener("mouseup", (event) => {
  if (!state.isDrawingLine) {
    return;
  }

  const point = getGridPoint(event);
  const previousPoint = state.strokePoints[state.strokePoints.length - 1];
  if (!pointsEqual(point, previousPoint)) {
    state.strokePoints.push(point);
  }

  const cells = rasterizeStroke(state.strokePoints);
  if (cells.size > 1) {
    addObject("line", cells);
  }

  state.isDrawingLine = false;
  state.strokePoints = [];
});

canvas.addEventListener("mouseleave", () => {
  if (!state.isDrawingLine) {
    return;
  }
  state.isDrawingLine = false;
  state.strokePoints = [];
});

lineModeBtn.addEventListener("click", () => {
  state.isLineMode = !state.isLineMode;
  lineModeBtn.classList.toggle("is-active", state.isLineMode);
  drawModeStateEl.textContent = state.isLineMode ? "ON" : "OFF";
});

toggleAgentBtn.addEventListener("click", () => {
  state.agentPaused = !state.agentPaused;
  toggleAgentBtn.textContent = state.agentPaused ? "Reanudar agente" : "Pausar agente";
});

resetBtn.addEventListener("click", resetScene);

window.addEventListener("resize", resizeSceneToViewport);

resetScene();
resizeSceneToViewport();
requestAnimationFrame(loop);
