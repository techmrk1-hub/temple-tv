/* ==========================================================
   CHINMAYA SARASWATI ASHRAM - DEVI TEMPLE
   TEMPLE TV DIGITAL SIGNAGE
========================================================== */


/* ==========================================================
   STATE
========================================================== */

let flyers = [];
let currentFlyerIndex = 0;

let specialEvents = [];
let upcomingEvents = [];

let weeklyScheduleRows = [];
let weeklyScheduleLoaded = false;

let flyerChanging = false;
let flyerLoadSequence = 0;


/* ==========================================================
   BGM STATE
========================================================== */

let defaultBGMPlaylist = [];
let specialBGMTracks = [];
let noBGMWindows = [];
// Owner-only Diary writes this inactive control record through the signed bridge.
let remoteMusicControl = { paused: false, track: "" };
let remoteMusicControlSeen = false;
let remoteMusicLibrary = new Set();
let remoteControlPollBusy = false;

let currentBGMMode = "NONE";

let currentBGMPlaylist = [];
let currentBGMIndex = 0;

let currentSpecialSignature = "";

let savedDefaultIndex = 0;
let savedDefaultTime = 0;

let savedNoBGMState = null;

let bgmMirrorMap = {};
let bgmAutoplayRetryTimer = null;
let bgmAutoplayBlockedLogged = false;


/* ==========================================================
   ELEMENTS
========================================================== */

const flyerElement =
  document.getElementById(
    "flyer"
  );

const tickerText =
  document.getElementById(
    "ticker-text"
  );

const upcomingEventsText =
  document.getElementById(
    "upcoming-events-text"
  );

const scheduleList =
  document.getElementById(
    "today-schedule-list"
  );

const tomorrowScheduleList =
  document.getElementById(
    "tomorrow-schedule-list"
  );

const clockElement =
  document.getElementById(
    "clock"
  );

const headerDateElement =
  document.getElementById(
    "header-date"
  );

const musicElement =
  document.getElementById(
    "background-music"
  );


/* ==========================================================
   CACHE BUSTER
========================================================== */

function addCacheBuster(url) {

  if (!url) {
    return "";
  }

  const separator =
    url.includes("?")
      ? "&"
      : "?";

  return (
    url +
    separator +
    "_=" +
    Date.now()
  );
}


/* ==========================================================
   CSV PARSER
========================================================== */

function parseCSV(text) {

  const rows = [];

  let row = [];
  let field = "";
  let inQuotes = false;


  for (
    let i = 0;
    i < text.length;
    i++
  ) {

    const char =
      text[i];

    const next =
      text[i + 1];


    if (
      char === '"'
    ) {

      if (
        inQuotes &&
        next === '"'
      ) {

        field += '"';

        i++;

      }

      else {

        inQuotes =
          !inQuotes;

      }

    }

    else if (
      char === "," &&
      !inQuotes
    ) {

      row.push(
        field.trim()
      );

      field = "";

    }

    else if (
      (
        char === "\n" ||
        char === "\r"
      ) &&
      !inQuotes
    ) {

      if (
        char === "\r" &&
        next === "\n"
      ) {

        i++;

      }


      row.push(
        field.trim()
      );

      field = "";


      if (
        row.some(
          value =>
            value !== ""
        )
      ) {

        rows.push(
          row
        );

      }


      row = [];

    }

    else {

      field += char;

    }

  }


  if (
    field ||
    row.length
  ) {

    row.push(
      field.trim()
    );

    if (
      row.some(
        value =>
          value !== ""
      )
    ) {

      rows.push(
        row
      );

    }

  }


  return rows;
}


/* ==========================================================
   FETCH CSV
========================================================== */

async function fetchCSV(url) {

  if (!url) {
    return [];
  }


  const response =
    await fetch(
      addCacheBuster(
        url
      ),
      {
        cache:
          "no-store"
      }
    );


  if (
    !response.ok
  ) {

    throw new Error(
      "Google Sheet request failed: " +
      response.status
    );

  }


  const text =
    await response.text();


  return parseCSV(
    text
  );
}


/* ==========================================================
   CLOCK
========================================================== */

function updateClock() {

  const now =
    new Date();


  if (
    clockElement
  ) {

    clockElement.textContent =
      now.toLocaleTimeString(
        "en-US",
        {
          hour:
            "numeric",

          minute:
            "2-digit",

          hour12:
            true
        }
      );

  }


  if (
    headerDateElement
  ) {

    headerDateElement.textContent =
      now.toLocaleDateString(
        "en-US",
        {
          weekday:
            "short",

          month:
            "short",

          day:
            "numeric"
        }
      )
      .toUpperCase();

  }

}


/* ==========================================================
   DATE HELPERS
========================================================== */

function dateKey(date) {

  const year =
    date.getFullYear();

  const month =
    String(
      date.getMonth() + 1
    )
    .padStart(
      2,
      "0"
    );

  const day =
    String(
      date.getDate()
    )
    .padStart(
      2,
      "0"
    );


  return (
    `${year}-${month}-${day}`
  );
}


function normalizeDate(value) {

  if (!value) {
    return "";
  }


  const text =
    String(
      value
    )
    .trim();


  const us =
    text.match(
      /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/
    );


  if (
    us
  ) {

    return (
      us[3] +
      "-" +
      us[1].padStart(
        2,
        "0"
      ) +
      "-" +
      us[2].padStart(
        2,
        "0"
      )
    );

  }


  const iso =
    text.match(
      /^(\d{4})-(\d{1,2})-(\d{1,2})$/
    );


  if (
    iso
  ) {

    return (
      iso[1] +
      "-" +
      iso[2].padStart(
        2,
        "0"
      ) +
      "-" +
      iso[3].padStart(
        2,
        "0"
      )
    );

  }


  const parsed =
    new Date(
      text
    );


  if (
    !Number.isNaN(
      parsed.getTime()
    )
  ) {

    return dateKey(
      parsed
    );

  }


  return "";
}


/* ==========================================================
   WEEKDAY
========================================================== */

function getWeekdayName(date) {

  return [

    "SUNDAY",
    "MONDAY",
    "TUESDAY",
    "WEDNESDAY",
    "THURSDAY",
    "FRIDAY",
    "SATURDAY"

  ][
    date.getDay()
  ];
}


function getSaturdayNumber(date) {

  return Math.ceil(
    date.getDate() /
    7
  );
}


/* ==========================================================
   DRIVE URL
========================================================== */

function getDriveFileId(url) {

  if (!url) {
    return "";
  }


  let match =
    String(
      url
    )
    .match(
      /\/file\/d\/([^/]+)/
    );


  if (
    match
  ) {

    return match[1];

  }


  match =
    String(
      url
    )
    .match(
      /\/d\/([^/]+)/
    );


  if (
    match
  ) {

    return match[1];

  }


  match =
    String(
      url
    )
    .match(
      /[?&]id=([^&]+)/
    );


  if (
    match
  ) {

    return match[1];

  }


  return "";
}


function convertDriveImageURL(url) {

  const fileId =
    getDriveFileId(
      url
    );


  if (
    !fileId
  ) {

    return url;

  }


  return (
    "https://drive.google.com/thumbnail" +
    `?id=${fileId}&sz=w3000`
  );
}


function getAudioURLCandidates(url) {

  const original = String(url || "").trim();

  if (!original) {
    return [];
  }

  const candidates = [];

  const add = value => {
    const cleaned = String(value || "").trim();
    if (cleaned && !candidates.includes(cleaned)) {
      candidates.push(cleaned);
    }
  };

  try {

    const mirrored =
      bgmMirrorMap &&
      bgmMirrorMap[original] &&
      bgmMirrorMap[original].path
        ? bgmMirrorMap[original].path
        : "";

    if (mirrored) {
      add(mirrored);
    }

    const parsed = new URL(original);
    const host = parsed.hostname.toLowerCase();

    /* Google Drive share links -> try multiple direct-download forms. */
    if (
      host === "drive.google.com" ||
      host === "drive.usercontent.google.com" ||
      host === "docs.google.com"
    ) {

      const fileId = getDriveFileId(original);

      if (fileId) {

        const resourceKey =
          parsed.searchParams.get("resourcekey") ||
          parsed.searchParams.get("resourceKey") ||
          "";

        const userContent = new URL(
          "https://drive.usercontent.google.com/download"
        );

        userContent.searchParams.set("id", fileId);
        userContent.searchParams.set("export", "download");
        userContent.searchParams.set("confirm", "t");

        if (resourceKey) {
          userContent.searchParams.set("resourcekey", resourceKey);
        }

        add(userContent.href);

        const uc = new URL("https://drive.google.com/uc");
        uc.searchParams.set("export", "download");
        uc.searchParams.set("id", fileId);

        if (resourceKey) {
          uc.searchParams.set("resourcekey", resourceKey);
        }

        add(uc.href);
      }

      /* Keep the original as a final fallback. */
      add(original);
      return candidates;
    }

    /* Dropbox share links -> raw media form. */
    if (host === "www.dropbox.com" || host === "dropbox.com") {
      const raw = new URL(original);
      raw.searchParams.delete("dl");
      raw.searchParams.set("raw", "1");
      add(raw.href);
      add(original);
      return candidates;
    }

    /* GitHub blob links -> raw.githubusercontent.com media URL. */
    if (host === "github.com") {
      const match = parsed.pathname.match(
        /^\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/
      );

      if (match) {
        add(
          "https://raw.githubusercontent.com/" +
          match[1] + "/" +
          match[2] + "/" +
          match[3] + "/" +
          match[4]
        );
      }

      add(original);
      return candidates;
    }

    /* Direct MP3/M4A/WAV/OGG/AAC URLs and other hosts stay as entered. */
    add(original);
    return candidates;

  }
  catch (_) {
    add(original);
    return candidates;
  }
}


