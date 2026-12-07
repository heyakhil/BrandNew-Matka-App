const APP_NAME = "Royal Club Pro";
const DEFAULT_RATE_CARD = {
  single: { numerator: 19, denominator: 2 },
  jodi: { numerator: 95, denominator: 1 },
  sp: { numerator: 140, denominator: 1 },
  dp: { numerator: 280, denominator: 1 },
  tp: { numerator: 700, denominator: 1 },
  halfSangam: { numerator: 1000, denominator: 1 },
  fullSangam: { numerator: 10000, denominator: 1 },
};

const FALLBACK_MARKETS = [
  ["ANMOL MORNING", "10:20", "12:00"],
  ["MADHUR MORNING", "11:20", "12:20"],
  ["SRIDEVI", "11:25", "12:25"],
  ["TIME BAZAR", "12:55", "13:55"],
  ["MADHUR DAY II", "13:20", "14:20"],
  ["MILAN DAY", "14:55", "16:55"],
  ["RAJDHANI DAY", "15:08", "17:08"],
  ["MAIN BAZAR", "21:50", "23:50"],
].map(([name, openTime, closeTime], index) => ({
  id: `fallback-${index}`,
  name,
  openTime,
  closeTime,
  line: "***-**-***",
  phase: "preOpen",
  rateCard: DEFAULT_RATE_CARD,
  recentChart: [],
  jodiChartUrl: "",
  pannaChartUrl: "",
}));

const RATE_DEFINITIONS = [
  ["single", "Single Digit"],
  ["jodi", "Jodi Digit"],
  ["sp", "Single Pana"],
  ["dp", "Double Pana"],
  ["tp", "Triple Pana"],
  ["halfSangam", "Half Sangam"],
  ["fullSangam", "Full Sangam"],
];

const elements = {
  rates: document.querySelector("#rates-grid"),
  markets: document.querySelector("#markets-grid"),
  faq: document.querySelector("#faq-list"),
  dataStatus: document.querySelector("#data-status"),
  carousel: document.querySelector("[data-carousel]"),
  carouselTrack: document.querySelector(".carousel-track"),
  telegram: document.querySelector(".telegram-float"),
};

const configuredApiUrl =
  typeof window.LANDING_CONFIG?.apiBaseUrl === "string"
    ? window.LANDING_CONFIG.apiBaseUrl.trim()
    : "";
const API_BASE_URL = configuredApiUrl.replace(/\/+$/, "");
const API_ORIGIN = API_BASE_URL.replace(/\/api$/i, "");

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

const safeHttpUrl = (value) => {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const url = new URL(value, API_ORIGIN);
    return /^https?:$/i.test(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
};

const safeBannerImage = (value) =>
  typeof value === "string" &&
  /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value)
    ? value
    : "";

const normalizeTelegramUrl = (value) => {
  if (typeof value !== "string" || !value.trim()) return "https://t.me/RoyalClubMatka";
  const normalized = value.trim();
  if (/^@[A-Za-z0-9_]{3,64}$/.test(normalized)) {
    return `https://t.me/${normalized.slice(1)}`;
  }
  if (/^(?:t\.me|telegram\.me)\//i.test(normalized)) {
    return `https://${normalized}`;
  }
  return safeHttpUrl(normalized) || "https://t.me/RoyalClubMatka";
};

const formatTime = (value) => {
  const [hourPart, minute = "00"] = String(value).split(":");
  const hour = Number(hourPart);
  if (!Number.isInteger(hour)) return String(value);
  const period = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 || 12;
  return `${String(displayHour).padStart(2, "0")}:${minute} ${period}`;
};

const formatRate = (rate) => {
  if (
    !rate ||
    !Number.isFinite(rate.numerator) ||
    !Number.isFinite(rate.denominator) ||
    rate.denominator <= 0
  ) {
    return "0.00 Rs";
  }
  return `${Number((rate.numerator / rate.denominator).toFixed(2))} Rs`;
};

const playIcon = `
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M8 5v14l11-7z"></path>
  </svg>
`;

