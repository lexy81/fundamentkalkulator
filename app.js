const STORAGE_KEY = "fundament-laer-og-beregn-v1";
const PROJECTS_STORAGE_KEY = "fundament-project-archive-v1";
const ACTIVE_PROJECT_STORAGE_KEY = "fundament-project-archive-active-v1";
const DOCUMENT_DATABASE_NAME = "fundament-project-archive";
const concreteUnitWeight = 24;
const roundUpStep = 0.1;
const inputIds = [
  "roofArea",
  "deadLoad",
  "snowLoad",
  "extraLoad",
  "soilCapacity",
  "footingSide",
  "footingDepth",
  "footingCount",
  "baseMoment",
  "reinforcementRate"
];

const numberFormatter = new Intl.NumberFormat("nb-NO", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

const shortFormatter = new Intl.NumberFormat("nb-NO", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1
});

function value(id) {
  const parsed = Number.parseFloat(document.querySelector(`#${id}`).value);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function format(valueToFormat, unit) {
  return `${numberFormatter.format(valueToFormat)} ${unit}`;
}

function compute(inputs) {
  const roofLoad = inputs.roofArea * (inputs.deadLoad + inputs.snowLoad);
  const columnLoad = roofLoad + inputs.extraLoad;
  const footingCount = Math.max(1, Math.round(inputs.footingCount));
  const thickness = inputs.footingDepth;
  const side = inputs.footingSide;
  const area = side * side;
  const foundationWeight = area * thickness * concreteUnitWeight;
  const totalVertical = columnLoad + foundationWeight;
  const eccentricity = totalVertical > 0 ? inputs.baseMoment / totalVertical : 0;
  const averagePressure = area > 0 ? totalVertical / area : Infinity;
  const momentPressure = side > 0 ? 6 * inputs.baseMoment / (side * side * side) : Infinity;
  const maxPressure = averagePressure + momentPressure;
  const minPressure = averagePressure - momentPressure;
  const concreteVolume = area * thickness * footingCount;
  const reinforcementMass = concreteVolume * inputs.reinforcementRate;

  let recommendedSide = null;
  if (inputs.soilCapacity > 0 && thickness > 0) {
    for (let candidate = 0.5; candidate <= 10; candidate += roundUpStep) {
      const candidateArea = candidate * candidate;
      const candidateWeight = candidateArea * thickness * concreteUnitWeight;
      const candidateVertical = columnLoad + candidateWeight;
      const candidateAveragePressure = candidateVertical / candidateArea;
      const candidateMomentPressure = 6 * inputs.baseMoment / (candidate * candidate * candidate);
      const candidateMaxPressure = candidateAveragePressure + candidateMomentPressure;
      const candidateMinPressure = candidateAveragePressure - candidateMomentPressure;
      if (candidateMaxPressure <= inputs.soilCapacity && candidateMinPressure >= 0) {
        recommendedSide = Number(candidate.toFixed(1));
        break;
      }
    }
  }

  return {
    roofLoad,
    columnLoad,
    footingCount,
    foundationWeight,
    totalVertical,
    eccentricity,
    averagePressure,
    maxPressure,
    minPressure,
    concreteVolume,
    reinforcementMass,
    reinforcementRate: inputs.reinforcementRate,
    recommendedSide,
    soilCapacity: inputs.soilCapacity,
    side
  };
}

function readInputs() {
  return Object.fromEntries(inputIds.map((id) => [id, value(id)]));
}

function updateResults() {
  const inputs = readInputs();
  const statusBadge = document.querySelector("#statusBadge");
  const resultMessage = document.querySelector("#resultMessage");
  updateSectionDimensions(inputs);
  const invalidFields = inputIds.filter((id) => !Number.isFinite(inputs[id]));
  const invalidConstraints = [];

  if (inputs.roofArea < 0) invalidConstraints.push("lastareal");
  if (inputs.deadLoad < 0) invalidConstraints.push("egenlast");
  if (inputs.snowLoad < 0) invalidConstraints.push("snølast");
  if (inputs.extraLoad < 0) invalidConstraints.push("andre laster");
  if (inputs.soilCapacity <= 0) invalidConstraints.push("tillatt grunntrykk");
  if (inputs.footingSide < 0.3) invalidConstraints.push("sålebredde (min. 0,3 m)");
  if (inputs.footingDepth < 0.15) invalidConstraints.push("såletykkelse (min. 0,15 m)");
  if (inputs.footingCount < 1) invalidConstraints.push("antall fundamenter (min. 1)");
  if (inputs.baseMoment < 0) invalidConstraints.push("moment");
  if (inputs.reinforcementRate < 0) invalidConstraints.push("armeringssats (kg/m³)");

  const invalid = [...invalidFields, ...invalidConstraints];
  if (invalid.length > 0) {
    statusBadge.textContent = "Sjekk inndata";
    statusBadge.className = "status-badge danger";
    resultMessage.className = "result-message danger";
    resultMessage.textContent = `Fyll inn gyldige verdier. Kontroller: ${[...new Set(invalid)].join(", ")}.`;
    document.querySelector("#columnLoad").textContent = "–";
    document.querySelector("#maxPressure").textContent = "–";
    document.querySelector("#pressureRange").textContent = "–";
    document.querySelector("#concreteVolume").textContent = "–";
    document.querySelector("#reinforcementRateResult").textContent = "–";
    document.querySelector("#reinforcementTotal").textContent = "Estimert totalmengde: –";
    document.querySelector("#recommendedSide").textContent = "–";
    document.querySelector("#sectionLoad").textContent = "N = –";
    document.querySelector("#sectionPressure").textContent = "q = –";
    saveInputs();
    return;
  }

  const result = compute(inputs);

  document.querySelector("#columnLoad").textContent = format(result.columnLoad, "kN");
  document.querySelector("#maxPressure").textContent = Number.isFinite(result.maxPressure) ? format(result.maxPressure, "kPa") : "–";
  document.querySelector("#pressureRange").textContent = Number.isFinite(result.minPressure)
    ? `Min. ${numberFormatter.format(result.minPressure)} kPa`
    : "Trykk kan ikke beregnes";
  document.querySelector("#concreteVolume").textContent = `${numberFormatter.format(result.concreteVolume)} m³`;
  document.querySelector("#reinforcementRateResult").textContent = format(result.reinforcementRate, "kg/m³");
  document.querySelector("#reinforcementTotal").textContent = `Estimert totalmengde: ${format(result.reinforcementMass, "kg")}`;
  document.querySelector("#recommendedSide").textContent = result.recommendedSide === null
    ? "> 10,0 m"
    : `${shortFormatter.format(result.recommendedSide)} m`;

  statusBadge.className = "status-badge";
  resultMessage.className = "result-message";

  if (result.recommendedSide === null) {
    statusBadge.textContent = "Utenfor modell";
    statusBadge.classList.add("danger");
    resultMessage.textContent = "Modellen finner ikke en såle under 10,0 m som tilfredsstiller den forenklede kontrollen. Kontroller inndata og få løsningen vurdert av fagperson.";
    resultMessage.classList.add("danger");
  } else if (result.minPressure < 0) {
    statusBadge.textContent = "Ujevnt trykk";
    statusBadge.classList.add("danger");
    resultMessage.textContent = `Resultanten ligger utenfor midtre tredjedel (e = ${numberFormatter.format(result.eccentricity)} m). Beregnet min. kontakttrykk blir negativt, så full kontakt kan ikke forutsettes. Denne appen beregner ikke delvis kontakt.`;
    resultMessage.classList.add("danger");
  } else if (result.maxPressure > result.soilCapacity) {
    statusBadge.textContent = "Over oppgitt verdi";
    statusBadge.classList.add("warning");
    resultMessage.textContent = `Maksimalt forenklet kanttrykk er ${numberFormatter.format(result.maxPressure)} kPa, over oppgitt tillatt grunntrykk ${numberFormatter.format(result.soilCapacity)} kPa. Se dette kun som en indikasjon på at sålen må vurderes på nytt.`;
    resultMessage.classList.add("warning");
  } else {
    statusBadge.textContent = "Innenfor enkel kontroll";
    resultMessage.textContent = `Kanttrykket ${numberFormatter.format(result.maxPressure)} kPa er ikke høyere enn oppgitt grunntrykksverdi ${numberFormatter.format(result.soilCapacity)} kPa i denne enkle modellen. Dette er ikke dokumentasjon på at fundamentet er sikkert eller normmessig dimensjonert.`;
  }

  updateDiagram(result);
  saveInputs();
}

function updateDiagram(result) {
  const diagramDesc = document.querySelector("#diagramDesc");
  diagramDesc.textContent = `Skjematisk lastvei. Beregnet taklast ${numberFormatter.format(result.columnLoad)} kilonewton, såle ${shortFormatter.format(result.side)} meter. Ikke målfast.`;
  document.querySelector("#sectionLoad").textContent = `N = ${shortFormatter.format(result.totalVertical)} kN`;
  document.querySelector("#sectionPressure").textContent = `qmax = ${shortFormatter.format(result.maxPressure)} kPa`;
}

function updateSectionDimensions(inputs) {
  document.querySelector("#sectionWidth").textContent = `B = ${shortFormatter.format(inputs.footingSide)} m`;
  document.querySelector("#sectionDepth").textContent = `h = ${shortFormatter.format(inputs.footingDepth)} m`;
}

function saveInputs() {
  const state = Object.fromEntries(inputIds.map((id) => [id, document.querySelector(`#${id}`).value]));
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function restoreInputs() {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (!stored) return;
  try {
    const state = JSON.parse(stored);
    inputIds.forEach((id) => {
      if (typeof state[id] === "string" || typeof state[id] === "number") {
        document.querySelector(`#${id}`).value = state[id];
      }
    });
    document.querySelector(".demo-tag").textContent = "EGNE INNDATA";
  } catch {
    localStorage.removeItem(STORAGE_KEY);
  }
}

function resetExample() {
  stopAnimation();
  const example = {
    roofArea: 50,
    deadLoad: 0.8,
    snowLoad: 2,
    extraLoad: 0,
    soilCapacity: 150,
    footingSide: 1.5,
    footingDepth: 0.4,
    footingCount: 4,
    baseMoment: 0,
    reinforcementRate: 100
  };
  inputIds.forEach((id) => {
    document.querySelector(`#${id}`).value = example[id];
  });
  document.querySelector(".demo-tag").textContent = "EKSEMPELDATA";
  updateResults();
}

let animationTimer;
let animationStep = 0;
let animationSteps = [];

function createAnimationSteps(result, inputs) {
  const roofFormula = `Ntak = ${numberFormatter.format(inputs.roofArea)} m² × (${numberFormatter.format(inputs.deadLoad)} + ${numberFormatter.format(inputs.snowLoad)}) kN/m² = ${numberFormatter.format(result.roofLoad)} kN`;
  const totalFormula = `N = ${numberFormatter.format(result.roofLoad)} + ${numberFormatter.format(inputs.extraLoad)} + ${numberFormatter.format(result.foundationWeight)} = ${numberFormatter.format(result.totalVertical)} kN`;
  const pressureFormula = inputs.baseMoment === 0
    ? `q = N/B² = ${numberFormatter.format(result.totalVertical)} / ${numberFormatter.format(inputs.footingSide)}² = ${numberFormatter.format(result.averagePressure)} kPa`
    : `qmax/min = N/B² ± 6M/B³ = ${numberFormatter.format(result.maxPressure)} / ${numberFormatter.format(result.minPressure)} kPa`;
  const comparison = result.maxPressure <= result.soilCapacity ? "≤" : ">";

  return [
    {
      label: "Taklast",
      formula: roofFormula,
      caption: "Lastarealet multipliseres med oppgitt egenlast og snølast. Vindlast inngår ikke i denne modellen."
    },
    {
      label: "Last til sålen",
      formula: totalFormula,
      caption: "Andre vertikale laster og anslått egenvekt av én betongsåle legges til."
    },
    {
      label: "Grunntrykk",
      formula: pressureFormula,
      caption: "Valgt fundamentareal fordeler lasten. Oppgitt moment gir høyere trykk på den ene kanten."
    },
    {
      label: "Enkel kontroll",
      formula: `qmax ${numberFormatter.format(result.maxPressure)} kPa ${comparison} oppgitt ${numberFormatter.format(result.soilCapacity)} kPa`,
      caption: "Dette er en avgrenset sammenligning – ikke dokumentasjon på bæreevne, setninger, armering eller sikkerhet."
    }
  ];
}

function showAnimationStep() {
  const step = animationSteps[animationStep];
  const card = document.querySelector("#animationCard");
  card.dataset.step = String(animationStep + 1);
  document.querySelector("#animationStepLabel").textContent =
    `${String(animationStep + 1).padStart(2, "0")} / 04 · ${step.label.toUpperCase()}`;
  document.querySelector("#animationEquation").textContent = step.formula;
  document.querySelector("#animationStepTitle").textContent = step.label.toUpperCase();
  document.querySelector("#animationCaptionText").textContent = step.caption;
  const progress = document.querySelector("#animationProgress");
  progress.style.width = `${((animationStep + 1) / animationSteps.length) * 100}%`;
  progress.parentElement.setAttribute("aria-valuenow", String(animationStep + 1));
}

function finishAnimation() {
  animationTimer = undefined;
  document.querySelector("#animationCard").classList.remove("is-playing");
  document.querySelector("#animationCard").dataset.step = "4";
  document.querySelector("#animationStepLabel").textContent = "04 / 04 · FERDIG";
  document.querySelector("#animateButton").textContent = "Spill igjen";
}

function scheduleNextAnimationStep() {
  animationTimer = setTimeout(() => {
    animationStep += 1;
    if (animationStep >= animationSteps.length) {
      finishAnimation();
      return;
    }
    showAnimationStep();
    scheduleNextAnimationStep();
  }, 4000);
}

function stopAnimation(message = "Spill gjennomgangen for å se hvordan inndataene blir til et forenklet grunntrykk.") {
  if (animationTimer) clearTimeout(animationTimer);
  animationTimer = undefined;
  animationStep = 0;
  animationSteps = [];
  const card = document.querySelector("#animationCard");
  card.classList.remove("is-playing");
  delete card.dataset.step;
  document.querySelector("#animateButton").textContent = "Spill beregningen";
  document.querySelector("#animationStepLabel").textContent = "KLAR · 00:16";
  document.querySelector("#animationEquation").textContent = "Ntak = A × (gk + sk)";
  document.querySelector("#animationStepTitle").textContent = "KLAR";
  document.querySelector("#animationCaptionText").textContent = message;
  const progress = document.querySelector("#animationProgress");
  progress.style.width = "0%";
  progress.parentElement.setAttribute("aria-valuenow", "0");
}

function playAnimation() {
  const card = document.querySelector("#animationCard");
  const button = document.querySelector("#animateButton");

  if (animationTimer) {
    clearTimeout(animationTimer);
    animationTimer = undefined;
    card.classList.remove("is-playing");
    button.textContent = "Fortsett";
    return;
  }

  if (animationSteps.length === 0 || animationStep >= animationSteps.length) {
    const inputs = readInputs();
    const invalid = inputIds.some((id) => !Number.isFinite(inputs[id]))
      || inputs.roofArea < 0
      || inputs.deadLoad < 0
      || inputs.snowLoad < 0
      || inputs.extraLoad < 0
      || inputs.soilCapacity <= 0
      || inputs.footingSide < 0.3
      || inputs.footingDepth < 0.15
      || inputs.footingCount < 1
      || inputs.baseMoment < 0
      || inputs.reinforcementRate < 0;
    if (invalid) {
      document.querySelector("#animationStepTitle").textContent = "KONTROLLER INNDATA";
      document.querySelector("#animationCaptionText").textContent = "Fyll inn gyldige verdier i kalkulatoren før du spiller gjennomgangen.";
      return;
    }
    animationSteps = createAnimationSteps(compute(inputs), inputs);
    animationStep = 0;
  }

  card.classList.add("is-playing");
  button.textContent = "Pause";
  showAnimationStep();
  scheduleNextAnimationStep();
}

inputIds.forEach((id) => {
  const input = document.querySelector(`#${id}`);
  input.addEventListener("input", () => {
    stopAnimation("Inndataene er endret. Spill beregningen på nytt for å oppdatere gjennomgangen.");
    document.querySelector(".demo-tag").textContent = "EGNE INNDATA";
    updateResults();
  });
});

document.querySelector("#resetButton").addEventListener("click", resetExample);
document.querySelector("#animateButton").addEventListener("click", playAnimation);

restoreInputs();
updateResults();

let ifcInventory = null;
let footingSchedule = [];
let rawReactions = [];
let skippedReactionRows = 0;
let selectedIfcFile = null;
let ifcBuildViewer = null;
let ifcBuildGeneration = 0;
let ifcBuildModulesPromise = null;
let archiveProjects = [];
let activeProjectId = null;
let projectDocuments = [];
let documentDatabase = null;
let documentObjectUrls = [];

const initialProjects = [
  {
    id: "boligprosjekt-eksempel",
    name: "Boligprosjekt (eksempel)",
    description: "Boligbygg · IFC og fundamentering",
    loadNeeds: []
  },
  {
    id: "naeringsbygg-eksempel",
    name: "Næringsbygg (eksempel)",
    description: "Næringsbygg · laster og fundamentering",
    loadNeeds: []
  }
];

const loadNeedDefinitions = [
  {
    id: "beam",
    label: "Last på bjelke eller konstruksjon",
    category: "Last på bjelke eller konstruksjon",
    guidance: "Be RIB om lastkombinasjoner og dimensjonerende opplagsreaksjoner, sammen med bjelke- eller konstruksjonstegninger."
  },
  {
    id: "roof",
    label: "Taklast (snø- og vindlast)",
    category: "Taklast (snø- og vindlast)",
    guidance: "Innhent takplan og beregnet egenlast, stedstilpasset snølast og vindlast. Be om reaksjoner ved søyler og vegger."
  },
  {
    id: "floor",
    label: "Gulvlast",
    category: "Gulvlast",
    guidance: "Innhent dekkeplan, brukskategori/nyttelast, permanente laster og eventuelle konsentrerte punkt- eller hjullaster."
  },
  {
    id: "crane",
    label: "Løfteutstyr/kranlast",
    category: "Løfteutstyr/kranlast",
    guidance: "Be leverandøren om største hjul- eller støtteraksjoner for aktuelle lasttilfeller, plassering og dynamiske tillegg."
  },
  {
    id: "axle",
    label: "Aksellast på kjøretøy",
    category: "Aksellast på kjøretøy",
    guidance: "Innhent aksel- og hjullaster, akselavstander, dekk-/kontaktflater og kjøretøyets plassering i dimensjonerende tilfeller."
  }
];

function openDocumentDatabase() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error("Denne nettleseren støtter ikke lokal lagring av dokumenter."));
      return;
    }

    const request = window.indexedDB.open(DOCUMENT_DATABASE_NAME, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains("documents")) {
        const store = database.createObjectStore("documents", { keyPath: "id", autoIncrement: true });
        store.createIndex("projectId", "projectId", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Kunne ikke åpne det lokale prosjektarkivet."));
    request.onblocked = () => reject(new Error("Prosjektarkivet er blokkert av en annen åpen appfane. Lukk den andre fanen og prøv igjen."));
  });
}