function convertDriveAudioURL(url) {
  const candidates = getAudioURLCandidates(url);
  return candidates.length ? candidates[0] : url;
}

function showBGMHelp(message) {
  /*
    Keep Temple TV signage visually clean.
    Audio diagnostics stay in the browser Console only.
  */
  const help = document.getElementById("bgm-help");
  if (help) {
    help.textContent = "";
    help.hidden = true;
  }

  if (message) {
    console.warn("BGM:", message);
  }
}

function scheduleBGMAutoplayRetry() {
  if (bgmAutoplayRetryTimer) return;

  bgmAutoplayRetryTimer = setInterval(() => {
    if (
      musicElement &&
      currentBGMMode !== "NO_BGM" &&
      musicElement.paused &&
      currentBGMPlaylist.length &&
      !musicElement.error
    ) {
      tryPlayBGM();
    }
  }, 5000);
}


async function tryPlayBGM() {
  if (
    !musicElement ||
    !currentBGMPlaylist.length ||
    currentBGMMode === "NO_BGM"
  ) return;

  if (getPlaybackSilence()) {
    startNoBGM();
    return;
  }

  try {
    musicElement.autoplay = true;
    await musicElement.play();
    if (currentBGMMode === "NO_BGM") {
      musicElement.pause();
      return;
    }
    bgmAutoplayBlockedLogged = false;
    showBGMHelp("");
  } catch (error) {
    showBGMHelp("");

    if (error && error.name === "NotAllowedError") {
      if (!bgmAutoplayBlockedLogged) {
        console.warn(
          "BGM autoplay is being blocked by the browser policy. " +
          "Temple TV will keep retrying automatically."
        );
        bgmAutoplayBlockedLogged = true;
      }
      scheduleBGMAutoplayRetry();
      return;
    }

    console.warn("BGM playback:", error);
  }
}

/* ==========================================================
   ESCAPE HTML
========================================================== */

function escapeHTML(value) {

  return String(
    value ||
    ""
  )

  .replaceAll(
    "&",
    "&amp;"
  )

  .replaceAll(
    "<",
    "&lt;"
  )

  .replaceAll(
    ">",
    "&gt;"
  )

  .replaceAll(
    '"',
    "&quot;"
  )

  .replaceAll(
    "'",
    "&#039;"
  );
}


/* ==========================================================
   ANNOUNCEMENTS
========================================================== */

function loadLocalAnnouncements() {

  if (
    !tickerText
  ) {

    return;

  }


  tickerText.textContent =
    (
      templeContent
        .announcements ||
      []
    )
    .join(
      templeContent
        .separator ||
      "     •     "
    );
}


async function loadAnnouncements() {

  try {

    const rows =
      await fetchCSV(
        templeContent
          .announcementSheetURL
      );


    const messages =
      [];


    rows.forEach(
      (
        row,
        index
      ) => {

        row.forEach(
          cell => {

            const value =
              String(
                cell ||
                ""
              )
              .trim();


            if (
              !value
            ) {

              return;

            }


            if (
              index === 0 &&
              value
                .toLowerCase()
                .includes(
                  "announcement"
                )
            ) {

              return;

            }


            messages.push(
              value
            );

          }
        );

      }
    );


    if (
      tickerText
    ) {

      tickerText.textContent =
        messages.length
          ?
          messages.join(
            templeContent.separator
          )
          :
          (
            templeContent
              .announcements ||
            []
          )
          .join(
            templeContent.separator
          );

    }

  }

  catch (
    error
  ) {

    console.error(
      "Announcements:",
      error
    );

    loadLocalAnnouncements();

  }

}


/* ==========================================================
   FLYERS
========================================================== */

function setFlyerOrientation() {

  if (
    !flyerElement
  ) {

    return;

  }


  flyerElement
    .classList
    .remove(
      "flyer-landscape",
      "flyer-portrait",
      "flyer-square"
    );


  const width =
    flyerElement
      .naturalWidth;

  const height =
    flyerElement
      .naturalHeight;


  if (
    !width ||
    !height
  ) {

    return;

  }


  const ratio =
    width /
    height;


  if (
    ratio >
    1.15
  ) {

    flyerElement
      .classList
      .add(
        "flyer-landscape"
      );

  }

  else if (
    ratio <
    0.85
  ) {

    flyerElement
      .classList
      .add(
        "flyer-portrait"
      );

  }

  else {

    flyerElement
      .classList
      .add(
        "flyer-square"
      );

  }

}


/* ==========================================================
   SAFE FLYER DISPLAY
========================================================== */

function showFlyer(
  animate = true,
  failedAttempts = 0
) {

  if (
    !flyerElement
  ) {

    console.warn(
      "Flyer element #flyer was not found."
    );

    flyerChanging =
      false;

    return;

  }


  if (
    !Array.isArray(
      flyers
    ) ||
    !flyers.length
  ) {

    flyerChanging =
      false;

    return;

  }


  if (
    currentFlyerIndex >=
    flyers.length
  ) {

    currentFlyerIndex =
      0;

  }


  const nextURL =
    String(
      flyers[
        currentFlyerIndex
      ] ||
      ""
    ).trim();


  if (
    !nextURL
  ) {

    flyerChanging =
      false;

    return;

  }


  /*
    IMPORTANT:
    Keep the current flyer visible while the next image downloads
    and decodes. The old implementation faded the current flyer to
    opacity 0 first, so a slow/failed Drive thumbnail left a white
    panel on the TV.
  */

  const requestId =
    ++flyerLoadSequence;

  const preloader =
    new Image();

  let settled =
    false;


  const loadTimeout =
    setTimeout(
      () => {

        failLoad(
          "timeout"
        );

      },

      10000
    );


  function failLoad(
    reason
  ) {

    if (
      settled ||
      requestId !==
        flyerLoadSequence
    ) {

      return;

    }

    settled =
      true;

    clearTimeout(
      loadTimeout
    );


    console.error(
      "Could not preload flyer:",
      nextURL,
      reason
    );


    /*
      Skip a bad flyer without hiding the current good flyer.
      Stop after one full pass so an all-bad list cannot loop forever.
    */

    if (
      flyers.length > 1 &&
      failedAttempts + 1 <
        flyers.length
    ) {

      currentFlyerIndex =
        (
          currentFlyerIndex +
          1
        )
        %
        flyers.length;

      showFlyer(
        false,
        failedAttempts + 1
      );

      return;

    }


    flyerChanging =
      false;

  }


  function installLoadedFlyer() {

    if (
      settled ||
      requestId !==
        flyerLoadSequence
    ) {

      return;

    }

    settled =
      true;

    clearTimeout(
      loadTimeout
    );


    const previousSrc =
      flyerElement
        .getAttribute(
          "src"
        ) ||
      flyerElement.src ||
      "";


    const finishDisplay =
      () => {

        setFlyerOrientation();


        flyerElement
          .classList
          .remove(
            "flyer-transition-in",
            "flyer-transition-out"
          );


        flyerElement
          .classList
          .add(
            "flyer-visible"
          );


        /*
          A small non-blank settling animation keeps the transition
          pleasant without ever fading the flyer to white.
        */

        if (
          animate &&
          typeof flyerElement
            .animate ===
            "function"
        ) {

          flyerElement.animate(
            [
              {
                opacity: 0.94,
                transform:
                  "scale(1.006)"
              },
              {
                opacity: 1,
                transform:
                  "scale(1)"
              }
            ],
            {
              duration: 350,
              easing:
                "ease-out"
            }
          );

        }


        flyerChanging =
          false;

      };


    flyerElement.onload =
      finishDisplay;


    flyerElement.onerror =
      () => {

        console.error(
          "Preloaded flyer failed during final swap:",
          nextURL
        );


        /*
          This should be rare because the exact URL was already
          downloaded and decoded. Restore the previous flyer if the
          browser nevertheless rejects the final assignment.
        */

        flyerElement.onload =
          null;

        flyerElement.onerror =
          null;


        if (
          previousSrc
        ) {

          flyerElement.src =
            previousSrc;

        }


        flyerElement
          .classList
          .remove(
            "flyer-transition-in",
            "flyer-transition-out"
          );

        flyerElement
          .classList
          .add(
            "flyer-visible"
          );


        flyerChanging =
          false;

      };


    /*
      Do not add a per-rotation cache buster here. Drive flyers can be
      several megabytes, and a unique URL every 15 seconds prevents
      the browser from reusing its image cache. Remote TV refresh is
      already available when fresh asset bytes are required.
    */

    flyerElement.src =
      preloader.src;


    if (
      flyerElement.complete &&
      flyerElement.naturalWidth >
        0
    ) {

      finishDisplay();

    }

  }


  preloader.onload =
    () => {

      if (
        typeof preloader
          .decode ===
          "function"
      ) {

        preloader
          .decode()
          .catch(
            () => {}
          )
          .then(
            installLoadedFlyer
          );

      } else {

        installLoadedFlyer();

      }

    };


  preloader.onerror =
    () => {

      failLoad(
        "load error"
      );

    };


  /*
    Use a stable URL so successfully loaded flyers stay cached.
  */

  preloader.src =
    nextURL;

}


