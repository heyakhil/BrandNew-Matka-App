const params = new URLSearchParams(window.location.search);
let marketId = params.get("market")?.trim() ?? "";
const marketName = params.get("name")?.trim() || "Royal Club Pro Market";
const mode = params.get("mode") === "Jodi" ? "Jodi" : "Panna";
const configuredApiUrl =
  typeof window.LANDING_CONFIG?.apiBaseUrl === "string"
    ? window.LANDING_CONFIG.apiBaseUrl.trim()
    : "";
const apiBaseUrl = configuredApiUrl.replace(/\/+$/, "");

const titleElement = document.querySelector("#chart-page-title");
const statusElement = document.querySelector("#chart-status");
const tableElement = document.querySelector("#chart-table");
const tableBodyElement = document.querySelector("#chart-table-body");
const refreshButton = document.querySelector("#chart-refresh");

const escapeHtml = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;",
      })[character],
  );

const isRedJodiPair = (jodi) => {
  if (!/^\d{2}$/.test(jodi)) return false;
  const first = Number(jodi[0]);
  const second = Number(jodi[1]);
  return first === second || (first + 5) % 10 === second;
};

const parseResultParts = (rawResult) => {
  const cleaned = String(rawResult ?? "").trim();
  const fullMatch = /^(\d{3})-(\d{2})-(\d{3})$/.exec(cleaned);
  if (fullMatch) {
    return {
      openPanna: fullMatch[1],
      jodi: fullMatch[2],
      closePanna: fullMatch[3],
    };
  }
  const openMatch = /^(\d{3})-(\d)\*?$/.exec(cleaned);
  if (openMatch) {
    return {
      openPanna: openMatch[1],
      jodi: `${openMatch[2]}*`,
      closePanna: "***",
    };
  }
  return { openPanna: "***", jodi: "**", closePanna: "***" };
};

const toUtcDate = (isoDate) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate ?? "").trim());
  if (!match) return null;
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
};