function readArchiveProjects() {
  const savedProjects = localStorage.getItem(PROJECTS_STORAGE_KEY);
  if (savedProjects === null) {
    const projects = initialProjects.map((project) => ({ ...project }));
    localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(projects));
    return projects;
  }

  const projects = JSON.parse(savedProjects);
  if (!Array.isArray(projects) || projects.some((project) =>
    typeof project.id !== "string" || typeof project.name !== "string" || typeof project.description !== "string"
  )) {
    throw new Error("Prosjektlisten i nettleserens lokale lagring har ugyldig format.");
  }
  const validLoadNeeds = new Set(loadNeedDefinitions.map((need) => need.id));
  projects.forEach((project) => {
    if (!Array.isArray(project.loadNeeds) || project.loadNeeds.some((id) => !validLoadNeeds.has(id))) {
      project.loadNeeds = [];
    }
  });
  return projects;
}

function saveArchiveProjects() {
  localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(archiveProjects));
}

function queryProjectDocuments(projectId, countOnly = false) {
  return new Promise((resolve, reject) => {
    const transaction = documentDatabase.transaction("documents", "readonly");
    const index = transaction.objectStore("documents").index("projectId");
    const request = countOnly ? index.count(projectId) : index.getAll(projectId);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Kunne ikke lese dokumentene fra prosjektarkivet."));
  });
}