/* ==========================================================
   SAFE FLYER ROTATION
========================================================== */

function rotateFlyer() {

  if (
    !flyerElement
  ) {

    console.warn(
      "Cannot rotate flyer: #flyer is missing."
    );

    return;

  }


  if (
    flyerChanging
  ) {

    return;

  }


  if (
    !Array.isArray(
      flyers
    ) ||
    flyers.length <=
      1
  ) {

    return;

  }


  flyerChanging =
    true;


  /*
    Advance the index, then preload the next flyer while the current
    one remains visible. showFlyer() swaps only after load/decode.
  */

  currentFlyerIndex =
    (
      currentFlyerIndex +
      1
    )
    %
    flyers.length;


  showFlyer(
    true,
    0
  );

}


/* ==========================================================
   LOAD REMOTE FLYERS
========================================================== */

async function loadRemoteFlyers() {

  try {

    const rows =
      await fetchCSV(
        templeContent
          .flyerSheetURL
      );


    if (
      rows.length <
      2
    ) {

      throw new Error(
        "Flyer sheet is empty."
      );

    }


    const headers =
      rows[0]
        .map(
          value =>
            String(
              value ||
              ""
            )
            .trim()
            .toLowerCase()
        );


    const imageIndex =
      headers.indexOf(
        "imageurl"
      );

    const activeIndex =
      headers.indexOf(
        "active"
      );

    const orderIndex =
      headers.indexOf(
        "displayorder"
      );

    const startDateIndex =
      headers.indexOf(
        "startdate"
      );

    const endDateIndex =
      headers.indexOf(
        "enddate"
      );

    const modeIndex =
      headers.indexOf(
        "mode"
      );

    const defaultIndex =
      modeIndex >= 0
        ? modeIndex
        : headers.indexOf(
            "default"
          );


    if (
      imageIndex ===
      -1
    ) {

      throw new Error(
        "ImageURL column not found."
      );

    }


    const remote =
      [];


    for (
      let i = 1;
      i < rows.length;
      i++
    ) {

      const row =
        rows[i];


      const active =
        activeIndex >= 0
          ?
          String(
            row[
              activeIndex
            ] ||
            ""
          )
          .trim()
          .toUpperCase()
          :
          "YES";


      if (
        active !==
        "YES"
      ) {

        continue;

      }


      const original =
        String(
          row[
            imageIndex
          ] ||
          ""
        )
        .trim();


      if (
        !original
      ) {

        continue;

      }


      const defaultValue =
        defaultIndex >= 0
          ?
          String(
            row[
              defaultIndex
            ] ||
            ""
          )
          .trim()
          .toUpperCase()
          :
          "YES";


      const isDefault =
        !defaultValue ||
        defaultValue === "YES" ||
        defaultValue === "DEFAULT" ||
        defaultValue === "ALWAYS";


      if (
        !isDefault
      ) {

        const startDate =
          startDateIndex >= 0
            ? normalizeDate(
                row[
                  startDateIndex
                ]
              )
            : "";

        const endDate =
          endDateIndex >= 0
            ? normalizeDate(
                row[
                  endDateIndex
                ]
              )
            : "";

        const today =
          dateKey(
            new Date()
          );


        if (
          !startDate ||
          !endDate ||
          startDate > endDate ||
          today < startDate ||
          today > endDate
        ) {

          continue;

        }

      }


      remote.push(
        {

          url:
            convertDriveImageURL(
              original
            ),

          order:
            orderIndex >= 0
              ?
              (
                parseInt(
                  row[
                    orderIndex
                  ],
                  10
                ) ||
                999
              )
              :
              999

        }
      );

    }


    remote.sort(
      (
        a,
        b
      ) =>
        a.order -
        b.order
    );


    if (
      remote.length
    ) {

      flyers =
        remote.map(
          item =>
            item.url
        );

    }

    else {

      flyers =
        (
          templeContent
            .localFlyers ||
          []
        )
        .slice();

    }


    if (
      currentFlyerIndex >=
      flyers.length
    ) {

      currentFlyerIndex =
        0;

    }


    showFlyer(
      false
    );

  }

  catch (
    error
  ) {

    console.error(
      "Flyers:",
      error
    );


    flyers =
      (
        templeContent
          .localFlyers ||
        []
      )
      .slice();


    currentFlyerIndex =
      0;


    showFlyer(
      false
    );

  }

}


/* ==========================================================
   WEEKLY SCHEDULE
========================================================== */

async function loadWeeklySchedule() {

  try {

    const rows =
      await fetchCSV(
        templeContent
          .weeklyScheduleSheetURL
      );


    if (
      rows.length <
      2
    ) {

      throw new Error(
        "WeeklySchedule is empty."
      );

    }


    const headers =
      rows[0]
      .map(
        value =>
          String(
            value ||
            ""
          )
          .trim()
          .toLowerCase()
      );


    const weekdayIndex =
      headers.indexOf(
        "weekday"
      );

    const weekNumberIndex =
      headers.indexOf(
        "weeknumber"
      );

    const programIndex =
      headers.indexOf(
        "program"
      );

    const timeIndex = headers.findIndex(header => ["time", "starttime"].includes(header.replace(/\s+/g, "")));

    const endTimeIndex = headers.findIndex(header => header.replace(/\s+/g, "") === "endtime");

    const activeIndex =
      headers.indexOf(
        "active"
      );

    const startDateIndex =
      headers.indexOf(
        "startdate"
      );

    const endDateIndex =
      headers.indexOf(
        "enddate"
      );


    if (
      weekdayIndex < 0 ||
      programIndex < 0
    ) {

      throw new Error(
        "Required WeeklySchedule columns are missing."
      );

    }


    const loaded =
      [];


    for (
      let i = 1;
      i < rows.length;
      i++
    ) {

      const row =
        rows[i];


      const active =
        activeIndex >= 0
          ?
          String(
            row[
              activeIndex
            ] ||
            "YES"
          )
          .trim()
          .toUpperCase()
          :
          "YES";


      if (
        active !==
        "YES"
      ) {

        continue;

      }


      const weekday =
        String(
          row[
            weekdayIndex
          ] ||
          ""
        )
        .trim()
        .toUpperCase();


      const program =
        String(
          row[
            programIndex
          ] ||
          ""
        )
        .trim();


      if (
        !weekday ||
        !program
      ) {

        continue;

      }


      loaded.push(
        {

          weekday,

          weekNumber:
            weekNumberIndex >= 0
              ?
              String(
                row[
                  weekNumberIndex
                ] ||
                "ALL"
              )
              .trim()
              .toUpperCase()
              :
              "ALL",

          program,

          time:
            timeIndex >= 0
              ?
              String(
                row[
                  timeIndex
                ] ||
                ""
              )
              .trim()
              :
              "",

          endTime:
            endTimeIndex >= 0
              ?
              String(
                row[
                  endTimeIndex
                ] ||
                ""
              )
              .trim()
              :
              "",

          startDate:
            startDateIndex >= 0
              ?
              normalizeDate(
                row[
                  startDateIndex
                ]
              )
              :
              "",

          endDate:
            endDateIndex >= 0
              ?
              normalizeDate(
                row[
                  endDateIndex
                ]
              )
              :
              "",

          rowOrder:
            i

        }
      );

    }


    weeklyScheduleRows =
      loaded;


    weeklyScheduleLoaded =
      true;


    renderTodaySchedule();

    renderTomorrowSchedule();

  }

  catch (
    error
  ) {

    console.error(
      "Weekly Schedule:",
      error
    );


    // Keep the last successful schedule if a refresh fails.

  }

}


/* ==========================================================
   SCHEDULE MATCH
========================================================== */

