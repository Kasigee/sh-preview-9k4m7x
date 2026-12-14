// Shared presentation for the desktop report and the phone summary.
// The dial counts results. It never converts the panel into a health score.
const groups = [
  ["optimal", "in range"],
  ["watch", "to watch"],
  ["attention", "to discuss"],
  ["critical", "prompt review"],
];

export function resultDial(counts) {
  const total = counts.total;
  if (!Number.isSafeInteger(total) || total < 1) return "";
  const ticks = [];
  // Separate adjacent results, including in the all-optimal and one-test cases.
  // Narrow panels have room for a small calibration scale inside the count ring.
  let i = 0;
  const step = 360 / total;
  const gap = Math.min(2.4, step * 0.24);
  for (const status of [...groups.map(([key]) => key), "unknown"]) {
    const n = status === "unknown" ? total - i : counts[status];
    for (let j = 0; j < n && i < total; j++, i++) {
      ticks.push(`<circle data-status="${status}" cx="100" cy="100" r="90" pathLength="360" stroke-dasharray="${step - gap} ${360 - step + gap}" transform="rotate(${step * i - 90 + gap / 2} 100 100)"/>`);
    }
  }
  return `<svg viewBox="0 0 200 200" aria-hidden="true" focusable="false">
    <circle class="dial-scale" cx="100" cy="100" r="74" pathLength="360" stroke-dasharray="0.8 3.2"/>
    ${ticks.join("")}
  </svg><span class="dial-count">${total}</span><span class="dial-label">${total === 1 ? "result" : "results"}</span>`;
}

export function paintOverview(card, counts, headline, reportDate) {
  const heading = card.querySelector(".cg-hero-headline");
  const first = headline.indexOf(". ");
  const [lead, detail] = first === -1 ? [headline] : [headline.slice(0, first + 1), headline.slice(first + 2)];
  heading.textContent = lead;
  if (detail) {
    const line = document.createElement("span");
    line.textContent = " " + detail;
    heading.append(line);
  }
  const kicker = card.querySelector(".cg-hero-kicker");
  kicker.textContent = reportDate || "Panel summary";
  const dial = card.querySelector(".result-dial");
  dial.innerHTML = resultDial(counts);
  dial.hidden = !counts.total;
  const buttons = groups.filter(([status]) => counts[status]).map(([status, label]) => {
    const target = status === "optimal" ? "optimal" : "status-" + status;
    return `<button type="button" class="tally tally-btn cg-hero-pill" data-status="${status}" data-tally-filter="${target}"><span class="cg-pill-dot" aria-hidden="true"></span><b>${counts[status]}</b> ${label}</button>`;
  });
  card.querySelector(".cg-hero-pills").innerHTML = buttons.join("");
}

// "Review" groups all non-optimal findings. A number in the dial legend
// opens precisely that severity, with an explicit way back to all results.
export function matchesFilter(filter, severity, changed, inReview) {
  if (filter === "all") return true;
  if (filter === "attention") return inReview;
  if (filter === "changed") return changed;
  return filter === "optimal" ? severity === "optimal" : filter === "status-" + severity;
}

export function statusFilterLabel(filter) {
  const group = groups.find(([key]) => filter === "status-" + key);
  return group ? group[1].at(0).toUpperCase() + group[1].slice(1) : "";
}

export function syncProfilePicker(list, personal) {
  const picker = list.closest(".profile-picker");
  picker.querySelector(".profile-kind").hidden = personal;
  picker.querySelector(".profile-name").textContent =
    list.querySelector('[aria-pressed="true"]')?.textContent.trim() || "Choose a panel";
}

// Native disclosure preserves button semantics, keyboard access and the lock flow.
export function bindProfilePicker(list, onChoose) {
  const picker = list.closest(".profile-picker");
  const close = () => {
    picker.open = false;
    picker.querySelector("summary").focus({ preventScroll: true });
  };
  list.addEventListener("click", (event) => {
    const chip = event.target.closest("button[data-persona]");
    if (!chip) return;
    close();
    onChoose(chip.dataset.persona);
  });
  picker.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && picker.open) {
      event.stopPropagation();
      close();
    }
  });
  for (const type of ["pointerdown", "focusin"]) {
    document.addEventListener(type, (event) => {
      if (picker.open && !picker.contains(event.target)) picker.open = false;
    });
  }
}

// Anatomical context for the 3D viewer is distinct from the system used to
// mine evidence. Keep the source metadata, ranges and clinical text intact.
const atlasLabels = {
  "UBERON:0004537": ["Blood vessels", "blood vessels"],
  "UBERON:0000948": ["Heart", "the heart"],
  "UBERON:0001264": ["Pancreas", "the pancreas"],
  "UBERON:0002106": ["Spleen", "the spleen"],
  "UBERON:0002509": ["Lymph nodes", "lymph nodes"],
  "UBERON:0002113": ["Kidneys", "both kidneys"],
  "UBERON:0002107": ["Liver", "the liver"],
  "UBERON:0001898": ["Hypothalamus", "the hypothalamus"],
  "UBERON:0000383": ["Skeletal muscles", "skeletal muscles"],
  "UBERON:0004288": ["Skeleton", "the skeleton"],
  "UBERON:0002108": ["Small intestine", "the small intestine"],
};

const hormoneSources = {
  TSH: "Anterior pituitary",
  FREE_T4: "Thyroid gland",
  CORTISOL_AM: "Adrenal cortex",
};

export function markerAnatomy(meta, base = "../") {
  const source = hormoneSources[meta.code];
  const renal = ["EGFR", "CREATININE", "CYSTATIN_C"].includes(meta.code);
  const id = source ? "UBERON:0001898" : renal ? "UBERON:0002113" : meta.uberon_id;
  const [label, phrase] = atlasLabels[id] || ["Related anatomy", "this system"];
  const sys = source ? "SYS:NERVOUS" : id === "UBERON:0004537" ? "SYS:CARDIOVASCULAR" : meta.organ_system_id;
  const href = base + "?" + new URLSearchParams({ sys: sys || "", struct: id || "" });
  const note = source ? "The atlas shows the hypothalamus, which helps regulate this hormone. The gland that produces it has no separate model here." : "";
  return { id, label, phrase, source, note, href };
}
