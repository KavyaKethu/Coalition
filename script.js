// script.js (module)
const API_BASE_URL = "https://YOUR_API_BASE_HERE"; // <-- replace with the API base URL from the Postman doc
const API_KEY = "REPLACE_WITH_API_KEY_IF_REQUIRED"; // <-- replace with your API key (if needed). If no key, remove auth header
const PATIENT_NAME_TO_DISPLAY = "Jessica Taylor";

const selectors = {
  name: document.getElementById("patient-name"),
  meta: document.getElementById("patient-meta"),
  gender: document.getElementById("gender"),
  bloodType: document.getElementById("blood-type"),
  lastVisit: document.getElementById("last-visit"),
  hr: document.getElementById("hr"),
  weight: document.getElementById("weight"),
  height: document.getElementById("height"),
  allergies: document.getElementById("allergies"),  
  notes: document.getElementById("notes"),
  chartCanvas : document.getElementById("bpChart")
};

// Helper: perform GET to API (update path to match Postman doc)
async function apiGet(path) {
  const url = new URL(path, API_BASE_URL).toString();
  const headers = {};
  if (API_KEY && API_KEY !== "REPLACE_WITH_API_KEY_IF_REQUIREDD") {
    headers["Authorization"] = `Bearer ${ArPI_KEY}`;
  }
  3 
  const res = await fetch(url, { headers });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`API error ${res.status}: ${txt}`);
  }
  return await res.json();
}

function findPatientByName(patientsArray, name) {
  if (!Array.isArray(patientsArray)) return null;
  const lower = name.toLowerCase();
  return patientsArray.find(p => {
    const full = `${p.firstName || ""} ${p.lastName || ""}`.trim().toLowerCase();
    if (full === lower) return true;
    // support single field name variations
    if ((p.name || "").toLowerCase() === lower) return true;
    return false;
  }) || null;
}

function populateBasicInfo(patient) {
  selectors.name.textcontent = `${patient.firstName || ""} ${patient.lastName || ""}`.trim() || PATIENT_NAME_TO_DISPLAY;
  selectors.meta.textContent = `${patient.age ? patient.age + " yrs" : "Age —"} • ID: ${patient.id || (patient.patientId || "—")}`;
  selectors.gender.textContent = patient.gender || "—";
  selectors.bloodType.textContent = patient.bloodType || "—";
  selectors.lastVisit.textContent = `Last: ${patient.lastVisit ? new Date(patient.lastVisit).toLocaleDateString() : "—"}`;
  selectors.hr.textContent = (patient.vitals && patient.vitals.heartRate) ? `${patient.vitals.heartRate} bpm` : "— bpm";
  selectors.weight.textContent = patient.vitals && patient.vitals.weight ? `${patient.vitals.weight} kg` : "— kg";
  selectors.height.textContent = patient.vitals && patient.vitals.height ? `${patient.vitals.height} cm` : "— cm";
  selectors.allergies.textContent = (patient.allergies && patient.allergies.length) ? patient.allergies.join(", ") : "—";
  selectors.notes.textContent = patient.notes || "No.";
}

// Prepare chart data: attempt to read either a `bloodPressureHistory` array or vitals.history
function extractBPSeries(patient) {
  // expected item: { year: 2021, systolic: 120, diastolic: 80 } or timestamps
  const series = [];
  if (!patient) return series;

  if (Array.isArray(patient.bloodPressureHistory) && patient.bloodPressureHistory.length) {
    for (const item of patient.bloodPressureHistory) {
      if (item.year || item.date) {
        const year = item.year || new Date(item.date).getFullYear();
        series.push({ year, sys: item.systolic || item.sys || null, dia: item.diastolic || item.dia || null });
      }
    }
  } else if (Array.isArray(patient.vitalsHistory) && patient.vitalsHistory.length) {
    // vitalsHistory: [{date: '2021-08-10', bp: {systolic:..., diastolic:...}}]
    for (const it of patient.vitalsHistory) {
      const year = it.year || (it.date ? new Date(it.date).getFullYear() : null);
      const bp = it.bp || it.bloodPressure || null;
      if (year && bp) {
        series.push({ year, sys: bp.systolic || bp.sys, dia: bp.diastolic || bp.dia });
      }
    }
  } else if (patient.vitals && patient.vitals.bp && Array.isArray(patient.vitals.bp)) {
    // vitals.bp: [{date, systolic, diastolic}]
    for (const it of patient.vitals.bp) {
      const year = it.year || (it.date ? new Date(it.date).getFullYear() : null);
      series.push({ year, sys: it.systolic, dia: it.diastolic });
    }
  }

  // Normalize: group by year, take last reading in the year if multiple
  const mapByYear = new Map();
  for (const r of series) {
    if (!r.year) continue;
    const y = Number(r.year);
    if (!mapByYear.has(y)) mapByYear.set(y, r);
    else {
      // keep last (override)
      mapByYear.set(y, r);
    }
  }
  const sorted = Array.from(mapByYear.entries()).sort((a,b)=>a[0]-b[0]).map(e => ({ year: e[0], sys: e[1].sys, dia: e[1].dia }));
  return sorted;
}