function scheduleDateMatches(
  row,
  date
) {

  const key =
    dateKey(
      date
    );


  if (
    row.startDate &&
    key <
    row.startDate
  ) {

    return false;

  }


  if (
    row.endDate &&
    key >
    row.endDate
  ) {

    return false;

  }


  return true;
}


function weeklyRowMatchesDay(
  row,
  date
) {

  const weekday =
    getWeekdayName(
      date
    );


  if (
    row.weekday !==
    weekday
  ) {

    return false;

  }


  if (
    weekday !==
    "SATURDAY"
  ) {

    return (
      row.weekNumber ===
        "ALL" ||
      row.weekNumber ===
        ""
    );

  }


  if (
    row.weekNumber ===
      "ALL" ||
    row.weekNumber ===
      ""
  ) {

    return true;

  }


  return (
    Number(
      row.weekNumber
    )
    ===
    getSaturdayNumber(
      date
    )
  );
}


/* ==========================================================
   WEEKLY PROGRAMS
========================================================== */

function getSheetProgramsForDate(
  date
) {

  if (
    !weeklyScheduleLoaded
  ) {

    return null;

  }


  const matching =
    weeklyScheduleRows
      .filter(
        row =>
          weeklyRowMatchesDay(
            row,
            date
          )
          &&
          scheduleDateMatches(
            row,
            date
          )
      );


  const groups =
    new Map();


  matching.forEach(
    row => {

      const key =
        row.program
          .trim()
          .toLowerCase();


      if (
        !groups.has(
          key
        )
      ) {

        groups.set(
          key,
          []
        );

      }


      groups
        .get(
          key
        )
        .push(
          row
        );

    }
  );


  const selected =
    [];


  groups.forEach(
    rows => {

      const temporary =
        rows
        .filter(
          row =>
            row.startDate ||
            row.endDate
        );


      if (
        temporary.length
      ) {

        temporary.sort(
          (
            a,
            b
          ) => {

            const aStart =
              a.startDate ||
              "0000-00-00";

            const bStart =
              b.startDate ||
              "0000-00-00";


            if (
              aStart !==
              bStart
            ) {

              return (
                bStart.localeCompare(
                  aStart
                )
              );

            }


            return (
              b.rowOrder -
              a.rowOrder
            );

          }
        );


        selected.push(
          temporary[0]
        );

      }

      else {

        selected.push(
          rows[0]
        );

      }

    }
  );


  selected.sort(
    (
      a,
      b
    ) =>
      a.rowOrder -
      b.rowOrder
  );


  return selected.map(
    row => ({

      title:
        row.program,

      time:
        row.time,

      endTime:
        row.endTime

    })
  );
}


/* ==========================================================
   FALLBACK PROGRAMS
========================================================== */

function getFallbackRegularPrograms(
  date
) {

  const day =
    date.getDay();


  if (
    day === 6
  ) {

    return (
      (
        templeContent
          .saturdaySchedule ||
        {}
      )[
        getSaturdayNumber(
          date
        )
      ]
      ||
      []
    );

  }


  return (
    (
      templeContent
        .weeklySchedule ||
      {}
    )[
      day
    ]
    ||
    []
  );
}


function getRegularPrograms(
  date
) {

  const sheet =
    getSheetProgramsForDate(
      date
    );


  if (
    sheet !==
    null
  ) {

    return sheet;

  }


  return getFallbackRegularPrograms(
    date
  );
}


/* ==========================================================
   SPECIAL EVENTS
========================================================== */

async function loadSpecialEvents() {

  try {

    const rows =
      await fetchCSV(
        templeContent
          .specialEventsSheetURL
      );


    if (
      rows.length <
      2
    ) {

      specialEvents =
        [];

      return;

    }


    const headers =
      rows[0]
        .map(
          value =>
            String(
              value ||
              ""
            )
            .trim()
            .toLowerCase()
        );


    const dateIndex =
      headers.indexOf(
        "date"
      );

    const eventIndex =
      headers.indexOf(
        "event"
      );

    const programIndex =
      headers.indexOf(
        "program"
      );

    const timeIndex = headers.findIndex(header => ["time", "starttime"].includes(header.replace(/\s+/g, "")));

    const endTimeIndex = headers.findIndex(header => header.replace(/\s+/g, "") === "endtime");

    const activeIndex =
      headers.indexOf(
        "active"
      );


    specialEvents =
      [];


    for (
      let i = 1;
      i < rows.length;
      i++
    ) {

      const row =
        rows[i];


      const active =
        activeIndex >= 0
          ?
          String(
            row[
              activeIndex
            ] ||
            "YES"
          )
          .trim()
          .toUpperCase()
          :
          "YES";


      if (
        active !==
        "YES"
      ) {

        continue;

      }


      const date =
        dateIndex >= 0
          ?
          normalizeDate(
            row[
              dateIndex
            ]
          )
          :
          "";


      if (
        !date
      ) {

        continue;

      }


      specialEvents.push(
        {

          date,

          event:
            eventIndex >= 0
              ?
              String(
                row[
                  eventIndex
                ] ||
                ""
              )
              .trim()
              :
              "",

          program:
            programIndex >= 0
              ?
              String(
                row[
                  programIndex
                ] ||
                ""
              )
              .trim()
              :
              "",

          time:
            timeIndex >= 0
              ?
              String(
                row[
                  timeIndex
                ] ||
                ""
              )
              .trim()
              :
              "",

          endTime: endTimeIndex >= 0 ? String(row[endTimeIndex] || "").trim() : ""

        }
      );

    }


    renderTodaySchedule();

    renderTomorrowSchedule();

  }

  catch (
    error
  ) {

    console.error(
      "Special Events:",
      error
    );

  }

}


/* ==========================================================
   TIME
========================================================== */

function parseTimeToMinutes(value) {
  const text = String(value || "").trim().toUpperCase();
  const match = text.match(/^(\d{1,2})(?::(\d{2})(?::\d{2})?)?\s*(AM|PM)?$/);
  if (!match || (!match[2] && !match[3])) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2] || 0);
  if (minute > 59) return null;
  if (match[3]) {
    if (hour < 1 || hour > 12) return null;
    hour = hour % 12 + (match[3] === "PM" ? 12 : 0);
  } else if (hour > 24 || (hour === 24 && minute !== 0)) {
    return null;
  }
  return hour * 60 + minute;
}

// Read separate end times, or a time range entered in the Time column.
// Missing end times use the same 90-minute estimate as the schedule card.
function getProgramMinutes(startValue, endValue) {
  const time = String(startValue || "").trim();
  const range = time.split(/\s*(?:[-–—]|\bto\b)\s*/i);
  let start = parseTimeToMinutes(range[0]);
  let inlineEnd = range.length === 2 ? parseTimeToMinutes(range[1]) : null;
  // A shared AM/PM suffix is common: "9:30 - 10:30 AM".
  if (range.length === 2) {
    const startSuffix = range[0].match(/(AM|PM)$/i);
    const endSuffix = range[1].match(/(AM|PM)$/i);
    if (!startSuffix && endSuffix && /^\d{1,2}(?::\d{2})?$/.test(range[0])) {
      const candidate = parseTimeToMinutes(range[0] + " " + endSuffix[1]);
      if (candidate !== null && inlineEnd !== null) {
        start = candidate;
        if (start >= inlineEnd) start = (start + 720) % 1440;
      }
    } else if (startSuffix && !endSuffix && /^\d{1,2}(?::\d{2})?$/.test(range[1])) {
      const candidate = parseTimeToMinutes(range[1] + " " + startSuffix[1]);
      if (candidate !== null && start !== null) {
        inlineEnd = candidate;
        if (inlineEnd <= start) inlineEnd = (inlineEnd + 720) % 1440;
      }
    }
  }
  if (start === null || start >= 1440) return null;
  const explicitEnd = parseTimeToMinutes(endValue);
  const knownEnd = explicitEnd === null ? inlineEnd : explicitEnd;
  let end = knownEnd;
  if (end === null || end === start) end = start + 90;
  else if (end < start) end += 1440;
  return { start, end, hasEnd: knownEnd !== null && knownEnd !== start };
}

/* ==========================================================
   PROGRAM STATUS
========================================================== */

function getProgramTimeStatus(start, end) {
  const minutes = getProgramMinutes(start, end);
  if (!minutes) return {current: false, completed: false};
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  return {
    current: nowMinutes >= minutes.start && nowMinutes < minutes.end,
    completed: nowMinutes >= minutes.end
  };
}


/* ==========================================================
   COMBINE SCHEDULE
========================================================== */

// Compare titles independent of case, whitespace and common separators.
function scheduleTitleKey(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\s\-–—:;,.()]+/g, " ")
    .trim();
}

function scheduleTimeKey(value) {
  const minutes = getProgramMinutes(value)?.start ?? null;
  return minutes === null
    ? String(value || "").trim().toUpperCase()
    : String(minutes);
}