function addProjectDocument(projectId, category, file) {
  return new Promise((resolve, reject) => {
    const transaction = documentDatabase.transaction("documents", "readwrite");
    const request = transaction.objectStore("documents").add({
      projectId,
      category,
      name: file.name,
      size: file.size,
      type: file.type,
      blob: file,
      addedAt: new Date().toISOString()
    });
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = () => reject(transaction.error || new Error(`Kunne ikke lagre ${file.name}.`));
    transaction.onabort = () => reject(transaction.error || new Error(`Lagring av ${file.name} ble avbrutt.`));
  });
}

function deleteProjectDocument(documentId) {
  return new Promise((resolve, reject) => {
    const transaction = documentDatabase.transaction("documents", "readwrite");
    transaction.objectStore("documents").delete(documentId);
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error || new Error("Kunne ikke fjerne dokumentet fra arkivet."));
    transaction.onabort = () => reject(transaction.error || new Error("Fjerning av dokumentet ble avbrutt."));
  });
}

async function renderProjectDocuments() {
  const list = document.querySelector("#projectDocumentList");
  list.replaceChildren();
  documentObjectUrls.forEach((url) => URL.revokeObjectURL(url));
  documentObjectUrls = [];

  try {
    projectDocuments = await queryProjectDocuments(activeProjectId);
  } catch (error) {
    setArchiveStatus(error instanceof Error ? error.message : "Kunne ikke lese prosjektarkivet.", "error");
    return;
  }

  projectDocuments.forEach((documentEntry) => {
    const item = document.createElement("li");
    item.className = "document-item";

    const category = document.createElement("span");
    category.className = "document-item-meta";
    category.textContent = documentEntry.category;

    const name = document.createElement("span");
    name.className = "document-item-name";
    name.textContent = documentEntry.name;

    const size = document.createElement("span");
    size.className = "document-item-meta";
    size.textContent = `${numberFormatter.format(documentEntry.size / 1024 / 1024)} MB`;

    const openLink = document.createElement("a");
    const url = URL.createObjectURL(documentEntry.blob);
    documentObjectUrls.push(url);
    openLink.href = url;
    openLink.target = "_blank";
    openLink.rel = "noopener noreferrer";
    openLink.textContent = "Åpne";

    const removeButton = document.createElement("button");
    removeButton.className = "document-remove";
    removeButton.type = "button";
    removeButton.textContent = "Fjern";
    removeButton.setAttribute("aria-label", `Fjern ${documentEntry.name}`);
    removeButton.addEventListener("click", async () => {
      removeButton.disabled = true;
      try {
        await deleteProjectDocument(documentEntry.id);
        await renderArchive();
      } catch (error) {
        setArchiveStatus(error instanceof Error ? error.message : "Kunne ikke fjerne dokumentet.", "error");
        removeButton.disabled = false;
      }
    });

    item.append(category, name, size, openLink, removeButton);
    list.appendChild(item);
  });

  setArchiveStatus(projectDocuments.length
    ? `${projectDocuments.length} dokument${projectDocuments.length === 1 ? "" : "er"} lagret for dette prosjektet.`
    : "Ingen dokumenter lagret for dette prosjektet.");
}

function setArchiveStatus(message, kind = "") {
  const status = document.querySelector("#documentStatus");
  status.className = `import-status${kind ? ` ${kind}` : ""}`;
  status.textContent = message;
}

function renderLoadNeedGuidance(selectedIds) {
  const guidance = document.querySelector("#loadNeedGuidance");
  guidance.replaceChildren();
  const selectedNeeds = loadNeedDefinitions.filter((need) => selectedIds.includes(need.id));
  document.querySelector("#startLoadCalculations").disabled = selectedNeeds.length === 0;
  if (selectedNeeds.length === 0) {
    guidance.textContent = "Velg lasttyper for å se anbefalt underlag.";
    return;
  }

  const introduction = document.createElement("p");
  introduction.textContent = "For valgte tema, innhent dette grunnlaget fra ansvarlig fagperson eller leverandør:";
  const list = document.createElement("ul");
  selectedNeeds.forEach((need) => {
    const item = document.createElement("li");
    const category = document.createElement("strong");
    category.textContent = `${need.category}: `;
    item.append(category, document.createTextNode(need.guidance));
    list.append(item);
  });
  guidance.append(introduction, list);
}

function renderLoadNeedFilter(project) {
  const selectedIds = Array.isArray(project.loadNeeds) ? project.loadNeeds : [];
  clearLoadStartState();
  document.querySelectorAll("#loadNeedFilter input[type='checkbox']").forEach((input) => {
    input.checked = selectedIds.includes(input.value);
  });
  renderLoadNeedGuidance(selectedIds);
}

function clearLoadStartState() {
  document.querySelector("#loadStartMessage").hidden = true;
  document.querySelectorAll(".load-guided-input").forEach((label) => {
    label.classList.remove("load-guided-input");
  });
}

document.querySelector("#loadNeedFilter").addEventListener("change", () => {
  const project = archiveProjects.find((entry) => entry.id === activeProjectId);
  if (!project) return;

  clearLoadStartState();
  const previousLoadNeeds = project.loadNeeds;
  project.loadNeeds = Array.from(document.querySelectorAll("#loadNeedFilter input[type='checkbox']:checked"))
    .map((input) => input.value);
  try {
    saveArchiveProjects();
    renderLoadNeedGuidance(project.loadNeeds);
  } catch (error) {
    project.loadNeeds = previousLoadNeeds;
    renderLoadNeedFilter(project);
    setArchiveStatus(error instanceof Error ? error.message : "Kunne ikke lagre valgte lasttyper.", "error");
  }
});

document.querySelector("#startLoadCalculations").addEventListener("click", () => {
  const selectedIds = Array.from(document.querySelectorAll("#loadNeedFilter input[type='checkbox']:checked"))
    .map((input) => input.value);
  const selectedNeeds = loadNeedDefinitions.filter((need) => selectedIds.includes(need.id));
  if (selectedNeeds.length === 0) return;

  clearLoadStartState();
  const hasRoofLoad = selectedIds.includes("roof");
  const hasOtherLoad = selectedIds.some((id) => id !== "roof");
  const inputIdsToGuide = [];
  const guidance = [`Valgte tema: ${selectedNeeds.map((need) => need.label).join(", ")}.`];

  if (hasRoofLoad) {
    inputIdsToGuide.push("roofArea", "deadLoad", "snowLoad");
    guidance.push("Fyll inn takareal, egenlast og snølast. Vindlast inngår ikke i denne forenklede beregningen.");
  }
  if (hasOtherLoad) {
    inputIdsToGuide.push("extraLoad", "baseMoment");
    guidance.push("For øvrige tema må du hente ferdig vertikal reaksjon ved fundamentet fra RIB eller leverandør. Oppgi eventuelt moment; appen omregner ikke rå bjelke-, gulv-, kran- eller aksellaster.");
  }

  const message = document.querySelector("#loadStartMessage");
  message.textContent = guidance.join(" ");
  message.hidden = false;
  inputIdsToGuide.forEach((id) => {
    document.querySelector(`#${id}`).closest("label").classList.add("load-guided-input");
  });
  document.querySelector("#inputs").scrollIntoView({ behavior: "smooth", block: "start" });
  document.querySelector(`#${inputIdsToGuide[0]}`).focus();
});