const fetchJson = async (path) => {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Request failed with status ${response.status}.`);
    }
    return await response.json();
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error("The Royal Club Pro server request timed out.");
    }
    throw error;
  } finally {
    window.clearTimeout(timeout);
  }
};

const renderRates = (markets) => {
  const sourceMarket =
    markets.find((market) => market.rateCard && typeof market.rateCard === "object") ??
    FALLBACK_MARKETS[0];
  const rateCard = sourceMarket.rateCard ?? DEFAULT_RATE_CARD;

  elements.rates.innerHTML = RATE_DEFINITIONS.map(
    ([key, name]) => `
      <article class="rate-card">
        <img src="assets/logo.png" alt="" loading="lazy" />
        <h3>${escapeHtml(name)}</h3>
        <p>1 RS KA ${escapeHtml(formatRate(rateCard[key]))}</p>
        <small>${escapeHtml(sourceMarket.name)} rates</small>
      </article>
    `,
  ).join("");
};

const chartLinkMarkup = (market, mode) => {
  const url =
    mode === "Panna"
      ? safeHttpUrl(market.pannaChartUrl)
      : safeHttpUrl(market.jodiChartUrl);
  if (url) {
    return `<a href="${escapeHtml(url)}" target="_self">${mode} Chart</a>`;
  }
  const params = new URLSearchParams({
    name: String(market.name),
    mode,
  });
  const marketId = String(market.id ?? "");
  if (/^[\da-f]{24}$/i.test(marketId)) {
    params.set("market", marketId);
  }
  const history = Array.isArray(market.recentChart) ? market.recentChart.slice(0, 60) : [];
  if (
    typeof market.date === "string" &&
    typeof market.line === "string" &&
    market.line.trim() &&
    market.line !== "***-**-***" &&
    !history.some((entry) => entry && entry.date === market.date)
  ) {
    history.unshift({ date: market.date, result: market.line.trim() });
  }
  if (history.length > 0) {
    params.set("history", JSON.stringify(history));
    try {
      window.localStorage.setItem(
        `royal-club-chart:${marketId || String(market.name).trim().toLowerCase()}`,
        JSON.stringify(history),
      );
    } catch {
      // The history query parameter still works when browser storage is unavailable.
    }
  }
  return `<a href="chart.html?${params.toString()}" target="_self">${mode} Chart</a>`;
};

const renderMarkets = (markets) => {
  elements.markets.innerHTML = markets
    .map((market) => {
      const isOpen = market.phase === "preOpen" || market.phase === "afterOpenCutoff";
      const result =
        typeof market.line === "string" && market.line.trim()
          ? market.line.trim()
          : "***-**-***";
      const status =
        market.phase === "preOpen"
          ? "Open Today"
          : market.phase === "afterOpenCutoff"
            ? "Close Running"
            : market.phase === "cancelled"
              ? "Cancelled Today"
              : "Closed for Today";
      const marketTitle = `${market.name} ${formatTime(market.openTime)}`;

      return `
        <article class="market-card">
          <div class="market-main">
            <div class="market-copy">
              <h3>${escapeHtml(marketTitle)}</h3>
              <p class="market-result">${escapeHtml(result)}</p>
            </div>
            <div class="market-status">
              <p class="${isOpen ? "open" : ""}">${status}</p>
              <a
                class="play-button download-link"
                href="#home"
                aria-label="Play ${escapeHtml(market.name)} in ${APP_NAME}"
              >
                ${playIcon}
              </a>
            </div>
          </div>
          <div class="market-links">
            ${chartLinkMarkup(market, "Panna")}
            ${chartLinkMarkup(market, "Jodi")}
          </div>
        </article>
      `;
    })
    .join("");
};

const rupeesFromPaise = (value, fallback) => {
  if (!Number.isFinite(value) || value <= 0) return fallback;
  return Number((value / 100).toFixed(2));
};

const renderFaq = (markets, settings = {}, adminFaqs = []) => {
  const availableGames = markets
    .slice(0, 8)
    .map((market) => market.name)
    .join(", ");
  const minDeposit = rupeesFromPaise(settings.minDepositPaise, 100);
  const minWithdrawal = rupeesFromPaise(settings.minWithdrawalPaise, 500);
  const generatedQuestions = [
    {
      question: `What is ${APP_NAME}?`,
      answer: `${APP_NAME} is our Matka gaming app with live markets, results, charts and secure wallet access.`,
    },
    {
      question: `Which games are available on ${APP_NAME}?`,
      answer: `${availableGames || "Popular Royal Club Pro markets"} are currently available. The app updates this list automatically from the game schedule.`,
    },
    {
      question: "How do I download the app?",
      answer:
        "Use the Download App button to get the latest APK currently published in the Royal Club Pro admin panel.",
    },
    {
      question: "What are the minimum deposit and withdrawal amounts?",
      answer: `The current minimum deposit is ₹${minDeposit} and the minimum withdrawal is ₹${minWithdrawal}.`,
    },
    {
      question: `Why choose ${APP_NAME}?`,
      answer:
        "Rates, market timings and results are synchronized directly with the Royal Club Pro app and updated automatically.",
    },
  ];
  const questions =
    Array.isArray(adminFaqs) && adminFaqs.length > 0 ? adminFaqs : generatedQuestions;

  elements.faq.innerHTML = questions
    .map(
      ({ question, answer }, index) => `
        <article class="faq-item">
          <button
            class="faq-question"
            id="faq-question-${index}"
            type="button"
            aria-expanded="false"
            aria-controls="faq-answer-${index}"
          >
            ${escapeHtml(question)}
          </button>
          <div
            class="faq-answer"
            id="faq-answer-${index}"
            role="region"
            aria-labelledby="faq-question-${index}"
          >
            <div><p>${escapeHtml(answer)}</p></div>
          </div>
        </article>
      `,
    )
    .join("");
};

let carouselTimer = 0;
let activeSlide = 0;

const showSlide = (nextIndex) => {
  const slides = [...elements.carouselTrack.querySelectorAll(".carousel-slide")];
  if (slides.length === 0) return;
  slides[activeSlide]?.classList.remove("active");
  activeSlide = (nextIndex + slides.length) % slides.length;
  slides[activeSlide]?.classList.add("active");
};

const startCarousel = () => {
  window.clearInterval(carouselTimer);
  const slideCount = elements.carouselTrack.querySelectorAll(".carousel-slide").length;
  elements.carousel.querySelector(".previous").hidden = slideCount < 2;
  elements.carousel.querySelector(".next").hidden = slideCount < 2;
  activeSlide = 0;
  if (slideCount > 1) {
    carouselTimer = window.setInterval(() => showSlide(activeSlide + 1), 6000);
  }
};

const renderBanners = (banners) => {
  const published = Array.isArray(banners)
    ? banners
        .filter((banner) => banner.active !== false && safeBannerImage(banner.imageData))
        .sort((first, second) => (Number(first.sortOrder) || 0) - (Number(second.sortOrder) || 0))
    : [];

  if (published.length === 0) return;

  elements.carouselTrack.innerHTML = published
    .map((banner, index) => {
      const image = `<img src="${escapeHtml(banner.imageData)}" alt="${escapeHtml(
        banner.title || APP_NAME,
      )}" />`;
      const linkUrl = safeHttpUrl(banner.linkUrl);
      return `
        <figure class="carousel-slide ${index === 0 ? "active" : ""}">
          ${linkUrl ? `<a href="${escapeHtml(linkUrl)}" target="_blank" rel="noreferrer">${image}</a>` : image}
        </figure>
      `;
    })
    .join("");
  startCarousel();
};