function getProgramsForDate(date) {
  const programs = [];
  const eventAliases = [];
  const key = dateKey(date);

  function addProgram(title, time, endTime) {
    const titleKey = scheduleTitleKey(title);
    const timeKey = scheduleTimeKey(time);
    const duplicate = programs.find(program =>
      scheduleTitleKey(program.title) === titleKey &&
      scheduleTimeKey(program.time) === timeKey
    );

    if (!duplicate) {
      const item = { title, time, endTime: endTime || "" };
      programs.push(item);
      return item;
    }
    const existing = getProgramMinutes(duplicate.time, duplicate.endTime);
    const incoming = getProgramMinutes(time, endTime);
    if (incoming?.hasEnd && !existing?.hasEnd) {
      duplicate.endTime = endTime || String(Math.floor((incoming.end % 1440) / 60)).padStart(2, "0") + ":" + String(incoming.end % 60).padStart(2, "0");
    }
    return duplicate;
  }

  // Retain weekly schedule date overrides and end times.
  getRegularPrograms(date).forEach(program =>
    addProgram(program.title, program.time, program.endTime)
  );

  specialEvents
    .filter(event => event.date === key)
    .forEach(event => {
      const title = event.program || event.event || "Special Temple Program";
      const program = addProgram(title, event.time, event.endTime);

      // A ticker may describe this same program as "Event - Program".
      const aliases = [
        title,
        event.event,
        [event.event, event.program].filter(Boolean).join(" ")
      ].map(scheduleTitleKey).filter(Boolean);

      eventAliases.push({
        titles: aliases,
        time: scheduleTimeKey(event.time),
        program
      });
    });

  upcomingEvents
    .filter(event => dateKey(event.date) === key)
    .forEach(event => {
      const titleKey = scheduleTitleKey(event.title);
      const timeKey = scheduleTimeKey(event.time);
      const alias = eventAliases.find(alias =>
        alias.titles.includes(titleKey) &&
        (alias.time === timeKey || !timeKey)
      );
      const duplicate = alias?.program || programs.find(program =>
        scheduleTitleKey(program.title) === titleKey &&
        (scheduleTimeKey(program.time) === timeKey || !timeKey)
      );

      if (!duplicate) {
        addProgram(event.title, event.time, event.endTime);
      } else if (timeKey) {
        addProgram(duplicate.title, event.time, event.endTime);
      }
    });

  programs.sort((a, b) => {
    const aTime = getProgramMinutes(a.time)?.start ?? null;
    const bTime = getProgramMinutes(b.time)?.start ?? null;
    return (aTime === null ? 9999 : aTime) -
      (bTime === null ? 9999 : bTime);
  });

  return programs;
}


/* ==========================================================
   TODAY
========================================================== */

function renderTodaySchedule() {

  if (
    !scheduleList
  ) {

    return;

  }


  const today =
    new Date();


  const programs =
    getProgramsForDate(
      today
    );


  if (
    !programs.length
  ) {

    scheduleList.innerHTML =
      `
        <div class="empty-schedule">
          ${
            escapeHTML(
              templeContent
                .noProgramMessage ||
              "No scheduled programs"
            )
          }
        </div>
      `;

    return;

  }


  scheduleList.innerHTML =
    programs
      .map(
        program => {

          const status =
            getProgramTimeStatus(
              program.time,
              program.endTime
            );


          let className =
            "schedule-item";


          if (
            status.completed
          ) {

            className +=
              " is-completed";

          }

          else if (
            status.current
          ) {

            className +=
              " is-current";

          }


          return `
            <article class="${className}">

              <div class="schedule-time">
                ${escapeHTML(program.time)}
              </div>

              <div class="schedule-separator"></div>

              <div class="schedule-content">

                <div class="schedule-name">
                  ${escapeHTML(program.title)}
                </div>

                ${
                  status.completed
                    ?
                    `
                      <span class="schedule-status">
                        (Completed)
                      </span>
                    `
                    :
                    ""
                }

              </div>

            </article>
          `;

        }
      )
      .join("");

}


/* ==========================================================
   TOMORROW
========================================================== */

function renderTomorrowSchedule() {

  if (
    !tomorrowScheduleList
  ) {

    return;

  }


  const tomorrow =
    new Date();


  tomorrow.setDate(
    tomorrow.getDate() +
    1
  );


  tomorrow.setHours(
    12,
    0,
    0,
    0
  );


  const programs =
    getProgramsForDate(
      tomorrow
    );


  if (
    !programs.length
  ) {

    tomorrowScheduleList.innerHTML =
      `
        <div class="tomorrow-empty">
          No scheduled programs
        </div>
      `;

    return;

  }


  tomorrowScheduleList.innerHTML =
    programs
      .map(
        program =>
          `
            <div class="tomorrow-schedule-item">

              <div class="tomorrow-time">
                ${escapeHTML(program.time)}
              </div>

              <div class="tomorrow-separator"></div>

              <div class="tomorrow-name">
                ${escapeHTML(program.title)}
              </div>

            </div>
          `
      )
      .join("");

}


/* ==========================================================
   UPCOMING EVENTS
========================================================== */

function showUpcomingFallback() {

  if (
    !upcomingEventsText
  ) {

    return;

  }


  upcomingEventsText.textContent =
    (
      templeContent
        .upcomingEventsFallback ||
      []
    )
    .join(
      templeContent.separator
    );
}


async function loadUpcomingEvents() {

  try {

    const rows =
      await fetchCSV(
        templeContent
          .upcomingEventsSheetURL
      );


    if (
      rows.length <
      2
    ) {

      upcomingEvents = [];
      renderTodaySchedule();
      renderTomorrowSchedule();
      showUpcomingFallback();

      return;

    }


    const headers =
      rows[0]
      .map(
        value =>
          String(
            value ||
            ""
          )
          .trim()
          .toLowerCase()
      );


    const dateIndex =
      headers.indexOf(
        "date"
      );

    const eventIndex =
      headers.indexOf(
        "event"
      );

    const timeIndex = headers.findIndex(header => ["time", "starttime"].includes(header.replace(/\s+/g, "")));

    const endTimeIndex = headers.findIndex(header => header.replace(/\s+/g, "") === "endtime");

    const activeIndex =
      headers.indexOf(
        "active"
      );

    const orderIndex =
      headers.indexOf(
        "displayorder"
      );


    const today =
      new Date();


    today.setHours(
      0,
      0,
      0,
      0
    );


    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    const events =
      [];


    for (
      let i = 1;
      i < rows.length;
      i++
    ) {

      const row =
        rows[i];


      const active =
        activeIndex >= 0
          ?
          String(
            row[
              activeIndex
            ] ||
            ""
          )
          .trim()
          .toUpperCase()
          :
          "YES";


      if (
        active !==
        "YES"
      ) {

        continue;

      }


      const normalized =
        dateIndex >= 0
          ?
          normalizeDate(
            row[
              dateIndex
            ]
          )
          :
          "";


      if (
        !normalized
      ) {

        continue;

      }


      const eventDate =
        new Date(
          normalized +
          "T00:00:00"
        );


      if (
        Number.isNaN(eventDate.getTime()) ||
        dateKey(eventDate) !== normalized ||
        eventDate < yesterday
      ) {

        continue;

      }


      const title =
        eventIndex >= 0
          ?
          String(
            row[
              eventIndex
            ] ||
            ""
          )
          .trim()
          :
          "";


      if (
        !title
      ) {

        continue;

      }


      events.push(
        {

          date:
            eventDate,

          title,

          time:
            timeIndex >= 0
              ?
              String(
                row[
                  timeIndex
                ] ||
                ""
              )
              .trim()
              :
              "",

          endTime: endTimeIndex >= 0 ? String(row[endTimeIndex] || "").trim() : "",
          order:
            orderIndex >= 0
              ?
              (
                parseInt(
                  row[
                    orderIndex
                  ],
                  10
                ) ||
                999
              )
              :
              999

        }
      );

    }


    events.sort(
      (
        a,
        b
      ) => {

        if (
          a.order !==
          b.order
        ) {

          return (
            a.order -
            b.order
          );

        }


        return (
          a.date -
          b.date
        );

      }
    );


    // Use the same successfully loaded events for both schedule cards and ticker.
    upcomingEvents = events;
    renderTodaySchedule();
    renderTomorrowSchedule();

    // Keep yesterday for overnight BGM silence, but never show it in the ticker.
    const tickerEvents = events.filter(event => event.date >= today);
    if (
      !tickerEvents.length
    ) {

      showUpcomingFallback();

      return;

    }


    upcomingEventsText.textContent =
      tickerEvents
        .map(
          event => {

            const date =
              event.date
              .toLocaleDateString(
                "en-US",
                {
                  month:
                    "short",

                  day:
                    "numeric"
                }
              );


            return (
              event.time
                ?
                `${date} – ${event.title} (${event.time})`
                :
                `${date} – ${event.title}`
            );

          }
        )
        .join(
          templeContent.separator
        );

  }

  catch (
    error
  ) {

    console.error(
      "Upcoming Events:",
      error
    );


    showUpcomingFallback();

  }

}