async function renderArchive() {
  try {
    const cards = document.querySelector("#projectCards");
    cards.replaceChildren();

    for (const project of archiveProjects) {
      const count = await queryProjectDocuments(project.id, true);
      const card = document.createElement("button");
      card.type = "button";
      card.className = `project-card${project.id === activeProjectId ? " is-active" : ""}`;
      card.setAttribute("aria-pressed", String(project.id === activeProjectId));

      const name = document.createElement("strong");
      name.textContent = project.name;
      const description = document.createElement("span");
      description.textContent = project.description || "Ingen beskrivelse";
      const documentCount = document.createElement("small");
      documentCount.textContent = `${count} dokument${count === 1 ? "" : "er"}`;
      card.append(name, description, documentCount);
      card.addEventListener("click", async () => {
        activeProjectId = project.id;
        try {
          localStorage.setItem(ACTIVE_PROJECT_STORAGE_KEY, activeProjectId);
          await renderArchive();
        } catch (error) {
          setArchiveStatus(error instanceof Error ? error.message : "Kunne ikke bytte prosjekt.", "error");
        }
      });
      cards.append(card);
    }

    const activeProject = archiveProjects.find((project) => project.id === activeProjectId);
    const overview = document.querySelector("#activeProjectOverview");
    overview.replaceChildren();
    if (activeProject) {
      const heading = document.createElement("h4");
      heading.textContent = activeProject.name;
      const description = document.createElement("p");
      description.textContent = activeProject.description || "Ingen beskrivelse lagt til.";
      overview.append(heading, description);
      renderLoadNeedFilter(activeProject);
    }
    await renderProjectDocuments();
  } catch (error) {
    setArchiveStatus(error instanceof Error ? error.message : "Kunne ikke vise prosjektarkivet.", "error");
  }
}

document.querySelector("#newProjectButton").addEventListener("click", () => {
  document.querySelector("#newProjectForm").hidden = false;
  document.querySelector("#newProjectName").focus();
});

document.querySelector("#cancelNewProject").addEventListener("click", () => {
  const form = document.querySelector("#newProjectForm");
  form.reset();
  form.hidden = true;
});

document.querySelector("#newProjectForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const nameInput = document.querySelector("#newProjectName");
  const descriptionInput = document.querySelector("#newProjectDescription");
  const name = nameInput.value.trim();
  if (!name) return;

  const project = {
    id: `project-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    description: descriptionInput.value.trim(),
    loadNeeds: []
  };
  archiveProjects.push(project);
  const previousActiveProjectId = activeProjectId;
  activeProjectId = project.id;
  try {
    saveArchiveProjects();
    localStorage.setItem(ACTIVE_PROJECT_STORAGE_KEY, activeProjectId);
  } catch (error) {
    archiveProjects = archiveProjects.filter((entry) => entry.id !== project.id);
    activeProjectId = previousActiveProjectId;
    setArchiveStatus(error instanceof Error ? error.message : "Kunne ikke opprette prosjektet.", "error");
    return;
  }
  form.reset();
  form.hidden = true;
  await renderArchive();
});

document.querySelector("#projectDocumentFile").addEventListener("change", async (event) => {
  const fileInput = event.currentTarget;
  const files = Array.from(fileInput.files || []);
  if (files.length === 0) return;

  const invalidFiles = files.filter((file) => !/\.(pdf|png|jpe?g)$/i.test(file.name));
  if (invalidFiles.length > 0) {
    setArchiveStatus("Bare PDF-, PNG- og JPG-filer støttes som referansedokumenter.", "error");
    fileInput.value = "";
    return;
  }

  const category = document.querySelector("#documentCategory").value;
  let savedCount = 0;
  try {
    for (const file of files) {
      await addProjectDocument(activeProjectId, category, file);
      savedCount += 1;
    }
    await renderArchive();
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Ukjent feil ved lagring.";
    setArchiveStatus(`${savedCount} av ${files.length} filer ble lagret. ${reason}`, "error");
  }
  fileInput.value = "";
});

async function initializeProjectArchive() {
  try {
    archiveProjects = readArchiveProjects();
    if (archiveProjects.length === 0) {
      archiveProjects = initialProjects.map((project) => ({ ...project }));
      saveArchiveProjects();
    }
    activeProjectId = localStorage.getItem(ACTIVE_PROJECT_STORAGE_KEY);
    if (!archiveProjects.some((project) => project.id === activeProjectId)) {
      activeProjectId = archiveProjects[0].id;
      localStorage.setItem(ACTIVE_PROJECT_STORAGE_KEY, activeProjectId);
    }
    documentDatabase = await openDocumentDatabase();
    await renderArchive();
    document.querySelector("#projectDocumentFile").disabled = false;
  } catch (error) {
    setArchiveStatus(error instanceof Error ? error.message : "Kunne ikke starte prosjektarkivet.", "error");
  }
}

initializeProjectArchive();

function setImportStatus(message, kind = "") {
  const status = document.querySelector("#ifcStatus");
  status.textContent = message;
  status.className = `import-status${kind ? ` ${kind}` : ""}`;
}

function setReactionStatus(message, kind = "") {
  const status = document.querySelector("#reactionStatus");
  status.textContent = message;
  status.className = `import-status${kind ? ` ${kind}` : ""}`;
}

function readIfcEntity(line) {
  const match = line.match(/^\s*#\d+\s*=\s*(IFC[A-Z0-9_]+)\s*\(/i);
  return match ? match[1].toUpperCase() : null;
}

function parseIfcSupport(line, entityType) {
  const match = line.match(/=\s*IFC(?:COLUMN|WALLSTANDARDCASE|WALL)\(\s*'([^']*)',\s*(?:#\d+|\$)\s*,\s*'([^']*)'/i);
  if (!match) return null;
  return {
    globalId: match[1],
    type: entityType.includes("WALL") ? "wall" : "column",
    name: match[2] || entityType
  };
}

async function scanIfcFile(file) {
  const counts = Object.create(null);
  const supportElements = [];
  let schema = "IFC-versjon ikke angitt";
  let loadBearingTrue = 0;
  let loadBearingFalse = 0;
  let structuralActionEntities = 0;
  let hasStart = false;
  let hasEnd = false;

  function processLine(line) {
    if (line.includes("ISO-10303-21;")) hasStart = true;
    if (line.includes("END-ISO-10303-21;")) hasEnd = true;
    const schemaMatch = line.match(/FILE_SCHEMA\s*\(\s*\(\s*'([^']+)'/i);
    if (schemaMatch) schema = schemaMatch[1];

    const entity = readIfcEntity(line);
    if (entity) {
      counts[entity] = (counts[entity] || 0) + 1;
      if (entity.startsWith("IFCSTRUCTURAL")) structuralActionEntities += 1;
      if (entity === "IFCCOLUMN" || entity === "IFCWALL" || entity === "IFCWALLSTANDARDCASE") {
        const element = parseIfcSupport(line, entity);
        if (element && element.globalId) supportElements.push(element);
      }
    }

    if (/=IFCPROPERTYSINGLEVALUE\('LoadBearing'/i.test(line)) {
      if (/IFCBOOLEAN\(\.T\.\)/i.test(line)) loadBearingTrue += 1;
      else if (/IFCBOOLEAN\(\.F\.\)/i.test(line)) loadBearingFalse += 1;
    }
  }

  if (typeof file.stream !== "function") {
    throw new Error("Nettleseren støtter ikke strømming av store IFC-filer.");
  }

  const reader = file.stream().getReader();
  const decoder = new TextDecoder();
  let remainder = "";
  let bytesRead = 0;
  let lastProgress = -1;

  try {
    while (true) {
      const { value: chunk, done } = await reader.read();
      if (done) break;
      bytesRead += chunk.byteLength;
      const text = remainder + decoder.decode(chunk, { stream: true });
      const lines = text.split(/\r?\n/);
      remainder = lines.pop() || "";
      lines.forEach(processLine);
      const progress = Math.floor(bytesRead / file.size * 100);
      if (progress >= lastProgress + 5 || progress === 100) {
        lastProgress = progress;
        setImportStatus(`Leser IFC lokalt … ${progress}%`);
      }
    }
    remainder += decoder.decode();
    if (remainder) processLine(remainder);
  } finally {
    reader.releaseLock();
  }

  if (!hasStart || !hasEnd || Object.keys(counts).length === 0) {
    throw new Error("Filen ser ikke ut til å være en gyldig IFC STEP-fil.");
  }

  return {
    fileName: file.name,
    schema,
    counts,
    supportElements,
    loadBearingTrue,
    loadBearingFalse,
    structuralActionEntities
  };
}

function displayIfcInventory(inventory) {
  document.querySelector("#ifcFileName").textContent = inventory.fileName;
  document.querySelector("#ifcSchema").textContent = inventory.schema;
  document.querySelector("#ifcColumns").textContent = inventory.counts.IFCCOLUMN || 0;
  document.querySelector("#ifcWalls").textContent = (inventory.counts.IFCWALLSTANDARDCASE || 0) + (inventory.counts.IFCWALL || 0);
  document.querySelector("#ifcSlabs").textContent = inventory.counts.IFCSLAB || 0;
  document.querySelector("#ifcBeams").textContent = inventory.counts.IFCBEAM || 0;
  document.querySelector("#ifcFootings").textContent = inventory.counts.IFCFOOTING || 0;
  document.querySelector("#ifcStoreys").textContent = inventory.counts.IFCBUILDINGSTOREY || 0;

  const finding = document.querySelector("#ifcLoadFinding");
  if (inventory.structuralActionEntities === 0) {
    finding.textContent = `Fant ingen IFC-strukturobjekter for laster eller reaksjoner. Modellen har ${inventory.loadBearingTrue} LoadBearing=true og ${inventory.loadBearingFalse} LoadBearing=false egenskapsverdier, men dette er ikke krefter. Hent reaksjoner ved fundamentnivå fra RIB.`;
  } else {
    finding.textContent = `Fant ${inventory.structuralActionEntities} IFC-strukturobjekter. Kontroller manuelt om disse faktisk inneholder dimensjonerende reaksjoner ved fundamentnivå; elementtelling alene gir ikke lastverdier.`;
  }

  document.querySelector("#ifcSummary").hidden = false;
  document.querySelector("#ifcBuildSection").hidden = false;
  document.querySelector("#ifcBuildStart").disabled = false;
  document.querySelector("#downloadReactionTemplate").disabled = inventory.supportElements.length === 0;
  document.querySelector("#reactionFile").disabled = inventory.supportElements.length === 0;
  setImportStatus(`IFC lest lokalt. Fant ${inventory.supportElements.length} søyle-/veggobjekter med GlobalId.`, "success");
  updateExperienceEstimate();
}

function updateExperienceEstimate() {
  const summary = document.querySelector("#experienceSummary");
  const floors = value("estimateFloors");
  const areaMin = value("estimateAreaMin");
  const areaMax = value("estimateAreaMax");
  const floorLoadMin = value("estimateFloorLoadMin");
  const floorLoadMax = value("estimateFloorLoadMax");
  const roofLoadMin = value("estimateRoofLoadMin");
  const roofLoadMax = value("estimateRoofLoadMax");
  const soilMin = value("estimateSoilMin");
  const soilMax = value("estimateSoilMax");
  const thickness = value("footingDepth");

  summary.hidden = false;
  if (!Number.isInteger(floors) || floors <= 0) {
    summary.className = "reaction-summary estimate-summary warning";
    summary.textContent = "Oppgi hvor mange etasjeplan én representativ søyle antas å bære. IFC-etasjenivåobjektene angir ikke dette.";
    return;
  }

  const inputsValid = Number.isInteger(floors) && floors > 0
    && areaMin > 0 && areaMax >= areaMin
    && floorLoadMin >= 0 && floorLoadMax >= floorLoadMin
    && roofLoadMin >= 0 && roofLoadMax >= roofLoadMin
    && soilMin > 0 && soilMax >= soilMin
    && thickness >= 0.15 && soilMin > concreteUnitWeight * thickness;

  if (!inputsValid) {
    summary.className = "reaction-summary estimate-summary warning";
    summary.textContent = "Kontroller intervallene: verdiene må være gyldige, lav verdi må ikke overstige høy verdi, og grunntrykket må overstige sålens egenvekt.";
    return;
  }

  const lowLoad = areaMin * (floors * floorLoadMin + roofLoadMin);
  const highLoad = areaMax * (floors * floorLoadMax + roofLoadMax);
  const roundWidthUp = (load, soilCapacity) => Math.ceil(Math.sqrt(load / (soilCapacity - concreteUnitWeight * thickness)) / roundUpStep - 1e-10) * roundUpStep;
  const lowWidth = roundWidthUp(lowLoad, soilMax);
  const highWidth = roundWidthUp(highLoad, soilMin);
  const lowPressure = lowLoad / (lowWidth * lowWidth) + concreteUnitWeight * thickness;
  const highPressure = highLoad / (highWidth * highWidth) + concreteUnitWeight * thickness;

  summary.className = "reaction-summary estimate-summary warning";
  summary.textContent = `Med disse forutsetningene blir lasten på én representativ søyle anslått til ${numberFormatter.format(lowLoad)}–${numberFormatter.format(highLoad)} kN. Enkel, sentrisk grunntrykkskontroll gir sålebredde omtrent ${shortFormatter.format(lowWidth)}–${shortFormatter.format(highWidth)} m (lavt lastestimat mot høyt grunntrykk til høyt lastestimat mot lavt grunntrykk). Beregnet trykk etter avrunding: ${numberFormatter.format(lowPressure)}–${numberFormatter.format(highPressure)} kPa. Dette er ikke fordelt på modellens søyler, og sier ikke hvor mange fundamenter bygget trenger.`;
}

[
  "estimateFloors",
  "estimateAreaMin",
  "estimateAreaMax",
  "estimateFloorLoadMin",
  "estimateFloorLoadMax",
  "estimateRoofLoadMin",
  "estimateRoofLoadMax",
  "estimateSoilMin",
  "estimateSoilMax",
  "footingDepth"
].forEach((id) => {
  document.querySelector(`#${id}`).addEventListener("input", updateExperienceEstimate);
});