const updateDownloads = (release) => {
  const url =
    release?.available && typeof release.downloadUrl === "string"
      ? safeHttpUrl(release.downloadUrl)
      : "";
  document.querySelectorAll(".download-link").forEach((link) => {
    if (url) {
      link.href = url;
      link.removeAttribute("aria-disabled");
    } else {
      link.href = "#games";
      link.setAttribute("aria-disabled", "true");
    }
  });
};

const setDataStatus = (message = "") => {
  elements.dataStatus.hidden = !message;
  elements.dataStatus.textContent = message;
};

const loadLiveData = async () => {
  const results = await Promise.allSettled([
    fetchJson("/markets"),
    fetchJson("/banners"),
    fetchJson("/settings"),
    fetchJson("/app-update/latest"),
    fetchJson("/faqs"),
  ]);
  try {
    const [marketResult, bannerResult, settingsResult, releaseResult, faqResult] = results;
    const markets =
      marketResult.status === "fulfilled" &&
      Array.isArray(marketResult.value) &&
      marketResult.value.length > 0
        ? marketResult.value
        : FALLBACK_MARKETS;
    const settings =
      settingsResult.status === "fulfilled" && settingsResult.value
        ? settingsResult.value
        : {};

    renderRates(markets);
    renderMarkets(markets);
    const adminFaqs = faqResult.status === "fulfilled" ? faqResult.value : [];
    renderFaq(markets, settings, Array.isArray(adminFaqs) ? adminFaqs : []);
    if (bannerResult.status === "fulfilled") {
      renderBanners(bannerResult.value);
    }
    elements.telegram.href = normalizeTelegramUrl(settings.telegramLink);
    updateDownloads(releaseResult.status === "fulfilled" ? releaseResult.value : null);

    if (marketResult.status === "rejected") {
      setDataStatus(
        "Live market data is temporarily unavailable. The page is showing the Royal Club Pro starter schedule.",
      );
    } else {
      setDataStatus();
    }
  } catch (error) {
    console.error("Unable to render live landing data.", error);
    setDataStatus("Royal Club Pro data could not be updated. Please refresh the page.");
  }
};

