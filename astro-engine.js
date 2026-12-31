
/* Sri Telugu Panchangam – Royal Edition V9
   Vedic astrology engine
   Astronomy: open-ephemeris
   Time zone lookup: tz-lookup
*/

let eph = null;
let tzLookup = null;
let selectedBirthPlace = null;
let lastGeoRequest = 0;

const zodiac = [
  "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
  "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"
];

const nakshatras = [
  "Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira",
  "Ardra", "Punarvasu", "Pushya", "Ashlesha", "Magha",
  "Purva Phalguni", "Uttara Phalguni", "Hasta", "Chitra",
  "Swati", "Vishakha", "Anuradha", "Jyeshtha", "Mula",
  "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta",
  "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati"
];

const nakLords = [
  "Ketu", "Venus", "Sun", "Moon", "Mars",
  "Rahu", "Jupiter", "Saturn", "Mercury"
];

const dashaYears = {
  Ketu: 7,
  Venus: 20,
  Sun: 6,
  Moon: 10,
  Mars: 7,
  Rahu: 18,
  Jupiter: 16,
  Saturn: 19,
  Mercury: 17
};

const planets = [
  ["Sun", "SE_SUN"],
  ["Moon", "SE_MOON"],
  ["Mars", "SE_MARS"],
  ["Mercury", "SE_MERCURY"],
  ["Jupiter", "SE_JUPITER"],
  ["Venus", "SE_VENUS"],
  ["Saturn", "SE_SATURN"],
  ["Rahu", "SE_TRUE_NODE"]
];

const byId = id => document.getElementById(id);