const IFC_ENGINE_VERSION = "0.0.81";
const THREE_VERSION = "0.187.0";
const countFormatter = new Intl.NumberFormat("nb-NO", { maximumFractionDigits: 0 });
const IFC_BUILD_STAGES = [
  { label: "Fundamenter og underbygg", pattern: /FOOTING|PILE|FOUNDATION|PILECAP|BASESLAB/ },
  { label: "Bæresystem", pattern: /COLUMN|BEAM|MEMBER|BRACE|PLATE|TENDON|REINFORC|STRUCTURAL/ },
  { label: "Dekker, vegger og åpninger", pattern: /WALL|SLAB|ROOF|DOOR|WINDOW|STAIR|RAMP|CURTAIN|RAILING|COVERING|CHIMNEY/ },
  { label: "Øvrige bygningsdeler", pattern: /.*/ }
];
const IFC_STAGE_COLORS = [0x9c8170, 0x637f83, 0xc3c9b9, 0x9babb0];

function setIfcBuildStatus(message, kind = "") {
  const status = document.querySelector("#ifcBuildStatus");
  status.textContent = message;
  status.className = `import-status${kind ? ` ${kind}` : ""}`;
}

function setIfcBuildProgress(percent, stage) {
  const progress = document.querySelector("#ifcBuildProgress");
  progress.value = Math.max(0, Math.min(100, percent));
  document.querySelector("#ifcBuildPercent").textContent = `${Math.round(progress.value)}%`;
  document.querySelector("#ifcBuildStage").textContent = stage;
}

function clearIfcBuildViewer() {
  if (!ifcBuildViewer) return;

  cancelAnimationFrame(ifcBuildViewer.renderFrame);
  if (ifcBuildViewer.resizeObserver) ifcBuildViewer.resizeObserver.disconnect();
  if (ifcBuildViewer.resizeHandler) window.removeEventListener("resize", ifcBuildViewer.resizeHandler);
  ifcBuildViewer.canvas.removeEventListener("pointerdown", ifcBuildViewer.pointerDown);
  ifcBuildViewer.canvas.removeEventListener("pointermove", ifcBuildViewer.pointerMove);
  ifcBuildViewer.canvas.removeEventListener("pointerup", ifcBuildViewer.pointerUp);
  ifcBuildViewer.canvas.removeEventListener("pointercancel", ifcBuildViewer.pointerUp);
  ifcBuildViewer.canvas.removeEventListener("wheel", ifcBuildViewer.wheel);

  const geometries = new Set();
  const materials = new Set();
  ifcBuildViewer.scene.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    if (!object.material) return;
    if (Array.isArray(object.material)) object.material.forEach((material) => materials.add(material));
    else materials.add(object.material);
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
  ifcBuildViewer.renderer.dispose();
  ifcBuildViewer = null;
}

function loadIfcBuildModules() {
  if (!ifcBuildModulesPromise) {
    ifcBuildModulesPromise = Promise.all([
      import(`https://cdn.jsdelivr.net/npm/three@${THREE_VERSION}/build/three.module.js`),
      import(`https://cdn.jsdelivr.net/npm/web-ifc@${IFC_ENGINE_VERSION}/web-ifc-api.js`)
    ]).catch((error) => {
      ifcBuildModulesPromise = null;
      throw error;
    });
  }
  return ifcBuildModulesPromise;
}

function getIfcBuildStage(typeName) {
  const stageIndex = IFC_BUILD_STAGES.findIndex((stage) => stage.pattern.test(typeName));
  return stageIndex < 0 ? IFC_BUILD_STAGES.length - 1 : stageIndex;
}

function createIfcBufferGeometry(THREE, api, modelID, geometryExpressID) {
  const ifcGeometry = api.GetGeometry(modelID, geometryExpressID);
  try {
    const vertexData = api.GetVertexArray(ifcGeometry.GetVertexData(), ifcGeometry.GetVertexDataSize());
    if (!vertexData.length || vertexData.length % 6 !== 0) return null;

    const positions = new Float32Array(vertexData.length / 2);
    const normals = new Float32Array(vertexData.length / 2);
    for (let source = 0, target = 0; source < vertexData.length; source += 6, target += 3) {
      positions[target] = vertexData[source];
      positions[target + 1] = vertexData[source + 1];
      positions[target + 2] = vertexData[source + 2];
      normals[target] = vertexData[source + 3];
      normals[target + 1] = vertexData[source + 4];
      normals[target + 2] = vertexData[source + 5];
    }

    const indices = api.GetIndexArray(ifcGeometry.GetIndexData(), ifcGeometry.GetIndexDataSize());
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    if (indices.length) geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    else geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return geometry;
  } finally {
    ifcGeometry.delete();
  }
}