const menuToggle = document.querySelector(".menu-toggle");
const siteNavigation = document.querySelector(".site-nav");

menuToggle.addEventListener("click", () => {
  const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
  menuToggle.setAttribute("aria-expanded", String(!isOpen));
  menuToggle.setAttribute("aria-label", isOpen ? "Open navigation" : "Close navigation");
  siteNavigation.classList.toggle("open", !isOpen);
  document.body.classList.toggle("menu-open", !isOpen);
});

siteNavigation.addEventListener("click", (event) => {
  if (!event.target.closest("a")) return;
  menuToggle.setAttribute("aria-expanded", "false");
  menuToggle.setAttribute("aria-label", "Open navigation");
  siteNavigation.classList.remove("open");
  document.body.classList.remove("menu-open");
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && siteNavigation.classList.contains("open")) {
    menuToggle.click();
    menuToggle.focus();
  }
});

elements.faq.addEventListener("click", (event) => {
  const button = event.target.closest(".faq-question");
  if (!button) return;
  const shouldOpen = button.getAttribute("aria-expanded") !== "true";
  elements.faq.querySelectorAll(".faq-question").forEach((item) => {
    item.setAttribute("aria-expanded", "false");
    document.querySelector(`#${item.getAttribute("aria-controls")}`)?.classList.remove("open");
  });
  if (shouldOpen) {
    button.setAttribute("aria-expanded", "true");
    document.querySelector(`#${button.getAttribute("aria-controls")}`)?.classList.add("open");
  }
});

elements.carousel.querySelector(".previous").addEventListener("click", () => {
  showSlide(activeSlide - 1);
});

elements.carousel.querySelector(".next").addEventListener("click", () => {
  showSlide(activeSlide + 1);
});

renderRates(FALLBACK_MARKETS);
renderMarkets(FALLBACK_MARKETS);
renderFaq(FALLBACK_MARKETS);
startCarousel();
document.querySelector("#current-year").textContent = String(new Date().getFullYear());

void loadLiveData().catch((error) => {
  console.error("Unable to initialize landing data.", error);
  setDataStatus("Royal Club Pro data could not be updated. Please refresh the page.");
});

window.setInterval(() => {
  void loadLiveData().catch((error) => {
    console.error("Unable to refresh landing data.", error);
    setDataStatus("Royal Club Pro live data will retry automatically.");
  });
}, 60_000);
