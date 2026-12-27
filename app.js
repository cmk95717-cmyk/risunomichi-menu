// Apps Script をWebアプリとしてデプロイしたURLをここに貼る
const GAS_API_URL = "https://script.google.com/macros/s/AKfycby21KWzbOuluj3rqfOK4NpW5FmUj-0H4O6skzs6EyBwBirsj80jedYW1W8shofqx4kTcQ/exec";

// カテゴリタブのグループ定義（大カテゴリ名で振り分け）
const TAB_GROUPS = [
  { label: "すべて", categories: null },
  { label: "ビール・サワー", categories: ["ビール", "ハイボール", "サワー"] },
  { label: "カクテル・酒", categories: ["カクテル", "酒", "わりもの"] },
  { label: "ホッピー・ソフト", categories: ["ホッピー", "梅酒", "ソフトドリンク"] },
  { label: "お食事", categories: ["お食事"] },
  { label: "ウイスキー", categories: ["ウィスキー", "スコッチ"] },
];

let allItems = [];
let pageSettings = [];
let activeTab = TAB_GROUPS[0];
let query = "";

const $ = (id) => document.getElementById(id);
const clean = (v) => {
  const s = String(v ?? "").trim();
  return s === "-" ? "" : s;
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function priceLabel(item) {
  const text = clean(item.priceText);
  if (text) return text;
  const n = Number(String(item.price).replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) && n > 0 ? "¥" + n.toLocaleString("ja-JP") + "-" : "";
}

async function loadMenu() {
  $("loading").hidden = false;
  $("error").hidden = true;
  $("empty").hidden = true;
  $("sections").innerHTML = "";
  try {
    // GAS未設定の間は同梱の data.json（スナップショット）を表示する
    const url = GAS_API_URL.startsWith("http") ? GAS_API_URL : "data.json";
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    allItems = (data.items || []).filter((i) => clean(i.name));
    pageSettings = data.pages || [];
    renderTabs();
    render();
  } catch (e) {
    console.error(e);
    $("error").hidden = false;
  } finally {
    $("loading").hidden = true;
  }
}

function renderTabs() {
  const present = new Set(allItems.map((i) => clean(i.category)));
  const tabs = TAB_GROUPS.filter(
    (t) => !t.categories || t.categories.some((c) => present.has(c))
  );
  $("tabs").innerHTML = tabs
    .map((t, i) =>
      `<button type="button" class="tab${t === activeTab ? " active" : ""}" data-i="${i}">${esc(t.label)}</button>`)
    .join("");
  $("tabs").querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeTab = tabs[Number(btn.dataset.i)];
      renderTabs();
      render();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });
}

function visibleItems() {
  return allItems.filter((i) => {
    if (activeTab.categories && !activeTab.categories.includes(clean(i.category))) return false;
    if (!query) return true;
    const hay = [i.name, i.note, i.category, i.subcategory].map(clean).join(" ");
    return hay.toLowerCase().includes(query.toLowerCase());
  });
}

// 同一商品（同じページ・カテゴリ・小カテゴリ・商品名）の区分違いを1行にまとめる
function groupItems(items) {
  const map = new Map();
  for (const i of items) {
    const key = [i.page, i.category, i.subcategory, i.name].join("|");
    if (!map.has(key)) map.set(key, { ...i, variants: [] });
    map.get(key).variants.push({ label: clean(i.variant), price: priceLabel(i) });
  }
  return [...map.values()];
}

function render() {
  const items = visibleItems();
  $("empty").hidden = items.length > 0;

  // ページ番号 → 大カテゴリ → 小カテゴリ の順にセクション化（シートの並び順を維持）
  const sections = [];
  const byKey = new Map();
  for (const i of items) {
    const key = clean(i.page) + "|" + clean(i.category);
    if (!byKey.has(key)) {
      const s = { page: clean(i.page), category: clean(i.category), subs: new Map() };
      byKey.set(key, s);
      sections.push(s);
    }
    const s = byKey.get(key);
    const sub = clean(i.subcategory);
    if (!s.subs.has(sub)) s.subs.set(sub, []);
    s.subs.get(sub).push(i);
  }

  $("sections").innerHTML = sections.map((s) => {
    const setting = pageSettings.find((p) => String(p.page) === s.page.replace(/[^0-9]/g, ""));
    const label = setting && clean(setting.pageLabel)
      ? `<span class="page-label">${esc(clean(setting.pageLabel))}</span>` : "";
    const subs = [...s.subs.entries()].map(([sub, rows]) => `
      <div class="subsection">
        ${sub ? `<h3>${esc(sub)}</h3>` : ""}
        ${groupItems(rows).map((g) => `
          <div class="item">
            <div class="item-main">
              <span class="item-name">${esc(clean(g.name))}</span>
              ${clean(g.note) ? `<span class="item-note">${esc(clean(g.note))}</span>` : ""}
            </div>
            <div class="item-variants">
              ${g.variants.map((v) => `
                <span class="variant">
                  ${v.label ? `<span class="variant-label">${esc(v.label)}</span>` : ""}
                  <span class="price">${esc(v.price)}</span>
                </span>`).join("")}
            </div>
          </div>`).join("")}
      </div>`).join("");
    return `<section class="section"><h2>${esc(s.category)}${label}</h2>${subs}</section>`;
  }).join("");

  renderFooter(items);
}

function renderFooter(items) {
  const pageNums = new Set(items.map((i) => clean(i.page).replace(/[^0-9]/g, "")));
  const notes = [];
  let version = "";
  for (const p of pageSettings) {
    if (clean(p.version)) version = clean(p.version);
    if (!pageNums.has(String(p.page))) continue;
    for (const n of clean(p.footer).split(" / ")) {
      const t = n.trim();
      if (t && !notes.includes(t)) notes.push(t);
    }
  }
  $("footer-notes").innerHTML = notes.map((n) => `<p>${esc(n)}</p>`).join("");
  $("version").textContent = version ? `メニュー ${version}` : "";
}

$("search").addEventListener("input", (e) => {
  query = e.target.value.trim();
  render();
});
$("retry").addEventListener("click", loadMenu);
loadMenu();