const formatIsoDate = (date) => {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const buildWeeklyRows = (entries) => {
  const byDate = new Map();
  for (const entry of entries) {
    if (!entry || typeof entry.date !== "string" || typeof entry.result !== "string") continue;
    if (!toUtcDate(entry.date)) continue;
    byDate.set(entry.date, entry.result);
  }

  const weeks = new Map();
  for (const dateStr of byDate.keys()) {
    const date = toUtcDate(dateStr);
    if (!date) continue;
    const weekday = (date.getUTCDay() + 6) % 7;
    const monday = new Date(date);
    monday.setUTCDate(date.getUTCDate() - weekday);
    const mondayKey = formatIsoDate(monday);
    if (!weeks.has(mondayKey)) {
      const sunday = new Date(monday);
      sunday.setUTCDate(monday.getUTCDate() + 6);
      const days = [];
      for (let offset = 0; offset < 7; offset += 1) {
        const dayDate = new Date(monday);
        dayDate.setUTCDate(monday.getUTCDate() + offset);
        days.push(formatIsoDate(dayDate));
      }
      weeks.set(mondayKey, {
        start: mondayKey,
        end: formatIsoDate(sunday),
        days,
      });
    }
  }

  return [...weeks.values()]
    .sort((a, b) => a.start.localeCompare(b.start))
    .map((week) => {
      const cells = week.days
        .map((dayStr) => {
          const parts = parseResultParts(byDate.get(dayStr));
          const redClass = isRedJodiPair(parts.jodi) ? " red-digit" : "";
          if (mode === "Jodi") {
            return `<td><span class="tbb${redClass}">${escapeHtml(parts.jodi)}</span></td>`;
          }
          return `
            <td>
              <span class="tnn${redClass}">${escapeHtml(parts.openPanna)}</span>
              <span class="tbb${redClass}">${escapeHtml(parts.jodi)}</span>
              <span class="tnn${redClass}">${escapeHtml(parts.closePanna)}</span>
            </td>
          `;
        })
        .join("");

      return `
        <tr>
          <td><p class="chart-week-date">${escapeHtml(week.start)}<br>to<br>${escapeHtml(week.end)}</p></td>
          ${cells}
        </tr>
      `;
    })
    .join("");
};

const readCachedHistory = () => {
  try {
    const fromUrl = JSON.parse(params.get("history") || "[]");
    if (Array.isArray(fromUrl) && fromUrl.length > 0) return fromUrl;
  } catch {
    // Fall through to browser storage.
  }

  try {
    const keys = [
      `royal-club-chart:${marketId}`,
      `royal-club-chart:${marketName.toLowerCase()}`,
    ];
    for (const key of keys) {
      const stored = JSON.parse(window.localStorage.getItem(key) || "[]");
      if (Array.isArray(stored) && stored.length > 0) return stored;
    }
  } catch {
    // Missing storage is handled as an empty chart.
  }

  return [];
};

const saveCachedHistory = (entries) => {
  try {
    const payload = JSON.stringify(entries.slice(-120));
    if (marketId) window.localStorage.setItem(`royal-club-chart:${marketId}`, payload);
    window.localStorage.setItem(`royal-club-chart:${marketName.toLowerCase()}`, payload);
  } catch {
    // Ignore storage quota errors.
  }
};

let cachedEntries = readCachedHistory().filter(
  (entry) =>
    entry &&
    typeof entry === "object" &&
    typeof entry.date === "string" &&
    typeof entry.result === "string",
);

const renderChart = (entries, message) => {
  const markup = buildWeeklyRows(entries);
  tableBodyElement.innerHTML = markup;
  tableElement.hidden = !markup;
  statusElement.textContent = message;
  statusElement.hidden = !message;
};

const loadChart = async () => {
  refreshButton.disabled = true;
  if (cachedEntries.length > 0) {
    renderChart(cachedEntries, "");
  } else {
    statusElement.textContent = "Loading chart...";
    statusElement.hidden = false;
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 10_000);

  try {
    if (!/^[\da-f]{24}$/i.test(marketId)) {
      const marketsResponse = await fetch(`${apiBaseUrl}/markets`, {
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });
      if (!marketsResponse.ok) {
        throw new Error(`Market lookup failed with status ${marketsResponse.status}.`);
      }
      const marketsPayload = await marketsResponse.json();
      const matchedMarket = Array.isArray(marketsPayload)
        ? marketsPayload.find(
            (market) =>
              typeof market?.name === "string" &&
              market.name.trim().toLowerCase() === marketName.toLowerCase(),
          )
        : null;
      if (!matchedMarket || !/^[\da-f]{24}$/i.test(String(matchedMarket.id))) {
        throw new Error("This market is not available on the server yet.");
      }
      marketId = String(matchedMarket.id);
      if (
        cachedEntries.length === 0 &&
        Array.isArray(matchedMarket.recentChart) &&
        matchedMarket.recentChart.length > 0
      ) {
        cachedEntries = matchedMarket.recentChart;
      }
    }

    const response = await fetch(
      `${apiBaseUrl}/markets/${encodeURIComponent(marketId)}/chart`,
      { headers: { Accept: "application/json" }, signal: controller.signal },
    );
    if (!response.ok) {
      throw new Error(`Chart request failed with status ${response.status}.`);
    }
    const payload = await response.json();
    const entries = Array.isArray(payload.entries) ? payload.entries : [];
    cachedEntries = entries;
    if (entries.length > 0) {
      saveCachedHistory(entries);
    }
    renderChart(
      entries,
      entries.length > 0
        ? ""
        : "No chart results have been published for this market yet.",
    );
  } catch (error) {
    if (cachedEntries.length > 0) {
      renderChart(cachedEntries, "");
      return;
    }
    const connectionFailed =
      error instanceof TypeError ||
      (error instanceof Error && /failed to fetch|network|load failed/i.test(error.message));
    renderChart(
      [],
      connectionFailed
        ? "Chart data will appear once connected to the Royal Club Pro API server."
        : error instanceof Error
          ? error.message
          : "The market chart could not be loaded.",
    );
  } finally {
    window.clearTimeout(timeout);
    refreshButton.disabled = false;
  }
};

titleElement.textContent = `${marketName} ${mode} Chart`;
document.title = `${marketName} ${mode} Chart - Royal Club Pro`;
document.querySelector("#current-year").textContent = String(new Date().getFullYear());
refreshButton.addEventListener("click", () => {
  void loadChart();
});

void loadChart();