function escV(v) {
  return String(v ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

/* FIX: Load timezone lookup independently before birthplace selection */
async function loadTimeZoneLookup() {
  if (typeof tzLookup === "function") return;

  const t = await import(
    "https://esm.sh/@photostructure/tz-lookup@11.8.0?bundle"
  );

  tzLookup = t.default || t.tzLookup || t;

  if (typeof tzLookup !== "function") {
    tzLookup = null;
    throw new Error("The time-zone lookup library did not load correctly.");
  }
}

/* Load astronomy library only when chart calculation is requested */
async function loadAstroEngine() {
  if (eph) return;

  await loadTimeZoneLookup();

  const e = await import(
    "https://esm.sh/open-ephemeris@0.1.0?bundle"
  );

  eph = e.default || e;

  if (
    typeof eph.calc_ut !== "function" ||
    typeof eph.houses_ex2 !== "function"
  ) {
    eph = null;
    throw new Error("The astronomy engine did not load correctly.");
  }
}

/* Worldwide birthplace search */
window.searchBirthPlace = async function () {
  const q = byId("astroBirthPlaceQuery").value.trim();
  const status = byId("birthPlaceStatus");
  const results = byId("birthPlaceResults");

  if (q.length < 2) {
    status.textContent = "Enter at least two characters for the birthplace.";
    return;
  }

  status.textContent = "Searching worldwide locations…";
  results.innerHTML = "";
  selectedBirthPlace = null;
  byId("selectedBirthPlace").hidden = true;
  byId("birthTimeZoneWrap").hidden = true;

  try {
    const cacheKey = "birthplace-v9:" + q.toLowerCase();
    let found = null;

    try {
      found = JSON.parse(localStorage.getItem(cacheKey) || "null");
    } catch {}

    if (!found || !Array.isArray(found) || !found.length) {
      const wait = Math.max(0, 1100 - (Date.now() - lastGeoRequest));

      if (wait) {
        await new Promise(r => setTimeout(r, wait));
      }

      lastGeoRequest = Date.now();

      const url =
        "https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=6&q=" +
        encodeURIComponent(q);

      const response = await fetch(url, {
        headers: { Accept: "application/json" }
      });

      if (!response.ok) {
        throw new Error(
          "Location search is temporarily unavailable (" +
          response.status + ")."
        );
      }

      found = await response.json();

      try {
        localStorage.setItem(cacheKey, JSON.stringify(found));
      } catch {}
    }

    if (!found.length) {
      status.textContent =
        "No matching places found. Try adding the country name.";
      return;
    }

    status.textContent = "Choose the exact birthplace from the results:";

    results.innerHTML = found.map((p, i) => `
      <button
        type="button"
        class="v9-place-option"
        data-place-index="${i}"
      >
        ${escV([
          p.name,
          p.address?.state,
          p.address?.country
        ].filter(Boolean).join(", "))}
        <br>
        <small>
          ${Number(p.lat).toFixed(4)},
          ${Number(p.lon).toFixed(4)}
        </small>
      </button>
    `).join("");

    [...results.querySelectorAll("button")].forEach((b, i) => {
      b.addEventListener("click", () => selectBirthPlace(found[i]));
    });

  } catch (err) {
    status.textContent =
      err.message || "Could not search for that place. Please try again.";
  }
};

/* FIXED: Wait for timezone lookup before using it */
async function selectBirthPlace(p) {
  const status = byId("birthPlaceStatus");

  try {
    status.textContent = "Checking the birthplace time zone…";

    await loadTimeZoneLookup();

    const lat = Number(p.lat);
    const lon = Number(p.lon);

    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      throw new Error("Invalid birthplace coordinates.");
    }

    const timezone = tzLookup(lat, lon);

    if (typeof timezone !== "string" || !timezone) {
      throw new Error("No time zone was returned for this location.");
    }

    selectedBirthPlace = {
      name: [
        p.name,
        p.address?.state,
        p.address?.country
      ].filter(Boolean).join(", "),
      lat,
      lon,
      timezone
    };

    const zoneSelect = byId("astroTimeZone");

    const zones =
      typeof Intl.supportedValuesOf === "function"
        ? Intl.supportedValuesOf("timeZone")
        : [];

    zoneSelect.innerHTML = "";

    if (!zones.includes(timezone)) {
      zones.unshift(timezone);
    }

    if (!zones.includes("UTC")) {
      zones.unshift("UTC");
    }

    zoneSelect.innerHTML = zones.map(z => `
      <option value="${escV(z)}">${escV(z)}</option>
    `).join("");

    zoneSelect.value = timezone;

    zoneSelect.onchange = () => {
      selectedBirthPlace.timezone = zoneSelect.value;

      byId("selectedBirthPlace").textContent =
        "Selected: " + selectedBirthPlace.name +
        " · Time zone: " + selectedBirthPlace.timezone;
    };

    byId("birthTimeZoneWrap").hidden = false;
    byId("selectedBirthPlace").hidden = false;

    byId("selectedBirthPlace").textContent =
      "Selected: " + selectedBirthPlace.name +
      " · Suggested time zone: " + timezone;

    status.textContent =
      "Birthplace selected. Please verify the suggested time zone, " +
      "especially for older birth dates or locations near a time-zone border.";

  } catch (err) {
    console.error("Birthplace selection error:", err);

    selectedBirthPlace = null;

    byId("birthTimeZoneWrap").hidden = true;
    byId("selectedBirthPlace").hidden = true;

    status.textContent =
      err.message ||
      "Could not determine the time zone for this location. Please try again.";
  }
}

/* Convert local birth date/time into UTC using the selected IANA zone */
function localBirthToUtc(date, time, zone) {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);

  const target = Date.UTC(y, m - 1, d, hh, mm);
  let guess = target;

  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  });

  for (let i = 0; i < 5; i++) {
    const parts = Object.fromEntries(
      fmt.formatToParts(new Date(guess))
        .filter(x => x.type !== "literal")
        .map(x => [x.type, Number(x.value)])
    );

    const represented = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute
    );

    const delta = target - represented;

    if (delta === 0) break;

    guess += delta;
  }

  const matches = [];

  for (let delta = -3 * 60; delta <= 3 * 60; delta += 15) {
    const candidate = guess + delta * 60000;

    const parts = Object.fromEntries(
      fmt.formatToParts(new Date(candidate))
        .filter(x => x.type !== "literal")
        .map(x => [x.type, Number(x.value)])
    );

    if (
      parts.year === y &&
      parts.month === m &&
      parts.day === d &&
      parts.hour === hh &&
      parts.minute === mm
    ) {
      matches.push(candidate);
    }
  }

  if (matches.length === 0) {
    throw new Error(
      "This local birth time does not exist in the selected time zone " +
      "because of a daylight-saving clock change. Please verify the " +
      "time zone and recorded time."
    );
  }

  if (matches.length > 1) {
    throw new Error(
      "This local birth time occurred twice because clocks changed. " +
      "Please verify the recorded time and select the correct time zone."
    );
  }

  return new Date(matches[0]);
}

function signOf(lon) {
  return zodiac[Math.floor(((lon % 360) + 360) % 360 / 30)];
}

function fmtDeg(lon) {
  let v = ((lon % 360) + 360) % 360;
  const deg = Math.floor(v % 30);
  const min = Math.floor((v % 1) * 60);

  return `${deg}° ${String(min).padStart(2, "0")}′ ${signOf(v)}`;
}

function addYears(date, years) {
  return new Date(date.getTime() + years * 365.2425 * 86400000);
}