/* ==========================================================
   BGM
========================================================== */

function weekdayMatches(
  value,
  date
) {

  const weekday =
    String(
      value ||
      "ALL"
    )
    .trim()
    .toUpperCase();


  if (
    weekday ===
    "ALL"
  ) {

    return true;

  }


  if (
    weekday ===
    getWeekdayName(
      date
    )
  ) {

    return true;

  }


  if (
    date.getDay() ===
      6 &&
    weekday.startsWith(
      "SATURDAY-"
    )
  ) {

    return (
      Number(
        weekday.split(
          "-"
        )[1]
      )
      ===
      getSaturdayNumber(
        date
      )
    );

  }


  return false;
}


/* ==========================================================
   BGM TIME
========================================================== */

function timeWindowMatches(
  startValue,
  endValue,
  date
) {

  const startText =
    String(startValue || "").trim();

  const endText =
    String(endValue || "").trim();

  /*
    For a day-specific SPECIAL/SCHEDULED track, blank Start Time
    and End Time means the track is active for the entire matching day.
  */
  if (!startText && !endText) {
    return true;
  }

  /*
    Start Time only = active from that time until midnight.
    End Time only = active from midnight until that time.
  */
  const start =
    startText
      ? parseTimeToMinutes(startText)
      : 0;

  const end =
    endText
      ? parseTimeToMinutes(endText)
      : 24 * 60;


  if (
    start === null ||
    end === null
  ) {

    return false;

  }


  const now =
    date.getHours() *
    60
    +
    date.getMinutes();


  if (
    start <=
    end
  ) {

    return (
      now >=
        start &&
      now <
        end
    );

  }


  return (
    now >=
      start ||
    now <
      end
  );
}


/* ==========================================================
   BGM MIRROR MAP
========================================================== */

async function loadBGMMirrorMap() {

  try {

    const response =
      await fetch(
        addCacheBuster(
          "music/remote/bgm-map.json"
        ),
        {
          cache: "no-store"
        }
      );

    if (!response.ok) {
      bgmMirrorMap = {};
      return;
    }

    const data =
      await response.json();

    bgmMirrorMap =
      data &&
      data.tracks &&
      typeof data.tracks === "object"
        ? data.tracks
        : {};

  }
  catch (error) {
    bgmMirrorMap = {};
    console.warn("BGM mirror map:", error);
  }
}


/* ==========================================================
   LOAD BGM
========================================================== */

async function loadBGMPlaylist() {

  try {

    await loadBGMMirrorMap();

    const rows =
      await fetchCSV(
        templeContent
          .bgmSheetURL
      );


    if (
      rows.length <
      2
    ) {

      return;

    }


    const headers =
      rows[0]
      .map(
        value =>
          String(
            value ||
            ""
          )
          .trim()
          .toLowerCase()
          .replace(/\s+/g, "")
      );


    const musicIndex =
      headers.indexOf(
        "musicurl"
      );

    const typeIndex =
      headers.indexOf(
        "type"
      );

    const activeIndex =
      headers.indexOf(
        "active"
      );

    const orderIndex =
      headers.indexOf(
        "displayorder"
      );

    const weekdayIndex =
      headers.indexOf(
        "weekday"
      );

    const startIndex =
      headers.indexOf(
        "starttime"
      );

    const endIndex =
      headers.indexOf(
        "endtime"
      );


    if (
      musicIndex <
      0
    ) {

      return;

    }


    const defaults =
      [];

    const specials =
      [];

    const silenceWindows =
      [];


    for (
      let i = 1;
      i < rows.length;
      i++
    ) {

      const row =
        rows[i];


      const active =
        activeIndex >= 0
          ?
          String(
            row[
              activeIndex
            ] ||
            "YES"
          )
          .trim()
          .toUpperCase()
          :
          "YES";


      if (
        active !==
        "YES"
      ) {

        continue;

      }


      const rowType =
        typeIndex >= 0
          ? String(row[typeIndex] || "DEFAULT").trim().toUpperCase()
          : "DEFAULT";


      if (
        rowType === "NO BGM" ||
        rowType === "NOBGM" ||
        rowType === "NO_BGM" ||
        rowType === "MUTE" ||
        rowType === "SILENT"
      ) {

        const silenceStart =
          startIndex >= 0
            ? String(row[startIndex] || "").trim()
            : "";

        const silenceEnd =
          endIndex >= 0
            ? String(row[endIndex] || "").trim()
            : "";

        if (!silenceStart || !silenceEnd) {
          console.warn("NO BGM row ignored: Start Time and End Time are both required.");
          continue;
        }

        silenceWindows.push({
          weekday:
            weekdayIndex >= 0
              ? String(row[weekdayIndex] || "ALL").trim().toUpperCase()
              : "ALL",
          startTime: silenceStart,
          endTime: silenceEnd,
          order:
            orderIndex >= 0
              ? (parseInt(row[orderIndex], 10) || 999)
              : 999
        });

        continue;
      }


      const original =
        String(
          row[
            musicIndex
          ] ||
          ""
        )
        .trim();


      if (
        !original
      ) {

        continue;

      }


      if (isMusicControlURL(original)) continue;

      const audioCandidates =
        getAudioURLCandidates(
          original
        );


      const track =
        {

          originalUrl:
            original,

          candidates:
            audioCandidates,

          candidateIndex:
            0,

          url:
            audioCandidates.length
              ? audioCandidates[0]
              : original,

          order:
            orderIndex >= 0
              ?
              (
                parseInt(
                  row[
                    orderIndex
                  ],
                  10
                ) ||
                999
              )
              :
              999,

          weekday:
            weekdayIndex >= 0
              ?
              String(
                row[
                  weekdayIndex
                ] ||
                "ALL"
              )
              .trim()
              .toUpperCase()
              :
              "ALL",

          startTime:
            startIndex >= 0
              ?
              String(
                row[
                  startIndex
                ] ||
                ""
              )
              .trim()
              :
              "",

          endTime:
            endIndex >= 0
              ?
              String(
                row[
                  endIndex
                ] ||
                ""
              )
              .trim()
              :
              ""

        };


      if (
        (rowType === "SPECIAL" || rowType === "SCHEDULED")
      ) {

        specials.push(
          track
        );

      }

      else {

        defaults.push(
          track
        );

      }

    }


    defaults.sort(
      (
        a,
        b
      ) =>
        a.order -
        b.order
    );


    const specialWindows = {};

    specials.forEach(track => {
      const key = track.weekday || "ALL";
      if (!specialWindows[key]) {
        specialWindows[key] = { startTime: "", endTime: "" };
      }
      if (track.startTime && !specialWindows[key].startTime) {
        specialWindows[key].startTime = track.startTime;
      }
      if (track.endTime && !specialWindows[key].endTime) {
        specialWindows[key].endTime = track.endTime;
      }
    });

    specials.forEach(track => {
      const groupWindow = specialWindows[track.weekday || "ALL"];
      if (!groupWindow) return;
      if (!track.startTime && groupWindow.startTime) {
        track.startTime = groupWindow.startTime;
      }
      if (!track.endTime && groupWindow.endTime) {
        track.endTime = groupWindow.endTime;
      }
    });


    specials.sort(
      (
        a,
        b
      ) =>
        a.order -
        b.order
    );


    defaultBGMPlaylist =
      defaults;


    specialBGMTracks =
      specials;


    noBGMWindows =
      silenceWindows
        .sort((a, b) => a.order - b.order);

    if (getPlaybackSilence() || currentBGMMode === "NO_BGM") {
      evaluateBGMSchedule();
      return;
    }


    if (
      currentBGMMode === "DEFAULT" &&
      defaultBGMPlaylist.length &&
      musicElement
    ) {

      const safeIndex =
        Math.min(
          currentBGMIndex,
          defaultBGMPlaylist.length - 1
        );

      const refreshedTrack =
        defaultBGMPlaylist[safeIndex];

      const preferredURL =
        refreshedTrack &&
        refreshedTrack.candidates &&
        refreshedTrack.candidates.length
          ? new URL(
              refreshedTrack.candidates[0],
              window.location.href
            ).href
          : "";

      const currentURL =
        musicElement.currentSrc ||
        musicElement.src ||
        "";

      if (
        musicElement.error ||
        musicElement.paused ||
        (
          preferredURL &&
          currentURL !== preferredURL
        )
      ) {

        currentBGMPlaylist =
          defaultBGMPlaylist;

        currentBGMIndex =
          safeIndex;

        playCurrentBGMTrack();
        return;
      }
    }


    evaluateBGMSchedule();

  }

  catch (
    error
  ) {

    console.error(
      "BGM Sheet:",
      error
    );

  }

}