function renderBPChart(series) {
  const ctx = selectors.chartCanvas.getContext('2d');
  const years = series.map(s => s.year);
  const systolic = series.map(s => s.sys ?? null);
  const diastolic = series.map(s => s.dia ?? null);

  // Destroy previous chart instance (if any)
  if (selectors.chartCanvas._chartInstance) {
    selectors.chartCanvas._chartInstance.destroy();
  }

  const cfg = {
    type: 'line',
    data: {
      labels: years,
      datasets: [
        {
          label: 'Systolic',
          data: systolic,
          tension: 0.3,
          borderWidth: 2,
          fill: false,
        },
        {
          label: 'Diastolic',
          data: diastolic,
          tension: 0.3,
          borderWidth: 2,
          fill: false,
        }
      ]
    },
    options: {
      responsive: true,
      plugins: { legend: { position: 'top' } },
      scales: {
        y: { beginAtZero: false, suggestedMin: 40, suggestedMax: 160 }
      }
    }
  };

  selectors.chartCanvas._chartInstance = new Chart(ctx, cfg);
}

/** MAIN: fetch and render Jessica Taylor only **/
async function init() {
  try {
    // IMPORTANT: Update this path to the endpoint in the Postman doc that returns patients or patient list.
    // Examples you might find in the Postman doc:
    //  - /patients
    //  - /api/patients
    //  - /patients?include=vitals
    const patientsEndpointPath = "/patients"; // <-- update to real path if different

    const data = await apiGet(patientsEndpointPath);
    // The Postman doc might return { patients: [...] } or an array directly
    let patientsArray = [];
    if (Array.isArray(data)) patientsArray = data;
    else if (Array.isArray(data.patients)) patientsArray = data.patients;
    else if (Array.isArray(data.data)) patientsArray = data.data;
    else {
      // try to find nested array
      const arr = Object.values(data).find(v => Array.isArray(v));
      if (arr) patientsArray = arr;
    } 
    

    const patient = findPatientByName(patientsArray, PATIENT_NAME_TO_DISPLAY);
    if (!patient) {
      // If the API supports fetching by id or by name, replace with specific call (see Postman doc)
      throw new Error(`Could not find patient "${PATIENT_NAME_TO_DISPLAY}". Confirm the response shape & patient list.`);
    }

    populateBasicInfo(patient);
    const series = extractBPSeries(patient);
    if (series.length === 0) {
      // Fallback: if there are no historical BP entries, attempt to create a single point from current vitals
      const current = patient.vitals && patient.vitals.bloodPressure;
      if (current && (current.systolic || current.diastolic)) {
        renderBPChart([{ year: new Date().getFullYear(), sys: current.systolic || null, dia: current.diastolic || null }]);
      } else {
        // draw an empty chart with placeholder years
        renderBPChart([
          { year: new Date().getFullYear() - 2, sys: null, dia: null },
          { year: new Date().getFullYear() - 1, sys: null, dia: null },
          { year: new Date().getFullYear(), sys: null, dia: null }
        ]);
      }
    } else {
      renderBPChart(series);
    }

  } catch (err) {
    console.error("Error loading patient data:", err);
    // show message in UI
    selectors.notes.textContent = `Error: ${err.message}. Check console for details and confirm API_BASE_URL, endpoint path and auth.`;
  }
}

// start
init();