function createIfcBuildViewer(THREE, batches) {
  const canvas = document.querySelector("#ifcBuildCanvas");
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xdce8e7);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 1000000);
  camera.up.set(0, 0, 1);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x73827e, 2.2));

  const keyLight = new THREE.DirectionalLight(0xfff5e6, 2.5);
  keyLight.position.set(-1.5, -2, 3);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xb9d7e2, 1.1);
  fillLight.position.set(2, 1, 1.5);
  scene.add(fillLight);

  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.72,
    metalness: 0.03,
    side: THREE.DoubleSide
  });
  const modelRoot = new THREE.Group();
  const stageGroups = IFC_BUILD_STAGES.map((stage) => ({
    label: stage.label,
    group: new THREE.Group(),
    instanceCount: 0
  }));
  stageGroups.forEach((stage) => {
    stage.group.visible = false;
    modelRoot.add(stage.group);
  });

  batches.forEach((batch) => {
    const mesh = new THREE.InstancedMesh(batch.geometry, material, batch.transforms.length);
    for (let index = 0; index < batch.transforms.length; index += 1) {
      mesh.setMatrixAt(index, batch.transforms[index]);
      mesh.setColorAt(index, batch.colors[index]);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    stageGroups[batch.stageIndex].group.add(mesh);
    stageGroups[batch.stageIndex].instanceCount += batch.transforms.length;
  });

  const populatedStages = stageGroups.filter((stage) => stage.instanceCount > 0);
  if (populatedStages.length === 0) throw new Error("Fant ingen IFC-geometri som kan vises.");
  scene.add(modelRoot);
  stageGroups.forEach((stage) => { stage.group.visible = true; });
  modelRoot.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(modelRoot);
  if (bounds.isEmpty()) throw new Error("IFC-geometrien mangler gyldige koordinater.");

  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const radius = Math.max(size.length() / 2, 1);
  modelRoot.position.sub(center);
  modelRoot.updateMatrixWorld(true);
  stageGroups.forEach((stage) => { stage.group.visible = false; });

  const grid = new THREE.GridHelper(radius * 3, 24, 0x90a7a3, 0xb9c9c5);
  grid.rotation.x = Math.PI / 2;
  grid.position.z = -size.z / 2 - radius * 0.025;
  scene.add(grid);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const viewer = {
    THREE,
    canvas,
    scene,
    camera,
    renderer,
    modelRoot,
    stageGroups: populatedStages,
    radius,
    theta: -0.75,
    phi: 1.12,
    dragging: false,
    playback: null,
    renderFrame: 0,
    resizeObserver: null,
    resizeHandler: null,
    pointerDown: null,
    pointerMove: null,
    pointerUp: null,
    wheel: null
  };

  function updateCamera() {
    const distance = viewer.radius * 2.8;
    viewer.camera.position.set(
      distance * Math.sin(viewer.phi) * Math.cos(viewer.theta),
      distance * Math.sin(viewer.phi) * Math.sin(viewer.theta),
      distance * Math.cos(viewer.phi)
    );
    viewer.camera.near = Math.max(viewer.radius / 1000, 0.01);
    viewer.camera.far = viewer.radius * 20;
    viewer.camera.lookAt(0, 0, 0);
    viewer.camera.updateProjectionMatrix();
  }

  function resize() {
    const width = Math.max(canvas.clientWidth, 1);
    const height = Math.max(canvas.clientHeight, 1);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  viewer.pointerDown = (event) => {
    viewer.dragging = true;
    viewer.pointerX = event.clientX;
    viewer.pointerY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  };
  viewer.pointerMove = (event) => {
    if (!viewer.dragging) return;
    viewer.theta -= (event.clientX - viewer.pointerX) * 0.008;
    viewer.phi = Math.max(0.12, Math.min(Math.PI - 0.12, viewer.phi + (event.clientY - viewer.pointerY) * 0.008));
    viewer.pointerX = event.clientX;
    viewer.pointerY = event.clientY;
    updateCamera();
  };
  viewer.pointerUp = () => { viewer.dragging = false; };
  viewer.wheel = (event) => {
    event.preventDefault();
    viewer.radius = Math.max(0.5, Math.min(100000, viewer.radius * (1 + Math.sign(event.deltaY) * 0.12)));
    updateCamera();
  };
  canvas.addEventListener("pointerdown", viewer.pointerDown);
  canvas.addEventListener("pointermove", viewer.pointerMove);
  canvas.addEventListener("pointerup", viewer.pointerUp);
  canvas.addEventListener("pointercancel", viewer.pointerUp);
  canvas.addEventListener("wheel", viewer.wheel, { passive: false });

  updateCamera();
  resize();
  if (typeof ResizeObserver === "function") {
    viewer.resizeObserver = new ResizeObserver(resize);
    viewer.resizeObserver.observe(canvas);
  } else {
    viewer.resizeHandler = resize;
    window.addEventListener("resize", viewer.resizeHandler);
  }

  function render(now) {
    const playback = viewer.playback;
    if (playback && !playback.finished && playback.pausedAt === null) {
      const elapsed = now - playback.startedAt - playback.pausedDuration;
      const stageDuration = 2600;
      const currentStage = Math.min(viewer.stageGroups.length - 1, Math.floor(elapsed / stageDuration));
      viewer.stageGroups.forEach((stage, index) => {
        stage.group.visible = index <= currentStage;
      });
      if (currentStage >= 0) {
        const progress = Math.min(100, (elapsed / (stageDuration * viewer.stageGroups.length)) * 100);
        setIfcBuildProgress(progress, viewer.stageGroups[currentStage].label);
      }
      if (elapsed >= stageDuration * viewer.stageGroups.length) {
        playback.finished = true;
        viewer.stageGroups.forEach((stage) => { stage.group.visible = true; });
        setIfcBuildProgress(100, "Modellen er ferdig");
        document.querySelector("#ifcBuildPause").disabled = true;
        document.querySelector("#ifcBuildReplay").disabled = false;
        document.querySelector("#ifcBuildStart").textContent = "Spill av igjen";
        setIfcBuildStatus(`Modellen er ferdig bygget. Dra i modellen for å rotere visningen.${viewer.warningText || ""}`);
      }
    }
    if (!viewer.dragging && (!playback || playback.finished || playback.pausedAt !== null)) {
      viewer.theta += 0.00035;
      updateCamera();
    }
    renderer.render(scene, camera);
    viewer.renderFrame = requestAnimationFrame(render);
  }

  viewer.renderFrame = requestAnimationFrame(render);
  return viewer;
}

function playIfcBuildAnimation() {
  if (!ifcBuildViewer) return;
  ifcBuildViewer.stageGroups.forEach((stage) => { stage.group.visible = false; });
  ifcBuildViewer.playback = {
    startedAt: performance.now(),
    pausedAt: null,
    pausedDuration: 0,
    finished: false
  };
  document.querySelector("#ifcBuildPause").disabled = false;
  document.querySelector("#ifcBuildPause").textContent = "Pause";
  document.querySelector("#ifcBuildReplay").disabled = false;
  document.querySelector("#ifcBuildStart").textContent = "Spill av igjen";
  setIfcBuildProgress(0, "Starter byggeanimasjonen");
  setIfcBuildStatus(`Byggeanimasjonen spiller av. Dra i modellen for å rotere visningen.${ifcBuildViewer.warningText || ""}`);
}

async function startIfcBuildAnimation(file) {
  if (ifcBuildViewer) {
    playIfcBuildAnimation();
    return;
  }

  const generation = ++ifcBuildGeneration;
  clearIfcBuildViewer();
  const startButton = document.querySelector("#ifcBuildStart");
  const pauseButton = document.querySelector("#ifcBuildPause");
  const replayButton = document.querySelector("#ifcBuildReplay");
  startButton.disabled = true;
  pauseButton.disabled = true;
  replayButton.disabled = true;
  startButton.textContent = "Laster modell …";
  setIfcBuildProgress(0, "Klargjør IFC-leser");
  setIfcBuildStatus("Laster 3D-leseren og forbereder IFC-filen. Filen forlater ikke nettleseren.");

  let api = null;
  let modelID = null;
  try {
    const [THREE, WebIFC] = await loadIfcBuildModules();
    if (generation !== ifcBuildGeneration) return;
    api = new WebIFC.IfcAPI();
    api.SetWasmPath(`https://cdn.jsdelivr.net/npm/web-ifc@${IFC_ENGINE_VERSION}/`, true);
    await api.Init(undefined, true);
    if (generation !== ifcBuildGeneration) return;

    setIfcBuildProgress(3, "Leser IFC lokalt");
    const fileData = new Uint8Array(await file.arrayBuffer());
    modelID = api.OpenModel(fileData, {
      COORDINATE_TO_ORIGIN: true,
      CIRCLE_SEGMENTS: 8
    });

    const typeCodes = new Map();
    const seenTypeCodes = new Set();
    Object.entries(WebIFC).forEach(([typeName, typeCode]) => {
      if (!/^IFC[A-Z0-9_]+$/.test(typeName) || !Number.isInteger(typeCode) || seenTypeCodes.has(typeCode)) return;
      seenTypeCodes.add(typeCode);
      if (api.IsIfcElement(typeCode)) typeCodes.set(typeCode, typeName);
    });

    const elements = [];
    const seenElements = new Set();
    typeCodes.forEach((typeName, typeCode) => {
      const ids = api.GetLineIDsWithType(modelID, typeCode);
      for (let index = 0; index < ids.size(); index += 1) {
        const expressID = ids.get(index);
        if (seenElements.has(expressID)) continue;
        seenElements.add(expressID);
        elements.push({ expressID, typeName, stageIndex: getIfcBuildStage(typeName) });
      }
    });
    if (elements.length === 0) throw new Error("IFC-filen inneholder ingen bygningsobjekter med geometri.");

    const geometryCache = new Map();
    const batches = new Map();
    let elementsWithoutGeometry = 0;
    let elementsWithErrors = 0;

    for (let index = 0; index < elements.length; index += 1) {
      if (generation !== ifcBuildGeneration) return;
      const element = elements[index];
      let foundTriangles = false;
      try {
        const flatMesh = api.GetFlatMesh(modelID, element.expressID);
        for (let geometryIndex = 0; geometryIndex < flatMesh.geometries.size(); geometryIndex += 1) {
          const placed = flatMesh.geometries.get(geometryIndex);
          if (placed.geomType !== 0) continue;

          let geometry = geometryCache.get(placed.geometryExpressID);
          if (!geometry) {
            geometry = createIfcBufferGeometry(THREE, api, modelID, placed.geometryExpressID);
            if (!geometry) continue;
            geometryCache.set(placed.geometryExpressID, geometry);
          }

          const batchKey = `${element.stageIndex}:${placed.geometryExpressID}`;
          let batch = batches.get(batchKey);
          if (!batch) {
            batch = {
              geometry,
              stageIndex: element.stageIndex,
              transforms: [],
              colors: []
            };
            batches.set(batchKey, batch);
          }

          batch.transforms.push(new THREE.Matrix4().fromArray(placed.flatTransformation));
          const color = new THREE.Color(IFC_STAGE_COLORS[element.stageIndex]);
          if (placed.hasColor && placed.color) {
            color.setRGB(placed.color.x, placed.color.y, placed.color.z);
          }
          batch.colors.push(color);
          foundTriangles = true;
        }
      } catch {
        elementsWithErrors += 1;
      }
      if (!foundTriangles) elementsWithoutGeometry += 1;

      if ((index + 1) % 80 === 0 || index + 1 === elements.length) {
        const percent = 5 + ((index + 1) / elements.length) * 78;
        setIfcBuildProgress(percent, `Henter geometri · ${countFormatter.format(index + 1)} / ${countFormatter.format(elements.length)} elementer`);
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
    }

    if (generation !== ifcBuildGeneration) return;
    if (batches.size === 0) throw new Error("Fant ingen triangulert IFC-geometri som kan vises.");
    setIfcBuildProgress(88, "Setter sammen 3D-modellen");
    ifcBuildViewer = createIfcBuildViewer(THREE, batches);
    geometryCache.clear();
    document.querySelector("#ifcBuildPlaceholder").hidden = true;
    startButton.disabled = false;
    startButton.textContent = "Spill av byggeanimasjonen";
    pauseButton.disabled = false;
    replayButton.disabled = false;
    const missingDetails = [];
    if (elementsWithoutGeometry > 0) missingDetails.push(`${countFormatter.format(elementsWithoutGeometry)} elementer uten synlig 3D-geometri`);
    if (elementsWithErrors > 0) missingDetails.push(`${countFormatter.format(elementsWithErrors)} elementer kunne ikke leses`);
    const missingMessage = missingDetails.length > 0 ? ` ${missingDetails.join("; ")}.` : "";
    ifcBuildViewer.warningText = missingMessage;
    setIfcBuildStatus(`3D-modellen er satt sammen av IFC-geometrien.${missingMessage}`);
    playIfcBuildAnimation();
  } catch (error) {
    if (generation !== ifcBuildGeneration) return;
    clearIfcBuildViewer();
    startButton.disabled = false;
    startButton.textContent = "Prøv å laste modellen på nytt";
    pauseButton.disabled = true;
    replayButton.disabled = true;
    document.querySelector("#ifcBuildPlaceholder").hidden = false;
    setIfcBuildStatus(error instanceof Error ? `Kunne ikke lage 3D-visningen: ${error.message}` : "Kunne ikke lage 3D-visningen.", "error");
  } finally {
    if (api && modelID !== null) api.CloseModel(modelID);
    if (generation === ifcBuildGeneration && !ifcBuildViewer) {
      startButton.disabled = false;
      if (startButton.textContent === "Laster modell …") startButton.textContent = "Last inn og spill av";
    }
  }
}

document.querySelector("#ifcBuildStart").addEventListener("click", () => {
  if (selectedIfcFile) startIfcBuildAnimation(selectedIfcFile);
});

document.querySelector("#ifcBuildPause").addEventListener("click", () => {
  if (!ifcBuildViewer || !ifcBuildViewer.playback || ifcBuildViewer.playback.finished) return;
  const playback = ifcBuildViewer.playback;
  if (playback.pausedAt === null) {
    playback.pausedAt = performance.now();
    document.querySelector("#ifcBuildPause").textContent = "Fortsett";
    setIfcBuildStatus("Byggeanimasjonen er satt på pause.");
  } else {
    playback.pausedDuration += performance.now() - playback.pausedAt;
    playback.pausedAt = null;
    document.querySelector("#ifcBuildPause").textContent = "Pause";
    setIfcBuildStatus("Byggeanimasjonen spiller av.");
  }
});

document.querySelector("#ifcBuildReplay").addEventListener("click", playIfcBuildAnimation);

document.querySelector("#ifcFile").addEventListener("change", async (event) => {
  const [file] = event.target.files;
  if (!file) return;
  ifcBuildGeneration += 1;
  clearIfcBuildViewer();
  selectedIfcFile = file;
  document.querySelector("#ifcBuildSection").hidden = true;
  document.querySelector("#ifcBuildPlaceholder").hidden = false;
  document.querySelector("#ifcBuildStart").disabled = true;
  document.querySelector("#ifcBuildPause").disabled = true;
  document.querySelector("#ifcBuildReplay").disabled = true;
  document.querySelector("#ifcBuildStart").textContent = "Last inn og spill av";
  setIfcBuildProgress(0, "Klar til å bygge modellen");
  setIfcBuildStatus("IFC-filen er valgt. Geometrien lastes først når du starter animasjonen.");
  ifcInventory = null;
  footingSchedule = [];
  rawReactions = [];
  skippedReactionRows = 0;
  document.querySelector("#ifcSummary").hidden = true;
  document.querySelector("#downloadReactionTemplate").disabled = true;
  document.querySelector("#reactionFile").disabled = true;
  document.querySelector("#downloadFootingSchedule").hidden = true;
  document.querySelector("#reactionSummary").hidden = true;
  document.querySelector("#reactionResults").replaceChildren();
  setImportStatus(`Klargjør ${file.name} (${numberFormatter.format(file.size / 1024 / 1024)} MB) …`);

  try {
    ifcInventory = await scanIfcFile(file);
    displayIfcInventory(ifcInventory);
  } catch (error) {
    setImportStatus(error instanceof Error ? error.message : "Ukjent feil ved lesing av IFC-filen.", "error");
  }
});

function csvEscape(valueToEscape) {
  const text = String(valueToEscape ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

function downloadCsv(filename, rows) {
  const csv = "\ufeff" + rows.map((row) => row.map((cell) => {
    const text = String(cell ?? "");
    const safeText = typeof cell !== "number" && /^[\t\r ]*[=+\-@]/.test(text) ? `'${text}` : text;
    return csvEscape(safeText);
  }).join(";")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

document.querySelector("#downloadReactionTemplate").addEventListener("click", () => {
  if (!ifcInventory) return;
  const rows = [
    ["GlobalId", "SupportType", "Name", "NEd_kN", "MEd_kNm_or_kNm_per_m", "LineLoad_kN_per_m", "WallLength_m"],
    ...ifcInventory.supportElements.map((element) => [
      element.globalId,
      element.type,
      element.name,
      "",
      "",
      "",
      ""
    ])
  ];
  downloadCsv("ifc-reaksjonsmal.csv", rows);
});

function splitCsvLine(line, delimiter) {
  const cells = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"' && line[index + 1] === '"') {
      cell += '"';
      index += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === delimiter && !quoted) {
      cells.push(cell.trim());
      cell = "";
    } else {
      cell += char;
    }
  }
  cells.push(cell.trim());
  return cells;
}

function normalizedHeader(valueToNormalize) {
  return valueToNormalize.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function parseNumber(valueToParse) {
  if (valueToParse === undefined || valueToParse.trim() === "") return null;
  const parsed = Number(valueToParse.trim().replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}

function recommendReactionFooting(support, soilCapacity, thickness) {
  const step = 0.1;
  const minWidth = support.type === "wall" ? 0.3 : 0.5;

  for (let width = minWidth; width <= 10; width += step) {
    let averagePressure;
    let momentPressure;
    let volume;

    if (support.type === "wall") {
      averagePressure = support.lineLoad / width + concreteUnitWeight * thickness;
      momentPressure = 6 * Math.abs(support.moment) / (width * width);
      volume = width * support.length * thickness;
    } else {
      averagePressure = support.verticalLoad / (width * width) + concreteUnitWeight * thickness;
      momentPressure = 6 * Math.abs(support.moment) / (width * width * width);
      volume = width * width * thickness;
    }

    const maxPressure = averagePressure + momentPressure;
    const minPressure = averagePressure - momentPressure;
    if (maxPressure <= soilCapacity && minPressure >= 0) {
      return {
        width: Number(width.toFixed(1)),
        maxPressure,
        minPressure,
        volume,
        status: "Innenfor enkel kontroll"
      };
    }
  }
  return { width: null, maxPressure: null, minPressure: null, volume: null, status: "Ingen løsning ≤ 10 m" };
}

function renderFootingSchedule(schedule, soilCapacity, thickness, skippedRows) {
  const validRows = schedule.filter((row) => row.result.width !== null);
  const totalVolume = validRows.reduce((total, row) => total + row.result.volume, 0);
  const maxWidth = validRows.reduce((maximum, row) => Math.max(maximum, row.result.width), 0);
  const maxPressure = validRows.reduce((maximum, row) => Math.max(maximum, row.result.maxPressure), 0);
  const summary = document.querySelector("#reactionSummary");

  summary.className = `reaction-summary${skippedRows > 0 || validRows.length !== schedule.length ? " warning" : ""}`;
  const maxWidthText = validRows.length > 0 ? `${shortFormatter.format(maxWidth)} m` : "ingen løsning";
  const maxPressureText = validRows.length > 0 ? `${numberFormatter.format(maxPressure)} kPa` : "–";
  summary.textContent = `${validRows.length} av ${schedule.length} reaksjoner fikk et foreløpig breddeforslag. Største foreslåtte bredde: ${maxWidthText}. Grovt betongvolum: ${numberFormatter.format(totalVolume)} m³. Høyeste beregnede grunntrykk: ${maxPressureText} mot oppgitt ${numberFormatter.format(soilCapacity)} kPa. Såletykkelse: ${numberFormatter.format(thickness)} m.`;
  if (skippedRows > 0) summary.textContent += ` ${skippedRows} rader ble hoppet over på grunn av manglende/ugyldige data eller GlobalId som ikke finnes i IFC.`;
  if (schedule.length > 100) summary.textContent += " Tabellen viser de første 100 radene; CSV-oversikten inneholder alle.";
  summary.hidden = false;

  const tableBody = document.querySelector("#reactionResults");
  tableBody.replaceChildren();
  schedule.slice(0, 100).forEach((row) => {
    const tr = document.createElement("tr");
    const cells = [
      row.name ? `${row.name} · ${row.globalId}` : row.globalId,
      row.type === "wall" ? "Stripe / vegg" : "Punkt / søyle",
      row.result.width === null ? row.result.status : `${shortFormatter.format(row.result.width)} m`,
      row.result.maxPressure === null ? "–" : `${numberFormatter.format(row.result.maxPressure)} kPa`,
      row.result.width === null ? "Krever kontroll" : row.result.status
    ];
    cells.forEach((text, index) => {
      const td = document.createElement("td");
      td.textContent = text;
      if (index === 4) td.className = row.result.width === null ? "reaction-status-warning" : "reaction-status-ok";
      tr.appendChild(td);
    });
    tableBody.appendChild(tr);
  });

  document.querySelector("#downloadFootingSchedule").hidden = schedule.length === 0;
  document.querySelector("#downloadFootingSchedule").disabled = schedule.length === 0;
}

document.querySelector("#reactionFile").addEventListener("change", async (event) => {
  const [file] = event.target.files;
  if (!file || !ifcInventory) return;

  try {
    const text = (await file.text()).replace(/^\uFEFF/, "");
    const lines = text.split(/\r?\n/).filter((line) => line.trim() !== "");
    if (lines.length < 2) throw new Error("CSV-filen må ha en overskriftsrad og minst én reaksjonsrad.");

    const delimiter = (lines[0].match(/;/g) || []).length >= (lines[0].match(/,/g) || []).length ? ";" : ",";
    const headers = splitCsvLine(lines[0], delimiter).map(normalizedHeader);
    const indexOf = (...names) => headers.findIndex((header) => names.includes(header));
    const idIndex = indexOf("globalid", "ifcglobalid");
    const typeIndex = indexOf("supporttype", "type");
    const verticalIndex = indexOf("nedkn", "verticalloadkn");
    const momentIndex = indexOf("medkn", "medknm", "medknmorknmperm", "momentknm");
    const lineLoadIndex = indexOf("lineloadknperm", "nedknperm", "wallloadknperm");
    const lengthIndex = indexOf("walllengthm", "lengthm", "supportlengthm");

    if (idIndex < 0 || typeIndex < 0) {
      throw new Error("CSV-en må inneholde kolonnene GlobalId og SupportType.");
    }

    const ifcElements = new Map(ifcInventory.supportElements.map((element) => [element.globalId, element]));
    const seen = new Set();
    const schedule = [];
    let skippedRows = 0;

    for (const line of lines.slice(1)) {
      const values = splitCsvLine(line, delimiter);
      const globalId = values[idIndex]?.trim();
      if (!globalId) continue;
      if (seen.has(globalId) || !ifcElements.has(globalId)) {
        skippedRows += 1;
        continue;
      }
      seen.add(globalId);

      const typeValue = (values[typeIndex] || "").trim().toLowerCase();
      const type = /wall|vegg|strip|stripe/.test(typeValue) ? "wall" : /column|soyle|søyle|point|punkt/.test(typeValue) ? "column" : null;
      if (!type) {
        skippedRows += 1;
        continue;
      }

      const moment = momentIndex >= 0 ? (parseNumber(values[momentIndex]) ?? 0) : 0;
      const support = {
        ...ifcElements.get(globalId),
        type,
        moment
      };
      if (type === "wall") {
        support.lineLoad = lineLoadIndex >= 0 ? parseNumber(values[lineLoadIndex]) : null;
        support.length = lengthIndex >= 0 ? parseNumber(values[lengthIndex]) : null;
        if (!(support.lineLoad > 0) || !(support.length > 0)) {
          skippedRows += 1;
          continue;
        }
      } else {
        support.verticalLoad = verticalIndex >= 0 ? parseNumber(values[verticalIndex]) : null;
        if (!(support.verticalLoad > 0)) {
          skippedRows += 1;
          continue;
        }
      }
      schedule.push({ ...support, result: null });
    }

    const soilCapacity = value("soilCapacity");
    const thickness = value("footingDepth");
    if (!(soilCapacity > 0) || !(thickness > 0)) {
      throw new Error("Oppgi gyldig grunntrykk og fundamenttykkelse i inndatafeltene før reaksjoner beregnes.");
    }

    rawReactions = schedule;
    skippedReactionRows = skippedRows;
    footingSchedule = rawReactions.map((support) => ({
      ...support,
      result: recommendReactionFooting(support, soilCapacity, thickness)
    }));

    if (footingSchedule.length === 0) {
      throw new Error("Ingen gyldige reaksjoner ble funnet. Fyll inn GlobalId, type og lastverdier i CSV-malen.");
    }

    renderFootingSchedule(footingSchedule, soilCapacity, thickness, skippedRows);
    setReactionStatus(`Reaksjonsfil lest lokalt: ${footingSchedule.length} gyldige støtterader.`, "success");
  } catch (error) {
    footingSchedule = [];
    rawReactions = [];
    skippedReactionRows = 0;
    document.querySelector("#reactionSummary").hidden = true;
    document.querySelector("#reactionResults").replaceChildren();
    document.querySelector("#downloadFootingSchedule").hidden = true;
    setReactionStatus(error instanceof Error ? error.message : "Ukjent feil ved lesing av reaksjonsfil.", "error");
  }
});

document.querySelector("#downloadFootingSchedule").addEventListener("click", () => {
  const rows = [
    ["GlobalId", "SupportType", "Name", "ProposedWidth_m", "qMax_kPa", "qMin_kPa", "ConcreteVolume_m3", "Status"],
    ...footingSchedule.map((row) => [
      row.globalId,
      row.type,
      row.name,
      row.result.width ?? "",
      row.result.maxPressure ?? "",
      row.result.minPressure ?? "",
      row.result.volume ?? "",
      row.result.status
    ])
  ];
  downloadCsv("forelopig-fundamentoversikt.csv", rows);
});

function recalculateImportedSchedule() {
  if (rawReactions.length === 0) return;
  const soilCapacity = value("soilCapacity");
  const thickness = value("footingDepth");
  if (!(soilCapacity > 0) || !(thickness > 0)) {
    footingSchedule = [];
    document.querySelector("#reactionSummary").hidden = true;
    document.querySelector("#reactionResults").replaceChildren();
    document.querySelector("#downloadFootingSchedule").hidden = true;
    setReactionStatus("Reaksjonsresultatet er fjernet. Oppgi gyldig grunntrykk og såletykkelse før ny import.", "error");
    return;
  }
  footingSchedule = rawReactions.map((support) => ({
    ...support,
    result: recommendReactionFooting(support, soilCapacity, thickness)
  }));
  renderFootingSchedule(footingSchedule, soilCapacity, thickness, skippedReactionRows);
}

document.querySelector("#soilCapacity").addEventListener("input", recalculateImportedSchedule);
document.querySelector("#footingDepth").addEventListener("input", recalculateImportedSchedule);