/* ==========================================================
   SPECIAL BGM
========================================================== */

function getActiveSpecialPlaylist() {

  const now =
    new Date();


  return specialBGMTracks
    .filter(
      track =>
        weekdayMatches(
          track.weekday,
          now
        )
        &&
        timeWindowMatches(
          track.startTime,
          track.endTime,
          now
        )
    );
}


function makeSpecialSignature(
  playlist
) {

  return playlist
    .map(
      track =>
        [

          track.url,
          track.weekday,
          track.startTime,
          track.endTime

        ]
        .join(
          "~"
        )
    )
    .join(
      "|"
    );
}


/* ==========================================================
   PLAY BGM
========================================================== */

function playCurrentBGMTrack(
  resumeSeconds = 0
) {

  if (
    !musicElement ||
    !currentBGMPlaylist.length || currentBGMMode === "NO_BGM"
  ) {

    return;

  }


  if (
    currentBGMIndex >=
    currentBGMPlaylist.length
  ) {

    currentBGMIndex =
      0;

  }


  const track =
    currentBGMPlaylist[
      currentBGMIndex
    ];


  musicElement.pause();


  if (!Array.isArray(track.candidates) || !track.candidates.length) {
    track.candidates = getAudioURLCandidates(track.originalUrl || track.url);
  }

  if (!track.candidates.length) {
    track.candidates = [track.url];
  }

  if (
    typeof track.candidateIndex !== "number" ||
    track.candidateIndex < 0 ||
    track.candidateIndex >= track.candidates.length
  ) {
    track.candidateIndex = 0;
  }

  track.url = track.candidates[track.candidateIndex];

  musicElement.src =
    track.url;


  musicElement.loop =
    false;


  musicElement.volume =
    Number(
      templeContent
        .bgmVolume
    ) ||
    0.30;


  musicElement.load();


  const start =
    () => {

      if (
        resumeSeconds >
        0
      ) {

        try {

          musicElement.currentTime =
            resumeSeconds;

        }

        catch (
          error
        ) {}

      }


      tryPlayBGM();

    };


  if (
    resumeSeconds >
    0
  ) {

    musicElement
      .addEventListener(
        "loadedmetadata",
        start,
        {
          once:
            true
        }
      );

  }

  else {

    start();

  }

}


/* ==========================================================
   DEFAULT BGM
========================================================== */

function startDefaultBGM(
  resume = false
) {

  if (!defaultBGMPlaylist.length) {
    musicElement.pause();
    musicElement.removeAttribute("src");
    musicElement.load();
    currentBGMPlaylist = [];
    currentBGMMode = "NONE";
    currentSpecialSignature = "";
    showBGMHelp("");
    return;
  }


  currentBGMMode =
    "DEFAULT";


  currentSpecialSignature =
    "";


  currentBGMPlaylist =
    defaultBGMPlaylist;


  if (
    resume
  ) {

    currentBGMIndex =
      Math.min(
        savedDefaultIndex,
        currentBGMPlaylist.length -
        1
      );


    playCurrentBGMTrack(
      savedDefaultTime
    );


    savedDefaultTime =
      0;

  }

  else {

    currentBGMIndex =
      0;


    playCurrentBGMTrack();

  }

}


/* ==========================================================
   SPECIAL BGM START
========================================================== */

function startSpecialBGM(
  playlist
) {

  if (
    !playlist.length
  ) {

    return;

  }


  if (
    currentBGMMode ===
      "DEFAULT" &&
    musicElement
  ) {

    savedDefaultIndex =
      currentBGMIndex;


    savedDefaultTime =
      musicElement.currentTime ||
      0;

  }


  currentBGMMode =
    "SPECIAL";


  currentBGMPlaylist =
    playlist;


  currentBGMIndex =
    0;


  playCurrentBGMTrack();

}


/* ==========================================================
   NO BGM / PUJA SILENCE WINDOW
========================================================== */

function getActiveProgramSilence(now = new Date()) {
  for (const offset of [-1, 0, 1]) {
    const day = new Date(now);
    day.setDate(day.getDate() + offset);
    day.setHours(0, 0, 0, 0);
    for (const program of getProgramsForDate(day)) {
      const minutes = getProgramMinutes(program.time, program.endTime);
      if (!minutes) continue;
      const start = new Date(day);
      start.setMinutes(minutes.start - 5);
      const end = new Date(day);
      end.setMinutes(minutes.end);
      if (now >= start && now < end) {
        return { program: program.title, start, end };
      }
    }
  }
  return null;
}

function isMusicControlURL(value) {
  try {
    const url = new URL(String(value || ""));
    return url.origin === "https://techmrk1-hub.github.io" &&
      url.pathname === "/temple-tv/" && url.searchParams.get("bgm-control") === "v1";
  } catch { return false; }
}

function isValidMusicURL(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !!url.hostname;
  } catch { return false; }
}

function applyRemoteMusicRows(rows) {
  const headers = (rows[0] || []).map(h => String(h || "").trim().toLowerCase().replace(/\s+/g, ""));
  const urlIndex = headers.indexOf("musicurl"), activeIndex = headers.indexOf("active"), typeIndex = headers.indexOf("type");
  if (urlIndex < 0 || activeIndex < 0 || typeIndex < 0) throw Error("Invalid music control sheet headers.");
  const library = new Set(), markers = [];
  for (const row of rows.slice(1)) {
    const url = String(row[urlIndex] || "").trim();
    if (!url) continue;
    if (isMusicControlURL(url)) { markers.push(row); continue; }
    const type = String(row[typeIndex] || "DEFAULT").trim().toUpperCase();
    if (["DEFAULT", "SPECIAL", "SCHEDULED"].includes(type) && isValidMusicURL(url)) library.add(url);
  }
  remoteMusicLibrary = library;
  if (markers.length === 0 && !remoteMusicControlSeen) return;
  remoteMusicControlSeen = true;
  if (markers.length !== 1) {
    remoteMusicControl = { ...remoteMusicControl, paused: true };
    console.warn("Music control row missing or duplicated; keeping playback paused.");
    return;
  }
  const marker = markers[0], url = new URL(marker[urlIndex]), paused = url.searchParams.get("paused"), track = url.searchParams.get("track") || "";
  if (String(marker[activeIndex]).trim().toUpperCase() !== "NO" ||
      String(marker[typeIndex]).trim().toUpperCase() !== "DEFAULT" ||
      !["0", "1"].includes(paused) || track && (!isValidMusicURL(track) || isMusicControlURL(track))) {
    remoteMusicControl = { ...remoteMusicControl, paused: true };
    console.warn("Invalid music control record; keeping playback paused.");
    return;
  }
  remoteMusicControl = { paused: paused === "1", track };
}

async function pollRemoteMusicControl(evaluate = true) {
  if (remoteControlPollBusy) return;
  remoteControlPollBusy = true;
  try {
    applyRemoteMusicRows(await fetchCSV(templeContent.bgmSheetURL));
    if (evaluate) evaluateBGMSchedule();
  } catch (error) {
    // A failed read must not unpause a manually paused TV.
    console.warn("Music control:", error);
  } finally { remoteControlPollBusy = false; }
}

function getPlaybackSilence() {
  return getActiveNoBGMWindow() || remoteMusicControl.paused ||
    (!!remoteMusicControl.track && !remoteMusicLibrary.has(remoteMusicControl.track));
}

function getSelectedMusicTrack() {
  const originalUrl = remoteMusicControl.track;
  if (!originalUrl || !remoteMusicLibrary.has(originalUrl)) return null;
  const candidates = getAudioURLCandidates(originalUrl);
  return { originalUrl, candidates, candidateIndex: 0, url: candidates[0] || originalUrl };
}

function startManualBGM(track, resumeSeconds = 0) {
  if (currentBGMMode === "DEFAULT" && musicElement) {
    savedDefaultIndex = currentBGMIndex;
    savedDefaultTime = musicElement.currentTime || 0;
  }
  currentBGMMode = "MANUAL";
  currentSpecialSignature = "";
  currentBGMPlaylist = [track];
  currentBGMIndex = 0;
  playCurrentBGMTrack(resumeSeconds);
}

function getActiveNoBGMWindow(now = new Date()) {

  const programSilence = getActiveProgramSilence(now);
  if (programSilence) return programSilence;


  return noBGMWindows.find(
    window =>
      weekdayMatches(
        window.weekday,
        now
      )
      &&
      timeWindowMatches(
        window.startTime,
        window.endTime,
        now
      )
  ) || null;
}


function startNoBGM() {

  if (
    currentBGMMode ===
    "NO_BGM"
  ) {
    if (musicElement && !musicElement.paused) musicElement.pause();
    return;
  }


  savedNoBGMState = {
    mode: currentBGMMode,
    index: currentBGMIndex,
    time:
      musicElement
        ? (musicElement.currentTime || 0)
        : 0,
    specialSignature: currentSpecialSignature,
    trackKey: currentBGMPlaylist[currentBGMIndex]?.originalUrl || currentBGMPlaylist[currentBGMIndex]?.url || ""
  };


  currentBGMMode = "NO_BGM";
  if (musicElement) {
    musicElement.autoplay = false;
    musicElement.pause();
  }
}


