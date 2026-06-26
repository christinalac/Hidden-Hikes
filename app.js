const loadingEl = document.getElementById("loading");
const errorEl   = document.getElementById("error");
const trailList = document.getElementById("trail-list");

const npsApiKey = "9Oqy166qgpzXLUB8y0Vu3fErIJ4eGtPaEb7F6g1p";
const geoApiKey = "84ce56cb84c3435ba363c804514409ab";

/*State*/
let allTrails = [];
let filtered  = [];

/*filters key terms as the difficulty levels*/
function guessDifficulty(text) {
    const t = (text || "").toLowerCase();
    if (t.includes("wilderness") || t.includes("backcountry") || t.includes("mountain")) return "Hard";
    if (t.includes("trail") || t.includes("hike") || t.includes("hiking") || t.includes("forest")) return "Moderate";
    return "Easy";
}

/*Load NPS parks*/
async function loadParks() {
    const url = `https://developer.nps.gov/api/v1/parks?limit=50&api_key=${npsApiKey}`;
    const res  = await fetch(url);
    if (!res.ok) throw new Error("Unable to load NPS parks.");
    const data = await res.json();
    return data.data.map(park => {
        const addr = park.addresses?.find(a => a.type === "Physical") || park.addresses?.[0] || {};
        return {
            id:         "nps-" + park.parkCode,
            name:       park.fullName,
            difficulty: guessDifficulty(park.designation + " " + park.description),
            city:       addr.city      || "Unknown",
            state:      addr.stateCode || (park.states?.split(",")[0]) || "Unknown",
            source:     "NPS",
            url:        park.url || "#",
        };
    });
}

/*Load Geoapify hiking/nature spots*/
// Geoapify requires a spatial filter
// Categories chosen for hiking relevance.
async function loadGeoTrails() {
    const usBbox = "filter=rect:-124.848974,24.396308,-66.885444,49.384358";
    const cats   = "categories=leisure.park.nature_reserve,natural.mountain,natural.forest,camping.camp_site";
    const url    = `https://api.geoapify.com/v2/places?${cats}&${usBbox}&limit=50&lang=en&apiKey=${geoApiKey}`;

    const res = await fetch(url);
    if (!res.ok) throw new Error("Unable to load Geoapify trails.");
    const data = await res.json();

    return (data.features || [])
        .filter(f => f.properties?.name)   // skip unnamed spots
        .map(f => {
            const p = f.properties;
            const catStr = (p.categories || []).join(" ");
            return {
                id:         "geo-" + p.place_id,
                name:       p.name,
                difficulty: guessDifficulty(catStr + " " + p.name),
                city:       p.city    || p.county || "Unknown",
                state:      p.state_code || p.state || "Unknown",
                source:     "OpenStreetMap",
                url:        `https://www.openstreetmap.org/?mlat=${f.geometry?.coordinates[1]}&mlon=${f.geometry?.coordinates[0]}#map=14`,
            };
        });
}

/*Bootstrap*/
async function loadEverything() {
    showLoading(true);
    errorEl.textContent = "";
    try {
        // Run both fetches at the same time
        const [npsTrails, geoTrails] = await Promise.all([
            loadParks(),
            loadGeoTrails()
        ]);

        // Merge and de-dupe by name (case-insensitive)
        const seen = new Set();
        allTrails = [...npsTrails, ...geoTrails].filter(t => {
            const key = t.name.toLowerCase();
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });

        populateStateFilter(allTrails);

        filtered = [...allTrails];
        renderCards(filtered);
    } catch (err) {
        errorEl.textContent = err.message;
    } finally {
        showLoading(false);
    }
}

/*Populate state dropdown*/
function populateStateFilter(trails) {
    const select = document.getElementById("filter-state");
    const states = [...new Set(trails.map(t => t.state).filter(s => s && s !== "Unknown"))].sort();
    states.forEach(s => {
        const opt = document.createElement("option");
        opt.value = s;
        opt.textContent = s;
        select.appendChild(opt);
    });
}


/*get cards*/
function renderCards(trails) {
    trailList.innerHTML = "";

    trails.forEach(trail => {
        const card = document.createElement("div");
        card.className = "card";
        card.innerHTML = `
            <div class="card-source">${trail.source}</div>
            <h2 class="card-title">${trail.name}</h2>
            <div class="card-meta">
                <span class="badge badge--${trail.difficulty.toLowerCase()}">${trail.difficulty}</span>
            </div>
            <p class="card-location">${trail.city}, ${trail.state}</p>
            <a class="card-link" href="${trail.url}" target="_blank" rel="noopener">View details ↗</a>
        `;
        trailList.appendChild(card);
    });
}

/*Apply all active filters/sort*/
function applyFilters() {
    const query      = document.getElementById("search-input").value.trim().toLowerCase();
    const difficulty = document.getElementById("filter-difficulty").value;
    const state      = document.getElementById("filter-state").value;
    const sort       = document.getElementById("sort-select").value;

    filtered = allTrails.filter(t => {
        const matchName  = !query      || t.name.toLowerCase().includes(query);
        const matchDiff  = !difficulty || t.difficulty === difficulty;
        const matchState = !state      || t.state === state;
        return matchName && matchDiff && matchState;
    });

    if (sort === "az") {
        filtered.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sort === "za") {
        filtered.sort((a, b) => b.name.localeCompare(a.name));
    }

    renderCards(filtered);
}


function showLoading(show) {
    loadingEl.textContent = show ? "Loading trails…" : "";
}

/*Wire up controls*/
document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("search-input")      .addEventListener("input",  applyFilters);
    document.getElementById("filter-difficulty") .addEventListener("change", applyFilters);
    document.getElementById("filter-state")      .addEventListener("change", applyFilters);
    document.getElementById("sort-select")       .addEventListener("change", applyFilters);

    loadEverything();
});