/* Vimshottari Dasha calculation */
function buildDasha(moonLon, birthDate) {
  const width = 360 / 27;
  const idx = Math.floor(moonLon / width);
  const fraction = (moonLon - idx * width) / width;
  const lord = nakLords[idx % 9];

  const elapsed = (1 - fraction) * dashaYears[lord];
  const remaining = fraction * dashaYears[lord];

  let start = addYears(birthDate, -elapsed);
  let currentStart = start;

  const sequence = [];
  let cursor = 0;

  while (cursor < 12) {
    const mdLord = nakLords[(idx + cursor) % 9];
    const mdYears = dashaYears[mdLord];
    const mdEnd = addYears(currentStart, mdYears);

    let adStart = currentStart;

    for (let j = 0; j < 9; j++) {
      const adLord = nakLords[(idx + cursor + j) % 9];
      const adYears = mdYears * dashaYears[adLord] / 120;
      const adEnd = addYears(adStart, adYears);

      sequence.push({
        md: mdLord,
        ad: adLord,
        start: adStart,
        end: adEnd
      });

      adStart = adEnd;
    }

    currentStart = mdEnd;
    cursor++;
  }

  const now = new Date();
  const active = sequence.find(x => now >= x.start && now < x.end);

  return {
    nakshatra: nakshatras[idx],
    lord,
    remaining,
    active,
    sequence
  };
}