function resumeAfterNoBGM() {

  const saved =
    savedNoBGMState;

  savedNoBGMState =
    null;


  const manual = getSelectedMusicTrack();
  if (manual) {
    if (saved?.mode === "DEFAULT") {
      savedDefaultIndex = saved.index;
      savedDefaultTime = saved.time;
    }
    startManualBGM(manual, saved?.mode === "MANUAL" && saved.trackKey === manual.originalUrl ? saved.time || 0 : 0);
    return;
  }

  const special =
    getActiveSpecialPlaylist();

  const specialSignature =
    makeSpecialSignature(
      special
    );


  if (
    saved &&
    saved.mode === "SPECIAL" &&
    special.length &&
    saved.specialSignature === specialSignature
  ) {

    currentBGMMode =
      "SPECIAL";

    currentSpecialSignature =
      specialSignature;

    currentBGMPlaylist =
      special;

    const restoredIndex = currentBGMPlaylist.findIndex(track =>
      (track.originalUrl || track.url) === saved.trackKey
    );
    currentBGMIndex = restoredIndex >= 0 ? restoredIndex : 0;
    playCurrentBGMTrack(restoredIndex >= 0 ? saved.time || 0 : 0);

    return;
  }


  if (
    saved &&
    saved.mode === "DEFAULT" &&
    !special.length &&
    defaultBGMPlaylist.length
  ) {

    currentBGMMode =
      "DEFAULT";

    currentSpecialSignature =
      "";

    currentBGMPlaylist =
      defaultBGMPlaylist;

    const restoredIndex = currentBGMPlaylist.findIndex(track =>
      (track.originalUrl || track.url) === saved.trackKey
    );
    currentBGMIndex = restoredIndex >= 0 ? restoredIndex : 0;
    playCurrentBGMTrack(restoredIndex >= 0 ? saved.time || 0 : 0);

    return;
  }


  if (special.length) {
    if (saved?.mode === "DEFAULT") {
      savedDefaultIndex = saved.index;
      savedDefaultTime = saved.time;
    }
    currentSpecialSignature =
      specialSignature;
    startSpecialBGM(
      special
    );
    return;
  }


  if (defaultBGMPlaylist.length) {
    startDefaultBGM(saved?.mode === "SPECIAL" || saved?.mode === "MANUAL");
    return;
  }


  currentBGMMode =
    "NONE";
  currentBGMPlaylist =
    [];
  currentBGMIndex =
    0;
  currentSpecialSignature =
    "";
}


/* ==========================================================
   BGM SCHEDULE
========================================================== */

function evaluateBGMSchedule() {

  const silenceWindow =
    getPlaybackSilence();


  if (silenceWindow) {
    startNoBGM();
    return;
  }


  if (
    currentBGMMode ===
    "NO_BGM"
  ) {
    resumeAfterNoBGM();
    return;
  }


  const manual = getSelectedMusicTrack();
  if (manual) {
    if (currentBGMMode !== "MANUAL" || currentBGMPlaylist[0]?.originalUrl !== manual.originalUrl ||
        (musicElement?.error && currentBGMPlaylist[0]?.candidates?.[0] !== manual.candidates[0])) {
      startManualBGM(manual);
    }
    return;
  }

  const special =
    getActiveSpecialPlaylist();


  if (
    special.length
  ) {

    const signature =
      makeSpecialSignature(
        special
      );


    if (
      currentBGMMode ===
        "SPECIAL"
      &&
      currentSpecialSignature ===
        signature
    ) {

      return;

    }


    currentSpecialSignature =
      signature;


    startSpecialBGM(
      special
    );


    return;

  }


  if (
    currentBGMMode === "SPECIAL" || currentBGMMode === "MANUAL"
  ) {

    startDefaultBGM(
      true
    );


    return;

  }


  if (
    currentBGMMode !==
      "DEFAULT"
    &&
    defaultBGMPlaylist.length
  ) {

    startDefaultBGM();

  }

}


/* ==========================================================
   NEXT BGM
========================================================== */

function playNextBGM() {

  if (
    currentBGMMode === "NO_BGM" || !currentBGMPlaylist.length
  ) {

    return;

  }


  currentBGMIndex =
    (
      currentBGMIndex +
      1
    )
    %
    currentBGMPlaylist.length;


  playCurrentBGMTrack();

}


/* ==========================================================
   AUDIO EVENTS
========================================================== */

if (
  musicElement
) {

  musicElement
    .addEventListener(
      "ended",
      () => {

        const oldMode =
          currentBGMMode;

        const oldSignature =
          currentSpecialSignature;


        evaluateBGMSchedule();


        if (
          oldMode ===
            currentBGMMode
          &&
          oldSignature ===
            currentSpecialSignature
        ) {

          playNextBGM();

        }

      }
    );


  musicElement.addEventListener("error", () => {
    if (currentBGMMode === "NO_BGM") return;

    const track =
      currentBGMPlaylist[
        currentBGMIndex
      ];

    if (
      track &&
      Array.isArray(track.candidates) &&
      track.candidateIndex + 1 < track.candidates.length
    ) {

      track.candidateIndex += 1;
      track.url = track.candidates[track.candidateIndex];

      console.warn(
        "BGM source failed; trying alternate audio URL:",
        track.url
      );

      musicElement.src = track.url;
      musicElement.load();
      tryPlayBGM();
      return;
    }

    console.warn(
      "BGM could not load from any available URL candidate.",
      track ? (track.originalUrl || track.url) : ""
    );

    /* Keep the TV clean: no visible error message on the signage. */
    showBGMHelp("");
  });

  const resumeAudio =
    () => {

      if (
        currentBGMMode !== "NO_BGM" &&
        musicElement.paused &&
        currentBGMPlaylist.length
      ) {

        if (musicElement.error) musicElement.load();
        tryPlayBGM();

      }

    };


  document
    .addEventListener(
      "click",
      resumeAudio
    );


  document
    .addEventListener(
      "keydown",
      resumeAudio
    );


  musicElement.addEventListener("canplay", tryPlayBGM);
  musicElement.addEventListener("loadeddata", tryPlayBGM);

  window.addEventListener("focus", tryPlayBGM);

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) tryPlayBGM();
  });

  scheduleBGMAutoplayRetry();

}


/* ==========================================================
   INITIALIZE
========================================================== */

async function initializeTempleTV() {

  /*
    Clock first.
    Even if Google Sheets fail, the header must work.
  */

  updateClock();


  loadLocalAnnouncements();

  showUpcomingFallback();


  /*
    Schedule first.
  */

  await Promise.allSettled(
    [

      loadWeeklySchedule(),

      loadSpecialEvents(),

      loadUpcomingEvents()

    ]
  );


  renderTodaySchedule();

  renderTomorrowSchedule();


  /*
    Load the saved remote command before starting any music.
  */
  await pollRemoteMusicControl(false);
  /*
    Remaining remote content.
  */

  await Promise.allSettled(
    [

      loadAnnouncements(),

      loadRemoteFlyers(),

      loadBGMPlaylist()

    ]
  );

}


/* ==========================================================
   START
========================================================== */

updateClock();


setInterval(
  updateClock,
  1000
);


initializeTempleTV().finally(() => {
  setInterval(pollRemoteMusicControl, 5000);
});


/* ==========================================================
   FLYER TIMER
   15 SEC FROM announcements.js
========================================================== */

setInterval(
  rotateFlyer,

  (
    Number(
      templeContent
        .flyerDuration
    )
    ||
    15
  )
  *
  1000
);


/* ==========================================================
   BGM CHECK TIMER
========================================================== */

setInterval(
  evaluateBGMSchedule,

  (
    Number(
      templeContent
        .bgmScheduleCheckSeconds
    )
    ||
    15
  )
  *
  1000
);


/* ==========================================================
   REMOTE REFRESH
========================================================== */

const refreshTime =

  Math.max(
    10,
    Number(
      templeContent
        .remoteRefreshSeconds
    )
    ||
    (
      (
        Number(
          templeContent
            .remoteRefreshMinutes
        )
        ||
        5
      )
      *
      60
    )
  )

  *

  1000;


setInterval(
  () => {

    loadAnnouncements();

    loadRemoteFlyers();

    loadWeeklySchedule();

    loadSpecialEvents();

    loadUpcomingEvents();

    loadBGMPlaylist();

  },

  refreshTime
);


/* ==========================================================
   SCHEDULE STATUS REFRESH
========================================================== */

setInterval(
  () => {

    renderTodaySchedule();

    renderTomorrowSchedule();

  },

  60 *
  1000
);