/* Main Vedic astrology calculation */
window.calculateVedicAstrology = async function () {
  const date = byId("astroBirthDate").value;
  const time = byId("astroBirthTime").value;
  const box = byId("astrologyResult");

  if (!date || !time) {
    alert("Please enter both birth date and local birth time.");
    return;
  }

  if (!selectedBirthPlace) {
    alert("Please search for and select your exact birthplace first.");
    return;
  }

  const [yy, mm, dd] = date.split("-").map(Number);
  const birthCheck = new Date(yy, mm - 1, dd);

  if (
    yy < 1800 ||
    birthCheck.getFullYear() !== yy ||
    birthCheck.getMonth() !== mm - 1 ||
    birthCheck.getDate() !== dd ||
    birthCheck > new Date()
  ) {
    alert("Please enter a valid birth date.");
    return;
  }

  box.hidden = false;
  box.innerHTML =
    "<p>Preparing the astronomy engine and calculating your chart…</p>";

  try {
    await loadAstroEngine();

    const utc = localBirthToUtc(
      date,
      time,
      selectedBirthPlace.timezone
    );

    const C = eph.constants;

    const jdResult = eph.utc_to_jd(
      utc.getUTCFullYear(),
      utc.getUTCMonth() + 1,
      utc.getUTCDate(),
      utc.getUTCHours(),
      utc.getUTCMinutes(),
      utc.getUTCSeconds(),
      C.SE_GREG_CAL
    );

    const jd = jdResult.data[1];

    eph.set_sid_mode(C.SE_SIDM_LAHIRI, 0, 0);

    const flags = C.SEFLG_SIDEREAL | C.SEFLG_SPEED;

    const calc = id => {
      const r = eph.calc_ut(jd, C[id], flags);

      if (!r || r.error || !r.data) {
        throw new Error(r?.error || "Planet calculation failed: " + id);
      }

      return {
        longitude: ((r.data[0] % 360) + 360) % 360,
        speed: r.data[3] || 0
      };
    };

    const positions = planets.map(([name, id]) => ({
      name,
      ...calc(id)
    }));

    const rahu = positions.find(x => x.name === "Rahu");

    positions.push({
      name: "Ketu",
      longitude: (rahu.longitude + 180) % 360,
      speed: rahu.speed
    });

    const moon = positions.find(x => x.name === "Moon");
    const nakWidth = 360 / 27;
    const nakIndex = Math.floor(moon.longitude / nakWidth);
    const nakPada =
      Math.floor((moon.longitude % nakWidth) / (nakWidth / 4)) + 1;

    const h = eph.houses_ex2(
      jd,
      C.SEFLG_SIDEREAL,
      selectedBirthPlace.lat,
      selectedBirthPlace.lon,
      "W"
    );

    if (!h || !h.data || !h.data.points) {
      throw new Error("Ascendant calculation failed.");
    }

    const asc = ((h.data.points[0] % 360) + 360) % 360;
    const ascSign = Math.floor(asc / 30);

    const dasha = buildDasha(moon.longitude, utc);

    const houseSigns = Array.from(
      { length: 12 },
      (_, i) => zodiac[(ascSign + i) % 12]
    );

    const southLayout = [
      { sign: 11, row: 1, col: 1 },
      { sign: 0, row: 1, col: 2 },
      { sign: 1, row: 1, col: 3 },
      { sign: 2, row: 1, col: 4 },
      { sign: 3, row: 2, col: 4 },
      { sign: 4, row: 3, col: 4 },
      { sign: 5, row: 4, col: 4 },
      { sign: 6, row: 4, col: 3 },
      { sign: 7, row: 4, col: 2 },
      { sign: 8, row: 4, col: 1 },
      { sign: 9, row: 3, col: 1 },
      { sign: 10, row: 2, col: 1 }
    ];

    const houseCards = southLayout.map(pos => {
      const sign = zodiac[pos.sign];
      const houseNo = (pos.sign - ascSign + 12) % 12 + 1;

      const residents = positions
        .filter(p => Math.floor(p.longitude / 30) === pos.sign)
        .map(p => p.name + (p.speed < 0 ? " ℞" : ""));

      return `
        <div
          class="v9-house"
          style="grid-row:${pos.row};grid-column:${pos.col}"
        >
          <strong>House ${houseNo}</strong>
          ${sign}
          <small>
            ${residents.length ? escV(residents.join(", ")) : "—"}
          </small>
        </div>
      `;
    }).join("") + `
      <div
        class="v9-chart-center"
        style="grid-row:2 / 4;grid-column:2 / 4"
      >
        <strong>RASHI CHART</strong>
        <small>${escV(signOf(asc))} Lagna</small>
        <small>Lahiri · Whole Sign</small>
      </div>
    `;

    const planetRows = positions.map(p => `
      <tr>
        <td>${p.name}</td>
        <td>${fmtDeg(p.longitude)}</td>
        <td>${p.speed < 0 ? "Retrograde" : "Direct"}</td>
        <td>${(Math.floor(p.longitude / 30) - ascSign + 12) % 12 + 1}</td>
      </tr>
    `).join("");

    const dashaText = dasha.active
      ? `${dasha.active.md} Mahadasha · ${dasha.active.ad} Antardasha`
      : `Birth Mahadasha: ${dasha.lord} · balance at birth: ${dasha.remaining.toFixed(2)} years`;

    const dateFmt = new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeZone: "UTC"
    }).format(utc);

    box.innerHTML = `
      <h3>Your Vedic Birth Chart</h3>

      <p>
        <strong>${escV(selectedBirthPlace.name)}</strong><br>
        Local birth time: ${escV(date)} ${escV(time)}
        (${escV(selectedBirthPlace.timezone)})<br>
        UTC used: ${utc.toISOString().replace("T", " ").slice(0, 16)}
        · ${dateFmt}
      </p>

      <div class="v9-number-grid">
        <div class="v9-number">
          <b>${signOf(asc)}</b>
          <span>Lagna / Ascendant</span>
          <p>${fmtDeg(asc)}</p>
        </div>

        <div class="v9-number">
          <b>${signOf(moon.longitude)}</b>
          <span>Chandra Rashi</span>
          <p>${fmtDeg(moon.longitude)}</p>
        </div>

        <div class="v9-number">
          <b>${dasha.nakshatra}</b>
          <span>Janma Nakshatra · Pada ${nakPada}</span>
          <p>Lord: ${dasha.lord}</p>
        </div>

        <div class="v9-number">
          <b>${dasha.lord}</b>
          <span>Birth Mahadasha</span>
          <p>${dasha.remaining.toFixed(2)} years balance</p>
        </div>
      </div>

      <h4>South Indian Rashi Chart · Whole Sign</h4>
      <div class="v9-chart">${houseCards}</div>

      <h4>Planetary Positions · Lahiri Sidereal</h4>

      <table class="v9-table">
        <thead>
          <tr>
            <th>Planet</th>
            <th>Position</th>
            <th>Motion</th>
            <th>House</th>
          </tr>
        </thead>
        <tbody>${planetRows}</tbody>
      </table>

      <h4>Vimshottari Dasha</h4>
      <p><strong>${dashaText}</strong></p>

      ${
        dasha.active
          ? `<p>Current period: ${dasha.active.start.toLocaleDateString("en-IN")} – ${dasha.active.end.toLocaleDateString("en-IN")}</p>`
          : ""
      }

      <p class="v9-note">
        Calculation settings: Lahiri Ayanamsa · Sidereal zodiac ·
        Whole Sign Houses. Positions are calculated from UTC using
        the selected birthplace's IANA time zone. Dasha dates use
        the conventional 365.2425-day year. Verify birth time and
        place carefully; a few minutes can change the Ascendant
        near sign boundaries.
      </p>
    `;

  } catch (err) {
    console.error("Vedic chart error:", err);

    box.innerHTML = `
      <div class="v9-warn">
        <strong>Chart calculation could not be completed.</strong>
        <br>
        ${escV(
          err.message ||
          "Please check your birth details and internet connection, then try again."
        )}
        <br><br>
        The app will not display estimated or fabricated chart values.
      </div>
    `;
  }
};
