// ---------------------------------------------------------------------------
// XSS himoyasi
// ---------------------------------------------------------------------------
// Ilova ma'lumotlarni innerHTML orqali chizadi. Nomlar (Hudud, Mijoz,
// Mahsulot, Kassa ...) foydalanuvchilar tomonidan kiritiladi, shuning uchun
// ular HTML sifatida talqin qilinmasligi kerak - aks holda nomga
// <img src=x onerror=...> yozgan xodimning kodi boshqa hamma, jumladan
// adminning brauzerida ishga tushadi.
//
// Shuning uchun barcha shablonlar html`` tegi bilan yoziladi: ${...} ichidagi
// har bir qiymat avtomatik ekranlanadi. Ataylab HTML joylash kerak bo'lsa
// (SVG ikonka, ichma-ich yig'ilgan shablon) - raw(...) bilan o'raladi.

function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Ekranlanmasligi kerak bo'lgan, ishonchli HTML bo'lagini belgilaydi.
class RawHtml {
  constructor(value) {
    this.value = value === null || value === undefined ? '' : String(value);
  }
  toString() {
    return this.value;
  }
}

function raw(value) {
  return value instanceof RawHtml ? value : new RawHtml(value);
}

function interpolate(value) {
  if (value instanceof RawHtml) return value.value;
  if (Array.isArray(value)) return value.map(interpolate).join('');
  return escapeHtml(value);
}

// Avtomatik ekranlovchi shablon tegi: html`<span>${name}</span>`
//
// Natija RawHtml sifatida qaytariladi, oddiy satr emas. Shu tufayli ichma-ich
// yozilgan shablonlar (masalan `${shart ? html`<div>...</div>` : ''}`) tashqi
// shablon tomonidan qayta ekranlanmaydi - toString() esa innerHTML'ga
// berilganda ham, satr bilan qo'shilganda ham, join('') da ham avtomatik
// ishlaydi.
function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i += 1) {
    out += interpolate(values[i]) + strings[i + 1];
  }
  return new RawHtml(out);
}

const appEl = document.getElementById('app');
const loginOverlay = document.getElementById('login-overlay');
const loginForm = document.getElementById('login-form');
const loginInput = document.getElementById('login');
const passwordInput = document.getElementById('password');
const passwordToggle = document.getElementById('password-toggle');
const loginErrorEl = document.getElementById('login-error');
const loginSubmitButton = document.getElementById('login-submit');
const registerForm = document.getElementById('register-form');
const registerCompanyInput = document.getElementById('register-company');
const registerCurrencySelect = document.getElementById('register-currency');
const registerNameInput = document.getElementById('register-name');
const registerLoginInput = document.getElementById('register-login');
const registerPasswordInput = document.getElementById('register-password');
const registerPasswordToggle = document.getElementById('register-password-toggle');
const registerSubmitButton = document.getElementById('register-submit');
const authEyebrowEl = document.getElementById('auth-eyebrow');
const authSubtitleEl = document.getElementById('auth-subtitle');
const authSwitchEl = document.getElementById('auth-switch');
const authSwitchTextEl = document.getElementById('auth-switch-text');
const authSwitchButton = document.getElementById('auth-switch-btn');
const navItems = document.querySelectorAll('.nav-item');
const viewPanels = document.querySelectorAll('.view-panel');
const refreshBtns = document.querySelectorAll('.refresh-btn');
const currentUserNameEl = document.getElementById('current-user-name');
const userAvatarEl = document.getElementById('user-avatar');
const logoutButton = document.getElementById('logout-btn');
const menuToggle = document.getElementById('menu-toggle');
const sidebar = document.getElementById('sidebar');
const sidebarOverlay = document.getElementById('sidebar-overlay');
const mobileBreakpoint = window.matchMedia('(max-width: 900px)');
const userAvatarButton = document.getElementById('user-avatar-btn');
const profileDropdown = document.getElementById('profile-dropdown');
const profileDetailsEl = document.getElementById('profile-details');
const profileAccountsEl = document.getElementById('profile-accounts');
const profileAccountsListEl = document.getElementById('profile-accounts-list');
const addAccountButton = document.getElementById('add-account-btn');
const addAccountCancelButton = document.getElementById('add-account-cancel');

const regionBalancesListEl = document.getElementById('region-balances-list');
const regionBalancesEmptyEl = document.getElementById('region-balances-empty');

const counterpartyBalancesListEl = document.getElementById('counterparty-balances-list');
const counterpartyBalancesEmptyEl = document.getElementById('counterparty-balances-empty');

const companyDebtsListEl = document.getElementById('company-debts-list');
const companyDebtsEmptyEl = document.getElementById('company-debts-empty');
const branchDebtsListEl = document.getElementById('branch-debts-list');
const branchDebtsEmptyEl = document.getElementById('branch-debts-empty');
const regionDebtsListEl = document.getElementById('region-debts-list');
const regionDebtsEmptyEl = document.getElementById('region-debts-empty');

const regionCashflowListEl = document.getElementById('region-cashflow-list');
const regionCashflowEmptyEl = document.getElementById('region-cashflow-empty');

const regionKassaReconciliationEl = document.getElementById('region-kassa-reconciliation');
const regionKassaReconciliationEmptyEl = document.getElementById('region-kassa-reconciliation-empty');

const productStockListEl = document.getElementById('product-stock-list');
const productStockEmptyEl = document.getElementById('product-stock-empty');

const livestockBatchesReportListEl = document.getElementById('livestock-batches-report-list');
const livestockBatchesReportEmptyEl = document.getElementById('livestock-batches-report-empty');


const financialBalanceAktivEl = document.getElementById('financial-balance-aktiv');
const financialBalancePassivEl = document.getElementById('financial-balance-passiv');
const financialBalanceEmptyEl = document.getElementById('financial-balance-empty');
const financialBalanceAktivUsdEl = document.getElementById('financial-balance-aktiv-usd');
const financialBalancePassivUsdEl = document.getElementById('financial-balance-passiv-usd');
const financialBalanceDiffEl = document.getElementById('financial-balance-diff');
const financialBalanceCompanyFilterEl = document.getElementById('financial-balance-company-filter');
const financialBalanceBranchFilterEl = document.getElementById('financial-balance-branch-filter');
const financialBalanceRegionFilterEl = document.getElementById('financial-balance-region-filter');
const financialBalanceDateFilterEl = document.getElementById('financial-balance-date-filter');
const financialBalanceContentEl = document.getElementById('financial-balance-content');
const financialBalanceSelectCompanyHintEl = document.getElementById('financial-balance-select-company-hint');
const reportsSubtabsEl = document.getElementById('reports-subtabs');
const reportsBalancePanelEl = document.getElementById('reports-balance-panel');
const reportsCashflowPanelEl = document.getElementById('reports-cashflow-panel');
const reportsOtherPanelEl = document.getElementById('reports-other-panel');
const reportsLivestockPanelEl = document.getElementById('reports-livestock-panel');
const reportsBreedingPanelEl = document.getElementById('reports-breeding-panel');
const reportsAnimalsPanelEl = document.getElementById('reports-animals-panel');
const reportsPedigreePanelEl = document.getElementById('reports-pedigree-panel');
const reportsProductLedgerPanelEl = document.getElementById('reports-product-ledger-panel');
const reportsCashLedgerPanelEl = document.getElementById('reports-cash-ledger-panel');

const productLedgerProductFilterEl = document.getElementById('product-ledger-product-filter');
const productLedgerWarehouseFilterEl = document.getElementById('product-ledger-warehouse-filter');
const productLedgerFromFilterEl = document.getElementById('product-ledger-from-filter');
const productLedgerToFilterEl = document.getElementById('product-ledger-to-filter');
const productLedgerSelectProductHintEl = document.getElementById('product-ledger-select-product-hint');
const productLedgerContentEl = document.getElementById('product-ledger-content');
const productLedgerTitleEl = document.getElementById('product-ledger-title');
const productLedgerTableBodyEl = document.getElementById('product-ledger-table-body');
const productLedgerEmptyEl = document.getElementById('product-ledger-empty');

const cashLedgerCashRegisterFilterEl = document.getElementById('cash-ledger-cash-register-filter');
const cashLedgerRegionFilterEl = document.getElementById('cash-ledger-region-filter');
const cashLedgerFromFilterEl = document.getElementById('cash-ledger-from-filter');
const cashLedgerToFilterEl = document.getElementById('cash-ledger-to-filter');
const cashLedgerSelectCashRegisterHintEl = document.getElementById('cash-ledger-select-cash-register-hint');
const cashLedgerContentEl = document.getElementById('cash-ledger-content');
const cashLedgerTitleEl = document.getElementById('cash-ledger-title');
const cashLedgerTableBodyEl = document.getElementById('cash-ledger-table-body');
const cashLedgerEmptyEl = document.getElementById('cash-ledger-empty');

const cashflowCompanyFilterEl = document.getElementById('cashflow-company-filter');
const cashflowBranchFilterEl = document.getElementById('cashflow-branch-filter');
const cashflowRegionFilterEl = document.getElementById('cashflow-region-filter');
const cashflowFromFilterEl = document.getElementById('cashflow-from-filter');
const cashflowToFilterEl = document.getElementById('cashflow-to-filter');
const cashflowGranularityFilterEl = document.getElementById('cashflow-granularity-filter');
const cashflowCurrencyFieldEl = document.getElementById('cashflow-currency-field');
const cashflowCurrencyFilterEl = document.getElementById('cashflow-currency-filter');
const cashflowSelectCompanyHintEl = document.getElementById('cashflow-select-company-hint');
const cashflowContentEl = document.getElementById('cashflow-content');
const cashflowChartEl = document.getElementById('cashflow-chart');
const cashflowTableListEl = document.getElementById('cashflow-table-list');
const cashflowEmptyEl = document.getElementById('cashflow-empty');

const topbarRatesEl = document.getElementById('topbar-rates');

// "Boshlang'ich holat" hujjat turlari Sozlamalar bo'limida joylashgan bo'lsa
// ham, xuddi shu switchDocType/loadDocList mexanizmidan foydalanadi - shu
// sababli hujjat ro'yxati/panel elementlari activeDocType turiga qarab
// Hujjatlar yoki Sozlamalar konteynerlari orasida almashtiriladi (pastda,
// switchDocType ichida).
const docSubtabsElMain = document.getElementById('doc-subtabs');
const docPanelTitleElMain = document.getElementById('doc-panel-title');
const docAddBtnMain = document.getElementById('doc-add-btn');
const docListElMain = document.getElementById('doc-list');
const docEmptyElMain = document.getElementById('doc-empty');

const docSubtabsElSettings = document.getElementById('settings-doc-subtabs');
const docPanelTitleElSettings = document.getElementById('settings-doc-panel-title');
const docAddBtnSettings = document.getElementById('settings-doc-add-btn');
const docListElSettings = document.getElementById('settings-doc-list');
const docEmptyElSettings = document.getElementById('settings-doc-empty');

// Hujjatlar va Sozlamalar (Boshlang'ich holat) ro'yxatlarining har biri o'z
// filtr panelига ega (Kompaniya/Filial/Hudud/[Ombor]/Kontragent) - docListEl
// kabi bular ham switchDocType ichida "joriy" ko'rsatkichga almashtiriladi,
// lekin select'larning o'zi (variantlar ro'yxati) ikkalasida ham bir vaqtda
// to'ldiriladi (pastda, ensureDocFiltersLoaded).
const docFilterToggleBtnMain = document.getElementById('doc-filter-toggle-btn');
const docFiltersElMain = document.getElementById('doc-filters');
const docFilterCompanyFieldElMain = document.getElementById('doc-filter-company-field');
const docFilterCompanyElMain = document.getElementById('doc-filter-company');
const docFilterBranchElMain = document.getElementById('doc-filter-branch');
const docFilterRegionElMain = document.getElementById('doc-filter-region');
const docFilterWarehouseElMain = document.getElementById('doc-filter-warehouse');
const docFilterCounterpartyFieldElMain = document.getElementById('doc-filter-counterparty-field');
const docFilterCounterpartyElMain = document.getElementById('doc-filter-counterparty');
const docFilterResetBtnMain = document.getElementById('doc-filter-reset-btn');

const docFilterToggleBtnSettings = document.getElementById('settings-doc-filter-toggle-btn');
const docFiltersElSettings = document.getElementById('settings-doc-filters');
const docFilterCompanyFieldElSettings = document.getElementById('settings-doc-filter-company-field');
const docFilterCompanyElSettings = document.getElementById('settings-doc-filter-company');
const docFilterBranchElSettings = document.getElementById('settings-doc-filter-branch');
const docFilterRegionElSettings = document.getElementById('settings-doc-filter-region');
const docFilterCounterpartyFieldElSettings = document.getElementById('settings-doc-filter-counterparty-field');
const docFilterCounterpartyElSettings = document.getElementById('settings-doc-filter-counterparty');
const docFilterResetBtnSettings = document.getElementById('settings-doc-filter-reset-btn');

// "Joriy" (hozir ko'rinib turgan panelga tegishli) ko'rsatkichlar - switchDocType
// ichida Main/Settings orasida almashtiriladi. Sozlamalar panelida Ombor
// maydoni yo'q, shuning uchun docFilterWarehouseEl useSettings bo'lsa null bo'ladi.
let docFilterCompanyEl = docFilterCompanyElMain;
let docFilterBranchEl = docFilterBranchElMain;
let docFilterRegionEl = docFilterRegionElMain;
let docFilterWarehouseEl = docFilterWarehouseElMain;
let docFilterCounterpartyFieldEl = docFilterCounterpartyFieldElMain;
let docFilterCounterpartyEl = docFilterCounterpartyElMain;

const OPENING_DOC_TYPES = new Set([
  'opening-balance',
  'opening-debt',
  'investor-opening-balance',
  'fixed-asset-opening-balance',
]);

let docSubtabsEl = docSubtabsElMain;
let docPanelTitleEl = docPanelTitleElMain;
let docAddBtn = docAddBtnMain;
let docListEl = docListElMain;
let docEmptyEl = docEmptyElMain;

const dataSubtabsEl = document.getElementById('data-subtabs');
const dataPanelTitleEl = document.getElementById('data-panel-title');
const dataAddBtn = document.getElementById('data-add-btn');
const dataModalOverlay = document.getElementById('data-modal-overlay');
const dataModalTitleEl = document.getElementById('data-modal-title');
const dataModalCloseBtn = document.getElementById('data-modal-close');
const dataFormEl = document.getElementById('data-form');
const dataFormFieldsEl = document.getElementById('data-form-fields');
const dataFormErrorEl = document.getElementById('data-form-error');
const dataFormCancelBtn = document.getElementById('data-form-cancel');
const dataListEl = document.getElementById('data-list');
const dataEmptyEl = document.getElementById('data-empty');
const dataModalDialogEl = dataModalOverlay?.querySelector('.modal-dialog');
const dataShowPassiveLabelEl = document.getElementById('data-show-passive-label');
const dataShowPassiveToggleEl = document.getElementById('data-show-passive-toggle');

const inlineCreateModalOverlay = document.getElementById('inline-create-modal-overlay');
const inlineCreateModalTitleEl = document.getElementById('inline-create-modal-title');
const inlineCreateModalCloseBtn = document.getElementById('inline-create-modal-close');
const inlineCreateFormEl = document.getElementById('inline-create-form');
const inlineCreateFormFieldsEl = document.getElementById('inline-create-form-fields');
const inlineCreateFormErrorEl = document.getElementById('inline-create-form-error');
const inlineCreateFormCancelBtn = document.getElementById('inline-create-form-cancel');

const confirmModalOverlay = document.getElementById('confirm-modal-overlay');
const confirmModalMessageEl = document.getElementById('confirm-modal-message');
const confirmModalOkBtn = document.getElementById('confirm-modal-ok');
const confirmModalCancelBtn = document.getElementById('confirm-modal-cancel');
const confirmModalCloseBtn = document.getElementById('confirm-modal-close');

const balanceStatementModalOverlay = document.getElementById('balance-statement-modal-overlay');
const balanceStatementModalCloseBtn = document.getElementById('balance-statement-modal-close');
const balanceStatementCloseBtn = document.getElementById('balance-statement-close-btn');
const balanceStatementPrintBtn = document.getElementById('balance-statement-print-btn');
const balanceStatementCompanyEl = document.getElementById('balance-statement-company');
const balanceStatementDateEl = document.getElementById('balance-statement-date');
const balanceStatementNameEl = document.getElementById('balance-statement-name');
const balanceStatementTypeEl = document.getElementById('balance-statement-type');
const balanceStatementRowsEl = document.getElementById('balance-statement-rows');

const dateFormatter = new Intl.DateTimeFormat('uz-UZ', { day: '2-digit', month: '2-digit', year: 'numeric' });
// Intl.NumberFormat('uz-UZ') falls back to comma-grouping in some browsers'
// ICU data, so the thousands separator is built manually here instead to
// guarantee "500 000" style grouping everywhere.
const amountFormatter = {
  format(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return String(value);
    const sign = num < 0 ? '-' : '';
    const rounded = Math.round(Math.abs(num) * 100) / 100;
    const [intPart, fracPart] = rounded.toString().split('.');
    const groupedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return sign + groupedInt + (fracPart ? '.' + fracPart : '');
  },
};

function todayDateInputValue() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

// "Summa" maydonlarida foydalanuvchi yozayotganda ham "500 000" ko'rinishida
// bo'shliq bilan guruhlangan holda ko'rsatish uchun - qiymat serverga
// yuborishdan oldin parseAmountInputValue bilan tozalanadi.
function formatAmountInputValue(rawValue) {
  const cleaned = String(rawValue ?? '')
    .replace(/[^\d.,]/g, '')
    .replace(',', '.');
  const dotIndex = cleaned.indexOf('.');
  const intPart = (dotIndex === -1 ? cleaned : cleaned.slice(0, dotIndex)).replace(/^0+(?=\d)/, '');
  const fracPart = dotIndex === -1 ? null : cleaned.slice(dotIndex + 1).replace(/\./g, '');
  const groupedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return fracPart === null ? groupedInt : `${groupedInt}.${fracPart}`;
}

function parseAmountInputValue(displayValue) {
  return String(displayValue ?? '')
    .replace(/\s/g, '')
    .replace(',', '.');
}

// "Foyda taqsimoti"dagi summalar manfiy ham bo'ladi (zarar), shuning uchun
// u yerda setupAmountInput() ishlatilmaydi - uning maskasi minus belgisini
// o'chirib yuboradi. parseAmountInputValue minusni o'zi saqlab qoladi, faqat
// "−" (U+2212, amountFormatter chiqaradigan belgi emas, lekin foydalanuvchi
// nusxa ko'chirishi mumkin) oddiy defisga keltiriladi.
function parseSignedAmountInput(value) {
  const text = String(value ?? '')
    .replace(/−/g, '-')
    .trim();
  if (!text) return 0;
  return Number(parseAmountInputValue(text)) || 0;
}

// Bo'sh katakni "0" bilan to'ldirib yubormaslik uchun nol - bo'sh satr.
function formatSignedAmountInput(value) {
  return value ? amountFormatter.format(value) : '';
}

function setupAmountInput(inputEl, initialValue) {
  if (!inputEl) return;
  inputEl.value = initialValue === '' || initialValue == null ? '' : formatAmountInputValue(String(initialValue));
  inputEl.addEventListener('input', () => {
    const cursorFromEnd = inputEl.value.length - inputEl.selectionStart;
    inputEl.value = formatAmountInputValue(inputEl.value);
    const newPos = Math.max(0, inputEl.value.length - cursorFromEnd);
    inputEl.setSelectionRange(newPos, newPos);
  });
}

// Ikonkalar - ishonchli, o'zimiz yozgan SVG kodi. Pastda har biri raw() bilan
// o'raladi, shunda html`` shabloni ularni ekranlamay, HTML sifatida joylaydi.
// Ikonkalar to'plami - "duotone" uslubi: `.duo` qatlami yarim shaffof
// to'ldirilgan fon (rangi currentColor'dan), ustida 1.8px chiziqlar.
// HTML'dagi `data-icon="nom"` elementlari ham shu to'plamdan to'ldiriladi
// (hydrateIcons), shuning uchun har bir ikonka bitta joyda.
const ICON_SVG = {
  edit: '<svg class="icon" viewBox="0 0 24 24"><path class="duo" d="M13.5 4.5 4 14v4h4l9.5-9.5Z"/><path d="M13.5 4.5 4 14v4h4l9.5-9.5-4-4Z"/><path d="m14.5 3.5 2 2"/></svg>',
  trash:
    '<svg class="icon" viewBox="0 0 24 24"><path class="duo" d="M6 7h12l-1 13H7Z"/><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/></svg>',
  kirim:
    '<svg class="icon" viewBox="0 0 24 24"><circle class="duo" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M12 16V8m0 0-3.5 3.5M12 8l3.5 3.5"/></svg>',
  chiqim:
    '<svg class="icon" viewBox="0 0 24 24"><circle class="duo" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M12 8v8m0 0-3.5-3.5M12 16l3.5-3.5"/></svg>',
  building:
    '<svg class="icon" viewBox="0 0 24 24"><path class="duo" d="M5 21V4.5A1.5 1.5 0 0 1 6.5 3h7A1.5 1.5 0 0 1 15 4.5V21Z"/><path d="M3 21h18M5 21V4.5A1.5 1.5 0 0 1 6.5 3h7A1.5 1.5 0 0 1 15 4.5V21M15 9h3.5a1.5 1.5 0 0 1 1.5 1.5V21"/><path d="M8.5 7h3M8.5 11h3M8.5 15h3"/></svg>',
  coin: '<svg class="icon" viewBox="0 0 24 24"><circle class="duo" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M12 6.5v11M14.8 9.2c-.4-1-1.5-1.6-2.8-1.6-1.6 0-2.8.9-2.8 2.1 0 2.9 5.7 1.6 5.7 4.5 0 1.2-1.3 2.1-2.9 2.1-1.4 0-2.6-.7-2.9-1.8"/></svg>',
  wallet:
    '<svg class="icon" viewBox="0 0 24 24"><rect class="duo" x="3" y="7" width="18" height="13" rx="2.5"/><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H17a1 1 0 0 1 1 1v1"/><rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M21 11.5h-4a2 2 0 0 0 0 4h4"/><circle cx="17" cy="13.5" r=".6" fill="currentColor"/></svg>',
  user: '<svg class="icon" viewBox="0 0 24 24"><circle class="duo" cx="12" cy="8" r="4"/><circle cx="12" cy="8" r="4"/><path d="M4 20c0-3.5 3.6-6 8-6s8 2.5 8 6"/></svg>',
  tag: '<svg class="icon" viewBox="0 0 24 24"><path class="duo" d="M12.6 3H5a2 2 0 0 0-2 2v7.6a2 2 0 0 0 .6 1.4l8.8 8.8a2 2 0 0 0 2.8 0l6.2-6.2a2 2 0 0 0 0-2.8Z"/><path d="M12.6 3H5a2 2 0 0 0-2 2v7.6a2 2 0 0 0 .6 1.4l8.8 8.8a2 2 0 0 0 2.8 0l6.2-6.2a2 2 0 0 0 0-2.8L12.6 3Z"/><circle cx="8" cy="8" r="1.5"/></svg>',
  usersRound:
    '<svg class="icon" viewBox="0 0 24 24"><circle class="duo" cx="9" cy="8" r="3.4"/><circle cx="9" cy="8" r="3.4"/><path d="M2.5 19.5c0-3.3 2.9-5.5 6.5-5.5s6.5 2.2 6.5 5.5"/><path d="M16 4.8a3.2 3.2 0 0 1 0 6.3M18 14.3c2 .6 3.5 2.4 3.5 4.7"/></svg>',
  fileText:
    '<svg class="icon" viewBox="0 0 24 24"><path class="duo" d="M6 2.5h8l4.5 4.5v14.5H6Z"/><path d="M6 2.5h8l4.5 4.5v14.5H6Z"/><path d="M14 2.5V7h4.5M9 12.5h6M9 16h6M9 9h2"/></svg>',
  home: '<svg class="icon" viewBox="0 0 24 24"><path class="duo" d="M5 10.2 12 4.5l7 5.7V19a1 1 0 0 1-1 1h-3.5v-5.5h-5V20H6a1 1 0 0 1-1-1Z"/><path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v9a1 1 0 0 0 1 1h3.5v-5.5h5V20H18a1 1 0 0 0 1-1v-9"/></svg>',
  database:
    '<svg class="icon" viewBox="0 0 24 24"><ellipse class="duo" cx="12" cy="5.5" rx="7" ry="2.5"/><ellipse cx="12" cy="5.5" rx="7" ry="2.5"/><path d="M5 5.5v6c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-6"/><path d="M5 11.5v6c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-6"/></svg>',
  chart:
    '<svg class="icon" viewBox="0 0 24 24"><rect class="duo" x="4" y="11" width="4" height="9" rx="1"/><rect class="duo" x="10" y="5" width="4" height="15" rx="1"/><rect class="duo" x="16" y="14" width="4" height="6" rx="1"/><rect x="4" y="11" width="4" height="9" rx="1"/><rect x="10" y="5" width="4" height="15" rx="1"/><rect x="16" y="14" width="4" height="6" rx="1"/></svg>',
  gear: '<svg class="icon" viewBox="0 0 24 24"><path class="duo" d="M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.5-2-3.5-2.4 1a7.7 7.7 0 0 0-2.6-1.5L14 2h-4l-.4 2.5a7.7 7.7 0 0 0-2.6 1.5l-2.4-1-2 3.5 2 1.5a7.6 7.6 0 0 0 0 3l-2 1.5 2 3.5 2.4-1a7.7 7.7 0 0 0 2.6 1.5L10 22h4l.4-2.5a7.7 7.7 0 0 0 2.6-1.5l2.4 1 2-3.5-2-1.5Z"/><circle cx="12" cy="12" r="3"/><path d="M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.5-2-3.5-2.4 1a7.7 7.7 0 0 0-2.6-1.5L14 2h-4l-.4 2.5a7.7 7.7 0 0 0-2.6 1.5l-2.4-1-2 3.5 2 1.5a7.6 7.6 0 0 0 0 3l-2 1.5 2 3.5 2.4-1a7.7 7.7 0 0 0 2.6 1.5L10 22h4l.4-2.5a7.7 7.7 0 0 0 2.6-1.5l2.4 1 2-3.5-2-1.5Z"/></svg>',
  card: '<svg class="icon" viewBox="0 0 24 24"><rect class="duo" x="2.5" y="5" width="19" height="14" rx="2.5"/><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 9.5h19M6 15h4"/></svg>',
  swap: '<svg class="icon" viewBox="0 0 24 24"><circle class="duo" cx="12" cy="12" r="9"/><path d="M7 9.5h10l-3-3M17 14.5H7l3 3"/></svg>',
  box: '<svg class="icon" viewBox="0 0 24 24"><path class="duo" d="m12 3 8 4.5v9L12 21l-8-4.5v-9Z"/><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9Z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/></svg>',
  paw: '<svg class="icon" viewBox="0 0 24 24"><path class="duo" d="M12 12.5c-2.8 0-5.5 3.3-5.5 5.6 0 1.6 1.2 2.4 2.7 2.4 1.1 0 1.9-.5 2.8-.5s1.7.5 2.8.5c1.5 0 2.7-.8 2.7-2.4 0-2.3-2.7-5.6-5.5-5.6Z"/><path d="M12 12.5c-2.8 0-5.5 3.3-5.5 5.6 0 1.6 1.2 2.4 2.7 2.4 1.1 0 1.9-.5 2.8-.5s1.7.5 2.8.5c1.5 0 2.7-.8 2.7-2.4 0-2.3-2.7-5.6-5.5-5.6Z"/><ellipse cx="5" cy="10" rx="1.8" ry="2.3"/><ellipse cx="9.3" cy="5.8" rx="1.8" ry="2.4"/><ellipse cx="14.7" cy="5.8" rx="1.8" ry="2.4"/><ellipse cx="19" cy="10" rx="1.8" ry="2.3"/></svg>',
  truck:
    '<svg class="icon" viewBox="0 0 24 24"><path class="duo" d="M2.5 6.5h11v10h-11Z"/><path d="M2.5 6.5h11v10h-11ZM13.5 9.5h4l3.5 3.5v3.5h-7.5"/><circle cx="7" cy="17.5" r="2"/><circle cx="17" cy="17.5" r="2"/></svg>',
  briefcase:
    '<svg class="icon" viewBox="0 0 24 24"><rect class="duo" x="3" y="7" width="18" height="13" rx="2.5"/><rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3 12.5h18"/></svg>',
  globe:
    '<svg class="icon" viewBox="0 0 24 24"><circle class="duo" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3Z"/></svg>',
  receipt:
    '<svg class="icon" viewBox="0 0 24 24"><path class="duo" d="M5 3h14v18l-2.3-1.5L14.3 21 12 19.5 9.7 21l-2.4-1.5L5 21Z"/><path d="M5 3h14v18l-2.3-1.5L14.3 21 12 19.5 9.7 21l-2.4-1.5L5 21Z"/><path d="M8.5 8h7M8.5 12h7M8.5 15.5h4"/></svg>',
  send: '<svg class="icon" viewBox="0 0 24 24"><path class="duo" d="M21 3 3 10.5l7 2.5 2.5 7Z"/><path d="M21 3 3 10.5l7 2.5 2.5 7L21 3ZM10 13l4.5-4.5"/></svg>',
  flag: '<svg class="icon" viewBox="0 0 24 24"><path class="duo" d="M5 4h12l-2.5 4.5L17 13H5Z"/><path d="M5 21V4h12l-2.5 4.5L17 13H5"/></svg>',
  scale:
    '<svg class="icon" viewBox="0 0 24 24"><path class="duo" d="M2.5 14.5 6 8l3.5 6.5a3.5 3.5 0 0 1-7 0ZM14.5 14.5 18 8l3.5 6.5a3.5 3.5 0 0 1-7 0Z"/><path d="M12 3v18M7 21h10M4 7h16M2.5 14.5 6 8l3.5 6.5a3.5 3.5 0 0 1-7 0ZM14.5 14.5 18 8l3.5 6.5a3.5 3.5 0 0 1-7 0Z"/></svg>',
  pulse:
    '<svg class="icon" viewBox="0 0 24 24"><rect class="duo" x="3" y="4" width="18" height="16" rx="3"/><path d="M3 12h4l2-4.5 4 9 2.5-6 1.5 1.5h4"/></svg>',
  heart:
    '<svg class="icon" viewBox="0 0 24 24"><path class="duo" d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10Z"/><path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10Z"/></svg>',
  list: '<svg class="icon" viewBox="0 0 24 24"><rect class="duo" x="3" y="3.5" width="18" height="17" rx="3"/><rect x="3" y="3.5" width="18" height="17" rx="3"/><path d="M7.5 8.5h.01M11 8.5h6M7.5 12h.01M11 12h6M7.5 15.5h.01M11 15.5h6"/></svg>',
  layers:
    '<svg class="icon" viewBox="0 0 24 24"><path class="duo" d="m12 3 9 5-9 5-9-5Z"/><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12.5 9 5 9-5M3 16.5l9 5 9-5"/></svg>',
  bell: '<svg class="icon" viewBox="0 0 24 24"><path class="duo" d="M12 3a6 6 0 0 0-6 6v3.5c0 .6-.2 1.2-.6 1.7L4 16h16l-1.4-1.8c-.4-.5-.6-1.1-.6-1.7V9a6 6 0 0 0-6-6Z"/><path d="M12 3a6 6 0 0 0-6 6v3.5c0 .6-.2 1.2-.6 1.7L4 16h16l-1.4-1.8c-.4-.5-.6-1.1-.6-1.7V9a6 6 0 0 0-6-6Z"/><path d="M9.5 19a2.5 2.5 0 0 0 5 0"/></svg>',
  tree: '<svg class="icon" viewBox="0 0 24 24"><rect class="duo" x="8.5" y="2.5" width="7" height="5.5" rx="1.6"/><rect x="8.5" y="2.5" width="7" height="5.5" rx="1.6"/><rect class="duo" x="2.5" y="16" width="7" height="5.5" rx="1.6"/><rect x="2.5" y="16" width="7" height="5.5" rx="1.6"/><rect class="duo" x="14.5" y="16" width="7" height="5.5" rx="1.6"/><rect x="14.5" y="16" width="7" height="5.5" rx="1.6"/><path d="M12 8v4M6 16v-2a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v2"/></svg>',
};

// HTML'dagi `<span data-icon="nom">` joylarini to'plamdagi SVG bilan to'ldiradi.
function hydrateIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((el) => {
    const svg = ICON_SVG[el.dataset.icon];
    if (svg && !el.firstElementChild) el.innerHTML = svg;
  });
}

const ICONS = Object.fromEntries(Object.entries(ICON_SVG).map(([name, svg]) => [name, raw(svg)]));
hydrateIcons();

const RESOURCE_ICON = {
  companies: 'building',
  branches: 'building',
  regions: 'building',
  warehouses: 'building',
  'livestock-batches': 'usersRound',
  'livestock-animals': 'usersRound',
  currencies: 'coin',
  'currency-rates': 'coin',
  'cash-register-types': 'wallet',
  'cash-registers': 'wallet',
  users: 'user',
  'expense-types': 'tag',
  'expense-names': 'tag',
  suppliers: 'usersRound',
  customers: 'usersRound',
  individuals: 'usersRound',
  investors: 'usersRound',
  'fixed-asset-types': 'tag',
  'fixed-assets': 'tag',
  'product-types': 'tag',
  brands: 'tag',
  units: 'tag',
  products: 'tag',
  directions: 'tag',
  'tg-accounts': 'user',
};

// suppliers/customers/individuals/investors - Kontragentlar bo'limidagi
// resurslar - shu resurs turini /api/counterparty-balance so'rovidagi
// counterparty turi (COUNTERPARTY_META kaliti) bilan bog'laydi, shu orqali
// har bir qatorga "Balans spravkasi" tugmasi qo'shiladi.
const COUNTERPARTY_RESOURCE_TYPE = {
  suppliers: 'supplier',
  customers: 'customer',
  individuals: 'individual',
  investors: 'investor',
};

// COUNTERPARTY_RESOURCE_TYPE'ning teskarisi (tur nomidan Ma'lumotlar resursi
// route'iga) - Tg Account ro'yxatida bog'langan kontragent yorlig'ini
// ko'rsatish uchun ishlatiladi.
const TG_ACCOUNT_COUNTERPARTY_ROUTES = { supplier: 'suppliers', customer: 'customers', individual: 'individuals', investor: 'investors' };

function rowActionsHtml(attrName, id, { allowEdit = true, allowDelete = true, extraHtml = '' } = {}) {
  const editBtn = allowEdit
    ? html`<button type="button" class="item-icon-btn" data-${attrName}="edit" data-id="${id}" title="Tahrirlash" aria-label="Tahrirlash">${ICONS.edit}</button>`
    : '';
  const deleteBtn = allowDelete
    ? html`<button type="button" class="item-icon-btn danger" data-${attrName}="delete" data-id="${id}" title="O‘chirish" aria-label="O‘chirish">${ICONS.trash}</button>`
    : '';
  if (!editBtn && !deleteBtn && !extraHtml) return raw('');
  return raw(html`
    <div class="item-actions">
      ${raw(extraHtml)}
      ${raw(editBtn)}
      ${raw(deleteBtn)}
    </div>
  `);
}

function docRowActionsHtml(id, overrides) {
  return rowActionsHtml('doc-action', id, {
    allowEdit: canDo('edit') && (overrides?.allowEdit ?? true),
    allowDelete: canDo('delete') && (overrides?.allowDelete ?? true),
  });
}

async function apiRequest(url, options) {
  const response = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body.error || 'Server xatosi.');
    error.status = response.status;
    throw error;
  }
  return body;
}

let currentUserRegionId = null;
let currentProfile = null;

function setCurrentUser(displayName, profile) {
  const name = displayName || 'Anonim';
  currentUserRegionId = profile ? profile.region_id : null;
  currentProfile = profile || null;
  // Kirish/chiqishda hujjat filtrlari yangi qamrov bo'yicha qaytadan
  // yuklansin (resetDocFilterCaches izohiga qarang).
  resetDocFilterCaches();
  if (currentUserNameEl) currentUserNameEl.textContent = name;
  if (userAvatarEl) userAvatarEl.textContent = name.charAt(0).toUpperCase();
  renderProfileDetails(profile);
  applyPermissionUI();
}

function canDo(action) {
  if (!currentProfile) return false;
  if (currentProfile.is_admin) return true;
  if (action === 'create') return !!currentProfile.can_create_documents;
  if (action === 'edit') return !!currentProfile.can_edit_documents;
  if (action === 'delete') return !!currentProfile.can_delete_documents;
  return false;
}

// Administrator - barcha kompaniyalarning ma'lumotini ko'radigan eng yuqori
// huquq (server.js'dagi loadCompanyScope: req.companyId NULL bo'lib qoladi).
// "Admin"dan farqi: Admin faqat O'Z kompaniyasi ichida ishlaydi.
function isAdministrator() {
  return !!currentProfile && !!currentProfile.is_superadmin;
}

// Kompaniyaga biriktirilmagan foydalanuvchi - "platforma operatori": u
// kompaniya yaratadi/o'chiradi va tizim valyutalarini boshqaradi.
// Administrator ham shu qamrovda (serverda ikkalasi ham req.companyId === null
// bilan tekshiriladi), shuning uchun bu yerda ham birga qaraladi - aks holda
// UI server ruxsat bergan tugmalarni bekordan-bekor yashirib turardi.
function isPlatformOperator() {
  return !!currentProfile && (currentProfile.company_id == null || isAdministrator());
}

// Quyidagi ikkitasi server qoidalarining oynasi (server.js dagi
// registerLookupResource orgScope): tugma faqat server baribir rad etadigan
// joyda yashiriladi, ya'ni bu himoya emas - foydalanuvchini keraksiz 403
// xatosidan asraydi.
function canCreateResource(resource) {
  if (resource === 'companies') return isPlatformOperator();
  return true;
}

// Valyutada company_id NULL - tizim valyutasi (So'm/Dollar): barcha
// kompaniyalar ko'radi, lekin faqat platforma operatori tegishi mumkin.
function isSystemCurrencyRow(resource, row) {
  return resource === 'currencies' && row.company_id == null;
}

function canEditResourceRow(resource, row) {
  // Kompaniya ro'yxatida foydalanuvchi faqat o'zinikini ko'radi, shuning
  // uchun uni tahrirlash (nom, asosiy valyuta) ochiq qoladi.
  if (isSystemCurrencyRow(resource, row)) return isPlatformOperator();
  return true;
}

function canDeleteResourceRow(resource, row) {
  if (resource === 'companies') return isPlatformOperator();
  if (isSystemCurrencyRow(resource, row)) return isPlatformOperator();
  return true;
}

function applyPermissionUI() {
  const usersGroup = document.getElementById('data-users-group');
  const canManageUsers = !!currentProfile?.is_admin || isAdministrator();
  if (usersGroup) usersGroup.classList.toggle('hidden', !canManageUsers);
  if (activeDataCategory === 'users' && !canManageUsers) switchDataCategory('org');

  // Kompaniya bo'yicha filtr FAQAT Administratorga ko'rinadi: qolganlar
  // baribir bitta kompaniyani ko'radi, ya'ni ular uchun bu filtr hech narsa
  // qilmaydigan ortiqcha maydon bo'lardi. Yashirilganda qiymati ham
  // tozalanadi - aks holda huquq olib qo'yilgach ko'rinmas filtr qolib,
  // ro'yxat sababsiz bo'sh ko'rinardi.
  [
    [docFilterCompanyFieldElMain, docFilterCompanyElMain],
    [docFilterCompanyFieldElSettings, docFilterCompanyElSettings],
  ].forEach(([fieldEl, selectEl]) => {
    if (!fieldEl) return;
    fieldEl.classList.toggle('hidden', !isAdministrator());
    if (!isAdministrator() && selectEl) selectEl.value = '';
  });

  if (docAddBtnMain) docAddBtnMain.classList.toggle('hidden', !canDo('create'));
  if (docAddBtnSettings) docAddBtnSettings.classList.toggle('hidden', !canDo('create'));
  if (dataAddBtn)
    dataAddBtn.classList.toggle(
      'hidden',
      !canDo('create') || !!RESOURCE_CONFIG[activeResource]?.isTgAccount || !canCreateResource(activeResource)
    );
}

function renderProfileDetails(profile) {
  if (!profileDetailsEl) return;
  profileDetailsEl.innerHTML = '';
  if (!profile) return;

  const items = [
    // Administrator uchun eng muhim ma'lumot - u hozir BARCHA kompaniyalarni
    // ko'rib turibdi. Bu ekranda aytilmasa, "Kompaniya: Asror MChJ" satrini
    // ko'rib, ro'yxatdagi begona yozuvlarni xato deb o'ylash mumkin.
    ['Huquq', profile.is_superadmin ? 'Administrator (barcha kompaniyalar)' : profile.is_admin ? 'Admin' : null],
    ['Kompaniya', profile.company_name],
    // Balans va Dashboard jamlari aynan shu valyutada - qaysi ekani
    // ko'rinib tursin, aks holda raqamlar qaysi pulda ekani noaniq bo'ladi.
    ['Valyuta', profile.base_currency_name],
    ['Filial', profile.branch_name],
    ['Hudud', profile.region_name],
    ['Ombor', profile.warehouse_name],
    [
      'Kassalar',
      (() => {
        // Passiv kassa bu yerda ham ko'rinmasin.
        const activeOnes = (profile.cash_registers || []).filter((c) => !c.is_passive);
        return activeOnes.length ? activeOnes.map((c) => c.name).join(', ') : 'Barchasi';
      })(),
    ],
  ];

  items
    .filter(([, value]) => value)
    .forEach(([label, value]) => {
      const li = document.createElement('li');
      li.innerHTML = html`<span class="profile-detail-label">${label}</span><span class="profile-detail-value">${value}</span>`;
      profileDetailsEl.appendChild(li);
    });
}

function showApp() {
  if (appEl) appEl.classList.remove('hidden');
  if (loginOverlay) loginOverlay.classList.add('hidden');
}

function showLogin({ resetForm = true } = {}) {
  if (appEl) appEl.classList.add('hidden');
  if (loginOverlay) loginOverlay.classList.remove('hidden');
  setCurrentUser(null);
  // Tizimdan chiqilganda doim kirish rejimida ochiladi - avvalgi seansda
  // ro'yxatdan o'tish formasi ochiq qolgan bo'lsa ham. Maydonlarni
  // tozalash ham shu yerda (setAuthMode ichida).
  //
  // Sahifa birinchi ochilganda esa ATAYIN tozalanmaydi: kirish oynasi
  // allaqachon ko'rinib turadi va foydalanuvchi /api/session javobini
  // kutmasdan yozishni boshlashi mumkin. Javob kechiksa (sekin tarmoq yoki
  // endi ko'tarilgan server) yozilgan login/parol o'chib ketib, "Iltimos,
  // login va parolni kiriting" xatosi chiqardi.
  if (resetForm) setAuthMode('login');
}

// Kirish oynasi ikki rejimda ishlaydi: 'login' - mavjud hisob bilan kirish,
// 'register' - yangi kompaniya ochib ro'yxatdan o'tish. Ikkalasi ham bitta
// kartada turadi, sarlavha va pastdagi almashtirish qatori rejimga qarab
// o'zgaradi. Rejim almashganda barcha maydon va xato matni tozalanadi -
// bir formada yozilgan parol ikkinchisida qolib ketmasligi kerak.
function setAuthMode(mode) {
  const registering = mode === 'register';
  loginForm?.classList.toggle('hidden', registering);
  registerForm?.classList.toggle('hidden', !registering);

  if (authEyebrowEl) authEyebrowEl.textContent = registering ? 'Ro‘yxatdan o‘tish' : 'Kirish';
  if (authSubtitleEl) {
    authSubtitleEl.textContent = registering
      ? 'Kompaniyangizni oching - siz uning birinchi Admini bo‘lasiz.'
      : 'Davom etish uchun login va parolni kiriting.';
  }
  if (authSwitchTextEl) authSwitchTextEl.textContent = registering ? 'Hisobingiz bormi?' : 'Hisobingiz yo‘qmi?';
  if (authSwitchButton) authSwitchButton.textContent = registering ? 'Kirish' : 'Ro‘yxatdan o‘tish';

  for (const input of [
    loginInput,
    passwordInput,
    registerCompanyInput,
    registerNameInput,
    registerLoginInput,
    registerPasswordInput,
  ]) {
    if (input) input.value = '';
  }
  setLoginError('');
  (registering ? registerCompanyInput : loginInput)?.focus();
}

async function signOut() {
  try {
    const result = await apiRequest('/api/logout', { method: 'POST' });
    // Shu brauzerda boshqa akkaunt ham kirilgan bo'lsa server unga o'tkazib
    // qo'yadi - sahifa yangi akkaunt bilan qaytadan yuklanadi.
    if (result?.switched) {
      window.location.reload();
      return;
    }
  } catch (error) {
    // Ignore network errors on logout; still clear the local UI.
  }
  setCurrentUser(null);
  showLogin();
}

// ---------- Akkaunt almashtirish ----------
// Bitta brauzerda bir nechta akkauntga kirib olib (masalan, har bir filialga
// alohida login), profil menyusidan parolsiz almashish. Almashganda sahifa
// to'liq qayta yuklanadi: ko'p ro'yxat va filtrlar modul darajasida
// keshlanadi, ularni bittalab tozalashdan ko'ra bu ishonchliroq.
let addingAccount = false;

async function loadAccountSwitcher() {
  if (!profileAccountsEl || !profileAccountsListEl) return;
  let accounts = [];
  try {
    accounts = await apiRequest('/api/accounts');
  } catch (error) {
    // Ro'yxat chiqmasa ham menyuning qolgan qismi ishlayveradi.
  }
  const others = accounts.filter((a) => !a.current);
  profileAccountsEl.classList.toggle('hidden', !others.length);
  profileAccountsListEl.innerHTML = others
    .map((a) => {
      const meta = [a.branch_name, a.region_name].filter(Boolean).join(' · ') || a.company_name || a.login;
      const name = a.display_name || a.login;
      return html`<li>
        <button type="button" class="account-switch-btn" data-user-id="${a.id}" role="menuitem">
          <span class="account-switch-avatar" aria-hidden="true">${name.charAt(0).toUpperCase()}</span>
          <span class="account-switch-text">
            <span class="account-switch-name">${name}</span>
            <span class="account-switch-meta">${meta}</span>
          </span>
        </button>
      </li>`;
    })
    .join('');
}

async function switchAccount(userId, button) {
  if (button) button.disabled = true;
  try {
    await apiRequest('/api/accounts/switch', { method: 'POST', body: JSON.stringify({ userId }) });
    window.location.reload();
  } catch (error) {
    if (button) button.disabled = false;
    alert(error.message);
    loadAccountSwitcher();
  }
}

function startAddAccount() {
  addingAccount = true;
  showLogin();
  authSwitchEl?.classList.add('hidden');
  addAccountCancelButton?.classList.remove('hidden');
  if (authEyebrowEl) authEyebrowEl.textContent = 'Akkaunt qo‘shish';
  if (authSubtitleEl) authSubtitleEl.textContent = 'Qo‘shiladigan akkauntning login va parolini kiriting.';
}

// Bekor qilinganda joriy akkaunt sessiyasi serverda saqlanib turibdi -
// sahifani qayta yuklash kifoya.
function cancelAddAccount() {
  window.location.reload();
}

function renderList(listEl, emptyEl, rows, renderItem) {
  if (!listEl || !emptyEl) return;
  listEl.innerHTML = '';

  if (!rows.length) {
    emptyEl.classList.remove('hidden');
    return;
  }

  emptyEl.classList.add('hidden');
  rows.forEach((row) => {
    const li = document.createElement('li');
    li.innerHTML = renderItem(row);
    listEl.appendChild(li);
  });
}

async function loadRegionCashflow() {
  const rows = await apiRequest('/api/reports/region-cashflow');
  renderList(
    regionCashflowListEl,
    regionCashflowEmptyEl,
    rows,
    (row) => {
      const opening = Number(row.opening_total);
      const kirim = Number(row.kirim_total);
      const chiqim = Number(row.chiqim_total);
      const balance = opening + kirim - chiqim;
      return html`
      <div class="item-main">
        <span class="item-lead-icon" aria-hidden="true">${ICONS.building}</span>
        <div class="item-info">
          <span class="item-title">${row.region_name}</span>
          <span class="item-meta">${row.currency_name} · Boshlang‘ich: ${amountFormatter.format(opening)}</span>
        </div>
      </div>
      <div class="region-balance-figures">
        <span class="region-balance-figure total">Qoldiq: ${amountFormatter.format(balance)}</span>
        <span class="region-balance-figure kirim">Kirim: ${amountFormatter.format(kirim)}</span>
        <span class="region-balance-figure chiqim">Chiqim: ${amountFormatter.format(chiqim)}</span>
      </div>
    `;
    }
  );
}

async function loadRegionBalances() {
  const rows = await apiRequest('/api/reports/region-balances');
  renderList(
    regionBalancesListEl,
    regionBalancesEmptyEl,
    rows,
    (row) => html`
      <div class="item-main">
        <span class="item-lead-icon" aria-hidden="true">${ICONS.building}</span>
        <div class="item-info">
          <span class="item-title">${row.region_name}</span>
          <span class="item-meta">${row.currency_name}</span>
        </div>
      </div>
      <div class="region-balance-figures">
        <span class="region-balance-figure kirim">Haqdorlik: ${amountFormatter.format(row.receivable)}</span>
        <span class="region-balance-figure chiqim">Qarzdorlik: ${amountFormatter.format(row.payable)}</span>
      </div>
    `
  );
}

async function loadCounterpartyBalances() {
  if (!counterpartyBalancesListEl || !counterpartyBalancesEmptyEl) return;
  const rows = await apiRequest('/api/reports/counterparty-balances');
  renderList(
    counterpartyBalancesListEl,
    counterpartyBalancesEmptyEl,
    rows,
    (row) => {
      const typeLabel = COUNTERPARTY_META[row.counterparty_type]
        ? COUNTERPARTY_META[row.counterparty_type].label
        : row.counterparty_type;
      return html`
      <div class="item-main">
        <span class="item-lead-icon" aria-hidden="true">${ICONS.user}</span>
        <div class="item-info">
          <span class="item-title">${row.counterparty_name}</span>
          <span class="item-meta">${[typeLabel, row.region_name, row.currency_name].filter(Boolean).join(' · ')}</span>
        </div>
      </div>
      <div class="region-balance-figures">
        <span class="region-balance-figure kirim">Haqdorlik: ${amountFormatter.format(row.receivable)}</span>
        <span class="region-balance-figure chiqim">Qarzdorlik: ${amountFormatter.format(row.payable)}</span>
      </div>
    `;
    }
  );

  renderGroupedDebtList(companyDebtsListEl, companyDebtsEmptyEl, rows, 'company_id', 'company_name', 'region_id', 'region_name');
  renderGroupedDebtList(branchDebtsListEl, branchDebtsEmptyEl, rows, 'branch_id', 'branch_name', 'region_id', 'region_name');
  renderGroupedDebtList(regionDebtsListEl, regionDebtsEmptyEl, rows, 'region_id', 'region_name');
}

// Kompaniya/Filial/Hudud bo'yicha kontragent haqdorlik-qarzdorligi: bir xil
// counterparty-balances ma'lumotini shu uch darajaning har biri bo'yicha
// guruhlab, har bir guruh ichida qaysi kontragentda qancha borligini ko'rsatadi.
// Kompaniya va Filial darajalari uchun ichida yana Hudud bo'yicha kichik
// guruhlarga ajratiladi - chunki bitta kompaniya/filialning turli hududlarda
// alohida qarzdorlik/haqdorlik balansi bo'lishi mumkin.
function renderGroupedDebtList(containerEl, emptyEl, rows, groupIdField, groupLabelField, subGroupIdField, subGroupLabelField) {
  if (!containerEl || !emptyEl) return;
  containerEl.innerHTML = '';
  if (!rows.length) {
    emptyEl.classList.remove('hidden');
    return;
  }
  emptyEl.classList.add('hidden');

  const groups = new Map();
  rows.forEach((row) => {
    const key = row[groupIdField] ?? 'none';
    if (!groups.has(key)) groups.set(key, { label: row[groupLabelField] || 'Belgilanmagan', rows: [] });
    groups.get(key).rows.push(row);
  });

  const renderCounterpartyRow = (row) => {
    const typeLabel = COUNTERPARTY_META[row.counterparty_type]
      ? COUNTERPARTY_META[row.counterparty_type].label
      : row.counterparty_type;
    const li = document.createElement('li');
    li.innerHTML = html`
      <div class="item-main">
        <span class="item-lead-icon" aria-hidden="true">${ICONS.user}</span>
        <div class="item-info">
          <span class="item-title">${row.counterparty_name}</span>
          <span class="item-meta">${[typeLabel, row.currency_name].filter(Boolean).join(' · ')}</span>
        </div>
      </div>
      <div class="region-balance-figures">
        <span class="region-balance-figure kirim">Haqdorlik: ${amountFormatter.format(row.receivable)}</span>
        <span class="region-balance-figure chiqim">Qarzdorlik: ${amountFormatter.format(row.payable)}</span>
      </div>
    `;
    return li;
  };

  groups.forEach(({ label, rows: groupRows }) => {
    const totalReceivable = groupRows.reduce((sum, r) => sum + Number(r.receivable), 0);
    const totalPayable = groupRows.reduce((sum, r) => sum + Number(r.payable), 0);

    const groupEl = document.createElement('div');
    groupEl.className = 'debt-group';
    groupEl.innerHTML = html`
      <div class="debt-group-header">
        <span class="debt-group-title">${label}</span>
        <span class="region-balance-figures">
          <span class="region-balance-figure kirim">Haqdorlik: ${amountFormatter.format(totalReceivable)}</span>
          <span class="region-balance-figure chiqim">Qarzdorlik: ${amountFormatter.format(totalPayable)}</span>
        </span>
      </div>
    `;

    if (subGroupIdField) {
      const subGroups = new Map();
      groupRows.forEach((row) => {
        const key = row[subGroupIdField] ?? 'none';
        if (!subGroups.has(key)) subGroups.set(key, { label: row[subGroupLabelField] || 'Belgilanmagan', rows: [] });
        subGroups.get(key).rows.push(row);
      });

      subGroups.forEach(({ label: subLabel, rows: subRows }) => {
        const subReceivable = subRows.reduce((sum, r) => sum + Number(r.receivable), 0);
        const subPayable = subRows.reduce((sum, r) => sum + Number(r.payable), 0);

        const subGroupEl = document.createElement('div');
        subGroupEl.className = 'debt-subgroup';
        subGroupEl.innerHTML = html`
          <div class="debt-subgroup-header">
            <span class="debt-subgroup-title">${subLabel}</span>
            <span class="region-balance-figures">
              <span class="region-balance-figure kirim">Haqdorlik: ${amountFormatter.format(subReceivable)}</span>
              <span class="region-balance-figure chiqim">Qarzdorlik: ${amountFormatter.format(subPayable)}</span>
            </span>
          </div>
          <ul class="data-list debt-group-list"></ul>
        `;
        const subListEl = subGroupEl.querySelector('.debt-group-list');
        subRows.forEach((row) => subListEl.appendChild(renderCounterpartyRow(row)));
        groupEl.appendChild(subGroupEl);
      });
    } else {
      const listEl = document.createElement('ul');
      listEl.className = 'data-list debt-group-list';
      groupRows.forEach((row) => listEl.appendChild(renderCounterpartyRow(row)));
      groupEl.appendChild(listEl);
    }

    containerEl.appendChild(groupEl);
  });
}

async function loadRegionKassaReconciliation() {
  if (!regionKassaReconciliationEl || !regionKassaReconciliationEmptyEl) return;
  const rows = await apiRequest('/api/reports/region-kassa-reconciliation');
  regionKassaReconciliationEl.innerHTML = '';

  if (!rows.length) {
    regionKassaReconciliationEmptyEl.classList.remove('hidden');
    return;
  }
  regionKassaReconciliationEmptyEl.classList.add('hidden');

  const regionsInOrder = [];
  const rowsByRegion = new Map();
  rows.forEach((row) => {
    if (!rowsByRegion.has(row.region_id)) {
      rowsByRegion.set(row.region_id, []);
      regionsInOrder.push(row);
    }
    rowsByRegion.get(row.region_id).push(row);
  });

  regionsInOrder.forEach((regionRow) => {
    const group = document.createElement('div');
    group.className = 'report-region-group';
    group.innerHTML = html`<h3 class="report-region-title">${regionRow.region_name}</h3>`;

    const list = document.createElement('ul');
    list.className = 'data-list';
    rowsByRegion.get(regionRow.region_id).forEach((row) => {
      const opening = Number(row.opening_total);
      const kirim = Number(row.kirim_total);
      const chiqim = Number(row.chiqim_total);
      const balance = opening + kirim - chiqim;
      const li = document.createElement('li');
      li.innerHTML = html`
        <div class="item-main">
          <span class="item-lead-icon" aria-hidden="true">${ICONS.wallet}</span>
          <div class="item-info">
            <span class="item-title">${row.cash_register_name}</span>
            <span class="item-meta">${row.currency_name} · Boshlang‘ich: ${amountFormatter.format(opening)}</span>
          </div>
        </div>
        <div class="region-balance-figures">
          <span class="region-balance-figure total">Qoldiq: ${amountFormatter.format(balance)}</span>
          <span class="region-balance-figure kirim">Kirim: ${amountFormatter.format(kirim)}</span>
          <span class="region-balance-figure chiqim">Chiqim: ${amountFormatter.format(chiqim)}</span>
        </div>
      `;
      list.appendChild(li);
    });

    group.appendChild(list);
    regionKassaReconciliationEl.appendChild(group);
  });
}

// ---------- Hisobotlar: Mahsulot sverkasi (tanlangan Mahsulot bo'yicha davr harakatlari) ----------

const PRODUCT_LEDGER_DOC_TYPE_LABELS = {
  'goods-receipt': 'Mahsulot kirimi',
  sale: 'Savdo',
  'livestock-product-expense': 'Partiyaga mahsulot xarajati',
};

async function populateProductLedgerFilters() {
  if (!productLedgerProductFilterEl || productLedgerProductFilterEl.dataset.loaded) return;
  const [products, warehouses] = await Promise.all([apiRequest('/api/products'), apiRequest('/api/warehouses')]);
  productLedgerProductFilterEl.insertAdjacentHTML(
    'beforeend',
    products.map((p) => html`<option value="${p.id}">${p.name}</option>`).join('')
  );
  productLedgerWarehouseFilterEl?.insertAdjacentHTML(
    'beforeend',
    warehouses.map((w) => html`<option value="${w.id}">${w.name}</option>`).join('')
  );
  productLedgerProductFilterEl.dataset.loaded = 'true';

  productLedgerProductFilterEl.addEventListener('change', () => loadProductLedger());
  productLedgerWarehouseFilterEl?.addEventListener('change', () => loadProductLedger());
  productLedgerFromFilterEl?.addEventListener('change', () => loadProductLedger());
  productLedgerToFilterEl?.addEventListener('change', () => loadProductLedger());
}

async function loadProductLedger() {
  if (!productLedgerContentEl) return;
  await populateProductLedgerFilters();

  const productId = productLedgerProductFilterEl?.value || '';
  if (!productId) {
    productLedgerSelectProductHintEl?.classList.remove('hidden');
    productLedgerContentEl.classList.add('hidden');
    productLedgerEmptyEl?.classList.add('hidden');
    return;
  }
  productLedgerSelectProductHintEl?.classList.add('hidden');

  const warehouseId = productLedgerWarehouseFilterEl?.value || '';
  const from = productLedgerFromFilterEl?.value || '';
  const to = productLedgerToFilterEl?.value || '';

  const params = new URLSearchParams();
  params.set('productId', productId);
  if (warehouseId) params.set('warehouseId', warehouseId);
  if (from) params.set('from', from);
  if (to) params.set('to', to);

  const { openingBalance, rows, totalKirim, totalChiqim, closingBalance } = await apiRequest(
    `/api/reports/product-ledger?${params.toString()}`
  );

  productLedgerEmptyEl?.classList.add('hidden');
  productLedgerContentEl.classList.remove('hidden');

  const productLabel = productLedgerProductFilterEl.options[productLedgerProductFilterEl.selectedIndex]?.textContent || '';
  if (productLedgerTitleEl) productLedgerTitleEl.textContent = `${productLabel} sverkasi`;

  const qty = (n) => amountFormatter.format(Number(n));
  const rowsHtml = raw(
    rows
      .map((row) => {
        const label = `№${row.invoice_number || row.doc_id} ${PRODUCT_LEDGER_DOC_TYPE_LABELS[row.doc_type] || row.doc_type}`;
        return html`
          <tr>
            <td>${dateFormatter.format(new Date(row.transaction_date))}</td>
            <td><button type="button" class="report-table-link" data-doc-type="${row.doc_type}" data-doc-id="${row.doc_id}">${label}</button></td>
            <td>${row.counterparty_name || ''}</td>
            <td class="report-table-kirim">${Number(row.kirim_qty) ? qty(row.kirim_qty) : ''}</td>
            <td class="report-table-chiqim">${Number(row.chiqim_qty) ? qty(row.chiqim_qty) : ''}</td>
          </tr>
        `;
      })
      .join('')
  );

  if (productLedgerTableBodyEl) {
    productLedgerTableBodyEl.innerHTML = html`
      <tr class="report-table-balance-row"><td colspan="4">Davr boshiga qoldiq</td><td>${qty(openingBalance)}</td></tr>
      ${rowsHtml}
      <tr class="report-table-total-row"><td colspan="3">Jami</td><td class="report-table-kirim">${qty(totalKirim)}</td><td class="report-table-chiqim">${qty(totalChiqim)}</td></tr>
      <tr class="report-table-balance-row"><td colspan="4">Davr oxiriga qoldiq</td><td>${qty(closingBalance)}</td></tr>
    `;
  }
}

// ---------- Hisobotlar: Kassa sverkasi (tanlangan Kassa bo'yicha davr harakatlari) ----------

const CASH_LEDGER_DOC_TYPE_LABELS = {
  'opening-balance': 'Kassa qoldig‘i',
  kirim: 'Kirim',
  chiqim: 'Chiqim',
};

async function populateCashLedgerFilters() {
  if (!cashLedgerCashRegisterFilterEl || cashLedgerCashRegisterFilterEl.dataset.loaded) return;
  const [cashRegisters, regions] = await Promise.all([apiRequest('/api/cash-registers'), apiRequest('/api/regions')]);
  cashLedgerCashRegisterFilterEl.insertAdjacentHTML(
    'beforeend',
    cashRegisters.map((c) => html`<option value="${c.id}">${c.name}</option>`).join('')
  );
  cashLedgerRegionFilterEl?.insertAdjacentHTML('beforeend', regions.map((r) => html`<option value="${r.id}">${r.name}</option>`).join(''));
  cashLedgerCashRegisterFilterEl.dataset.loaded = 'true';

  cashLedgerCashRegisterFilterEl.addEventListener('change', () => loadCashLedger());
  cashLedgerRegionFilterEl?.addEventListener('change', () => loadCashLedger());
  cashLedgerFromFilterEl?.addEventListener('change', () => loadCashLedger());
  cashLedgerToFilterEl?.addEventListener('change', () => loadCashLedger());
}

async function loadCashLedger() {
  if (!cashLedgerContentEl) return;
  await populateCashLedgerFilters();

  const cashRegisterId = cashLedgerCashRegisterFilterEl?.value || '';
  if (!cashRegisterId) {
    cashLedgerSelectCashRegisterHintEl?.classList.remove('hidden');
    cashLedgerContentEl.classList.add('hidden');
    cashLedgerEmptyEl?.classList.add('hidden');
    return;
  }
  cashLedgerSelectCashRegisterHintEl?.classList.add('hidden');

  const regionId = cashLedgerRegionFilterEl?.value || '';
  const from = cashLedgerFromFilterEl?.value || '';
  const to = cashLedgerToFilterEl?.value || '';

  const params = new URLSearchParams();
  params.set('cashRegisterId', cashRegisterId);
  if (regionId) params.set('regionId', regionId);
  if (from) params.set('from', from);
  if (to) params.set('to', to);

  const { cashRegisterName, currencyName, openingBalance, rows, totalKirim, totalChiqim, closingBalance } = await apiRequest(
    `/api/reports/cash-ledger?${params.toString()}`
  );

  cashLedgerEmptyEl?.classList.add('hidden');
  cashLedgerContentEl.classList.remove('hidden');

  if (cashLedgerTitleEl) cashLedgerTitleEl.textContent = `${cashRegisterName} sverkasi (${currencyName})`;

  const amt = (n) => amountFormatter.format(Number(n));
  const rowsHtml = raw(
    rows
      .map((row) => {
        const label = `№${row.invoice_number || row.doc_id} ${CASH_LEDGER_DOC_TYPE_LABELS[row.doc_type] || row.doc_type}`;
        return html`
          <tr>
            <td>${dateFormatter.format(new Date(row.transaction_date))}</td>
            <td>${label}</td>
            <td>${row.counterparty_name || ''}</td>
            <td class="report-table-kirim">${Number(row.kirim_amt) ? amt(row.kirim_amt) : ''}</td>
            <td class="report-table-chiqim">${Number(row.chiqim_amt) ? amt(row.chiqim_amt) : ''}</td>
          </tr>
        `;
      })
      .join('')
  );

  if (cashLedgerTableBodyEl) {
    cashLedgerTableBodyEl.innerHTML = html`
      <tr class="report-table-balance-row"><td colspan="4">Davr boshiga qoldiq</td><td>${amt(openingBalance)}</td></tr>
      ${rowsHtml}
      <tr class="report-table-total-row"><td colspan="3">Jami</td><td class="report-table-kirim">${amt(totalKirim)}</td><td class="report-table-chiqim">${amt(totalChiqim)}</td></tr>
      <tr class="report-table-balance-row"><td colspan="4">Davr oxiriga qoldiq</td><td>${amt(closingBalance)}</td></tr>
    `;
  }
}

// Har bir partiya (goods_receipt_items) FIFO tartibida (eng eskisi eng
// tepada) alohida qator sifatida ko'rsatiladi - sana va o'sha partiyaning
// o'z kirim narxi bilan, shunda qaysi partiya birinchi sotilishi ko'rinadi.
// Mahsulot + ombor bo'yicha jamlangan qoldiq ko'rsatiladi; ustiga bosilganda
// o'sha mahsulotning har bir partiyasi (FIFO tartibida, sana/faktura/kirim
// narxi bilan) pastida ochiladi.
async function loadProductStock() {
  if (!productStockListEl || !productStockEmptyEl) return;
  const rows = await apiRequest('/api/reports/product-stock');
  productStockListEl.innerHTML = '';

  if (!rows.length) {
    productStockEmptyEl.classList.remove('hidden');
    return;
  }
  productStockEmptyEl.classList.add('hidden');

  const groups = new Map();
  rows.forEach((row) => {
    const key = `${row.product_id}:${row.warehouse_id}`;
    if (!groups.has(key)) {
      groups.set(key, {
        productName: row.product_name,
        unitName: row.unit_name,
        warehouseName: row.warehouse_name,
        regionName: row.region_name,
        totalQuantity: 0,
        lots: [],
      });
    }
    const group = groups.get(key);
    group.totalQuantity += Number(row.quantity);
    group.lots.push(row);
  });

  groups.forEach((group) => {
    const unitSuffix = group.unitName ? ` ${group.unitName}` : '';
    const li = document.createElement('li');
    li.className = 'stock-group';
    li.innerHTML = html`
      <button type="button" class="stock-group-header">
        <div class="item-main">
          <span class="item-lead-icon" aria-hidden="true">${ICONS.tag}</span>
          <div class="item-info">
            <span class="item-title">${group.productName}</span>
            <span class="item-meta">${[group.warehouseName, group.regionName].filter(Boolean).join(' · ')}</span>
          </div>
        </div>
        <div class="region-balance-figures">
          <span class="region-balance-figure total">Qoldiq: ${amountFormatter.format(group.totalQuantity)}${unitSuffix}</span>
        </div>
        <span class="stock-toggle-icon" aria-hidden="true">▸</span>
      </button>
      <ul class="stock-lots hidden">
        ${group.lots
          .map(
            (lot) => html`
          <li>
            <span>${dateFormatter.format(new Date(lot.transaction_date))}${
              lot.invoice_number ? ' · №' + lot.invoice_number : ''
            } · Kirim narxi: ${amountFormatter.format(lot.purchase_price)}</span>
            <span>${amountFormatter.format(lot.quantity)}${unitSuffix}</span>
          </li>
        `
          )
          }
      </ul>
    `;
    li.querySelector('.stock-group-header').addEventListener('click', () => {
      li.classList.toggle('expanded');
      li.querySelector('.stock-lots').classList.toggle('hidden');
    });
    productStockListEl.appendChild(li);
  });
}

// Har bir Partiya uchun tannarx tarkibini (olib kelingan hayvon tannarxi +
// berilgan yem tannarxi + har bir Xarajat turi bo'yicha summasi = Jami
// xarajat) va bosh soniga to'g'ri keladigan tannarxni ko'rsatadi. Ustiga
// bosilganda batafsil tarkib pastida ochiladi (Mahsulot qoldig'i hisobotidagi
// kabi accordion).
async function loadLivestockBatchesReport() {
  if (!livestockBatchesReportListEl || !livestockBatchesReportEmptyEl) return;
  const rows = await apiRequest('/api/reports/livestock-batches');
  livestockBatchesReportListEl.innerHTML = '';

  if (!rows.length) {
    livestockBatchesReportEmptyEl.classList.remove('hidden');
    return;
  }
  livestockBatchesReportEmptyEl.classList.add('hidden');

  rows.forEach((row) => {
    const currency = row.currency_name;
    const animalCost = Number(row.purchase_amount);
    const feedCost = Number(row.product_expense_total);
    const expenseBreakdown = row.expense_breakdown || [];
    const totalCost = Number(row.total_cost);
    const perHead = row.head_count > 0 ? totalCost / row.head_count : 0;

    const li = document.createElement('li');
    li.className = 'stock-group';
    li.innerHTML = html`
      <button type="button" class="stock-group-header">
        <div class="item-main">
          <span class="item-lead-icon" aria-hidden="true">${ICONS.tag}</span>
          <div class="item-info">
            <span class="item-title">${row.animal_name}${row.invoice_number ? ' · №' + row.invoice_number : ''}</span>
            <span class="item-meta">${[row.region_name, row.supplier_name, row.status === 'closed' ? 'Yopilgan' : 'Aktiv'].filter(Boolean).join(' · ')} · ${row.remaining_head_count}/${row.head_count} bosh</span>
          </div>
        </div>
        <div class="region-balance-figures">
          <span class="region-balance-figure chiqim">Jami xarajat: ${amountFormatter.format(totalCost)} ${currency}</span>
          <span class="region-balance-figure">Bosh boshiga: ${amountFormatter.format(perHead)} ${currency}</span>
        </div>
        <span class="stock-toggle-icon" aria-hidden="true">▸</span>
      </button>
      <ul class="stock-lots hidden">
        <li class="animal-cost-row"><span>Olib kelingan hayvon tannarxi</span><span>${amountFormatter.format(animalCost)} ${currency}</span></li>
        <li class="feed-cost-row"><span>Berilgan Yem tannarxi</span><span>${amountFormatter.format(feedCost)} ${currency}</span></li>
        ${expenseBreakdown
          .map(
            (item) =>
              html`<li class="expense-cost-row"><span>${item.label}</span><span>${amountFormatter.format(Number(item.amount))} ${currency}</span></li>`
          )
          }
        <li class="total-row"><span>Jami xarajat</span><span>${amountFormatter.format(totalCost)} ${currency}</span></li>
        <li><span>Bosh soniga</span><span>${amountFormatter.format(perHead)} ${currency}</span></li>
      </ul>
    `;
    li.querySelector('.stock-group-header').addEventListener('click', () => {
      li.classList.toggle('expanded');
      li.querySelector('.stock-lots').classList.toggle('hidden');
    });
    livestockBatchesReportListEl.appendChild(li);
  });
}

// Ko'payish hisoboti: har bir qo'y - nechta qochirilgan, nechta tug'gan,
// nechta qo'zi bergan, oxirgi qochirish va holati (bo'g'oz bo'lsa kutilayotgan
// tug'ish sanasi).
async function loadLivestockBreedingReport() {
  const bodyEl = document.getElementById('breeding-report-body');
  const emptyEl = document.getElementById('breeding-report-empty');
  const summaryEl = document.getElementById('breeding-report-summary');
  if (!bodyEl) return;
  const rows = await apiRequest('/api/reports/livestock-breeding');
  emptyEl.classList.toggle('hidden', rows.length > 0);
  const alive = rows.filter((r) => !r.died_at && !r.is_sold);
  const pregnant = alive.filter((r) => r.expected_birth_date);
  summaryEl.textContent = rows.length
    ? [
        `${alive.length} ta qo'y`,
        `Bo'g'oz: ${pregnant.length}`,
        `Jami tug'ish: ${rows.reduce((sum, r) => sum + r.birth_count, 0)}`,
        `Jami qo'zi: ${rows.reduce((sum, r) => sum + r.lamb_count, 0)}`,
      ].join(' · ')
    : '';
  bodyEl.innerHTML = html`${rows.map((r) => {
    const status = r.died_at
      ? `Nobud · ${livestockDateLabel(r.died_at)}`
      : r.is_sold
      ? 'Sotilgan'
      : r.expected_birth_date
      ? `Bo'g'oz · tug'ish ${livestockDateLabel(r.expected_birth_date)}`
      : 'Bo\'sh';
    return html`<tr class="${r.died_at || r.is_sold ? 'breeding-row-gone' : ''}">
      <td><strong>${r.tag_number}</strong> ${r.name || ''}${r.is_lamb ? html` <span class="doc-type-badge">Qo'zi</span>` : ''}</td>
      <td>${r.batch_name}</td>
      <td>${r.mating_count}</td>
      <td>${r.birth_count}${r.failed_count ? ` (${r.failed_count} bekor)` : ''}</td>
      <td>${r.lamb_count}</td>
      <td>${livestockDateLabel(r.last_mating_date)}</td>
      <td>${r.last_ram_tag || ''}</td>
      <td>${status}</td>
    </tr>`;
  })}`;
}

// Hayvonlar hisoboti: har bir hayvonning tannarxi (xarid + xarajat ulushi),
// sotuv, foyda/zarar, nechta tug'gani va qo'zilari. Filtrlar brauzerda -
// server bir marta so'raladi.
let livestockAnimalsReportRows = [];

function livestockAnimalReportStatus(r) {
  if (r.died_at) return `Nobud · ${livestockDateLabel(r.died_at)}`;
  if (r.is_sold) return `Sotilgan · ${livestockDateLabel(r.sold_on)}`;
  return r.is_pregnant ? "Partiyada · bo'g'oz" : 'Partiyada';
}

function drawLivestockAnimalsReport() {
  const bodyEl = document.getElementById('animals-report-body');
  const batch = document.getElementById('animals-report-batch').value;
  const status = document.getElementById('animals-report-status').value;
  const query = document.getElementById('animals-report-search').value.trim().toLowerCase();
  const rows = livestockAnimalsReportRows.filter((r) => {
    if (batch && String(r.livestock_batch_id) !== batch) return false;
    if (status === 'alive' && (r.died_at || r.is_sold)) return false;
    if (status === 'sold' && !r.is_sold) return false;
    if (status === 'dead' && !r.died_at) return false;
    if (status === 'lamb' && !r.is_lamb) return false;
    return !query || r.tag_number.toLowerCase().includes(query) || (r.name || '').toLowerCase().includes(query);
  });
  const money = (value) => (value === null || value === undefined ? '' : amountFormatter.format(Number(value)));

  // Jami - valyuta bo'yicha alohida (partiyalar har xil valyutada bo'lishi mumkin).
  const totals = new Map();
  rows.forEach((r) => {
    const t = totals.get(r.currency_name) || { count: 0, cost: 0, sale: 0, profit: 0 };
    t.count += 1;
    if (!r.is_sold && !r.died_at) t.cost += Number(r.total_cost);
    if (r.is_sold) t.sale += Number(r.sale_price || 0);
    if (r.profit !== null) t.profit += Number(r.profit);
    totals.set(r.currency_name, t);
  });
  const alive = rows.filter((r) => !r.is_sold && !r.died_at).length;
  document.getElementById('animals-report-summary').innerHTML = html`
    <span><strong>${rows.length}</strong> ta hayvon · partiyada ${alive}</span>
    <span>Tug'ishlar: <strong>${rows.reduce((sum, r) => sum + r.birth_count, 0)}</strong></span>
    <span>Qo'zilar: <strong>${rows.reduce((sum, r) => sum + r.lamb_count, 0)}</strong></span>
    ${[...totals].map(
      ([currency, t]) => html`<span>${currency}: qoldiq tannarxi <strong>${money(t.cost)}</strong> · sotuv ${money(t.sale)} ·
        <strong class="${t.profit < 0 ? 'animals-report-loss' : 'animals-report-gain'}">foyda/zarar ${money(t.profit)}</strong></span>`
    )}
  `;
  bodyEl.innerHTML = html`${rows.map(
    (r) => html`<tr class="${r.died_at || r.is_sold ? 'breeding-row-gone' : ''}">
      <td>
        <strong>${r.tag_number}</strong> ${r.name || ''}
        <span class="item-meta">${[LIVESTOCK_SEX_LABELS[r.sex], r.breed, r.is_lamb ? `Qo'zi · ona ${r.mother_tag || '—'}` : null]
          .filter(Boolean)
          .join(' · ')}</span>
      </td>
      <td>${r.batch_name}</td>
      <td>${livestockAnimalReportStatus(r)}</td>
      <td class="num">
        <strong>${money(r.total_cost)}</strong>
        <span class="item-meta">xarid ${money(r.purchase_cost)} · xarajat ${money(r.expense_cost)}</span>
      </td>
      <td class="num">${r.is_sold ? money(r.sale_price) : ''}</td>
      <td class="num ${Number(r.profit) < 0 ? 'animals-report-loss' : 'animals-report-gain'}">${money(r.profit)}</td>
      <td>${
        r.sex === 'qoy'
          ? `Tug'di: ${r.birth_count} · qo'zi: ${r.lamb_count}`
          : r.sired_count
          ? `${r.sired_count} ta qo'zi otasi`
          : ''
      }</td>
    </tr>`
  )}`;
  document.getElementById('animals-report-empty').classList.toggle('hidden', rows.length > 0);
}

async function loadLivestockAnimalsReport() {
  if (!reportsAnimalsPanelEl) return;
  livestockAnimalsReportRows = await apiRequest('/api/reports/livestock-animals');
  const batchSelect = document.getElementById('animals-report-batch');
  const current = batchSelect.value;
  const batches = new Map(livestockAnimalsReportRows.map((r) => [r.livestock_batch_id, r.batch_name]));
  batchSelect.innerHTML = html`<option value="">Hammasi</option>${[...batches].map(
    ([id, name]) => html`<option value="${id}">${name}</option>`
  )}`;
  batchSelect.value = batches.has(Number(current)) ? current : '';
  if (!reportsAnimalsPanelEl.dataset.wired) {
    reportsAnimalsPanelEl.dataset.wired = '1';
    ['animals-report-batch', 'animals-report-status'].forEach((id) =>
      document.getElementById(id).addEventListener('change', drawLivestockAnimalsReport)
    );
    document.getElementById('animals-report-search').addEventListener('input', drawLivestockAnimalsReport);
  }
  drawLivestockAnimalsReport();
}

// ---------- Shajara (Hisobotlar > Shajara) ----------
// Daraxt onalik chizig'i bo'yicha: har bir hayvon onasining ostida (onasi
// noma'lum bo'lsa - otasining ostida, ikkalasi ham noma'lum bo'lsa - ildiz,
// masalan sotib olingan hayvon). Hayvon tanlansa yonida kartasi: ajdodlari
// (ona/ota, buvi/bobo), qo'zilari va bir onadan bo'lganlar - har birini bosib
// o'tish mumkin. Ma'lumot /api/livestock-pedigree'dan bir marta olinadi.
// Ona/ota: Tug'ish hujjatidan (o'zgarmaydi) yoki kartada qo'lda.
const pedigreeState = {
  rows: [],
  byId: new Map(),
  childrenOf: new Map(), // ona yoki ota id -> bolalari
  expanded: new Set(),
  selectedId: null,
  revealSelected: false,
};

function livestockAnimalLabel(row) {
  return [row.tag_number, row.name && row.name !== row.tag_number ? row.name : null].filter(Boolean).join(' · ');
}

// Tug'ilgan bo'lsa tug'ilgan sanasi, bo'lmasa kelgan sanasi.
function pedigreeDateLabel(row) {
  if (row.birth_date) return `tug'ilgan ${livestockDateLabel(row.birth_date)}`;
  return row.arrived_on ? `kelgan ${livestockDateLabel(row.arrived_on)}` : '';
}

function pedigreeStatus(row) {
  if (row.died_at) return { label: `Nobud · ${livestockDateLabel(row.died_at)}`, tone: 'gone' };
  if (row.is_sold) return { label: row.sold_on ? `Sotilgan · ${livestockDateLabel(row.sold_on)}` : 'Sotilgan', tone: 'gone' };
  if (row.expected_birth_date) return { label: `Bo'g'oz · ${livestockDateLabel(row.expected_birth_date)}`, tone: 'pregnant' };
  return null;
}

function pedigreeChildrenIndex(rows) {
  const childrenOf = new Map();
  const add = (parentId, child) => {
    if (!parentId) return;
    if (!childrenOf.has(parentId)) childrenOf.set(parentId, []);
    childrenOf.get(parentId).push(child);
  };
  rows.forEach((row) => {
    add(row.mother_id, row);
    add(row.father_id, row);
  });
  // Bolalar yoshi bo'yicha: avval kattasi.
  const dateOf = (r) => r.birth_date || r.arrived_on || '9999';
  childrenOf.forEach((list) => list.sort((a, b) => dateOf(a).localeCompare(dateOf(b)) || a.id - b.id));
  return childrenOf;
}

// Hayvonning barcha avlodi (ikkala chiziq bo'yicha) - ona/ota tanlovidan
// chiqarib tashlash uchun (server ham tekshiradi: aylanib qolmasin).
function livestockDescendantIds(childrenOf, id) {
  const found = new Set();
  const stack = [id];
  while (stack.length) {
    const current = stack.pop();
    (childrenOf.get(current) || []).forEach((child) => {
      if (found.has(child.id) || child.id === id) return;
      found.add(child.id);
      stack.push(child.id);
    });
  }
  return found;
}

// Ona/ota tanlovi: shu jinsdagi hayvonlar, hayvonning o'zi va avlodi
// chiqarib tashlanadi. Nobud/sotilganlar ham bor - ular ham ona bo'lgan.
function livestockParentOptionsHtml(rows, animalId, sex, selectedId) {
  const excluded = animalId ? livestockDescendantIds(pedigreeChildrenIndex(rows), animalId) : new Set();
  const options = rows.filter((r) => r.sex === sex && r.id !== animalId && !excluded.has(r.id));
  return html`<option value="">Noma'lum</option>${options.map(
    (r) =>
      html`<option value="${r.id}" ${r.id === selectedId ? raw('selected') : ''}>${livestockAnimalLabel(r)}${
        r.died_at ? ' (nobud)' : r.is_sold ? ' (sotilgan)' : ''
      }</option>`
  )}`;
}

// Daraxtdagi o'rni: onasi bo'lsa onasi, bo'lmasa otasi (ro'yxatda bo'lsa).
function pedigreeTreeParentId(row) {
  if (row.mother_id && pedigreeState.byId.has(row.mother_id)) return row.mother_id;
  if (row.father_id && pedigreeState.byId.has(row.father_id)) return row.father_id;
  return null;
}

function pedigreeTreeChildren(id) {
  return (pedigreeState.childrenOf.get(id) || []).filter((child) => pedigreeTreeParentId(child) === id);
}

function pedigreeAncestorIds(id) {
  const ids = [];
  const seen = new Set([id]);
  let parentId = pedigreeTreeParentId(pedigreeState.byId.get(id));
  while (parentId && !seen.has(parentId)) {
    ids.push(parentId);
    seen.add(parentId);
    parentId = pedigreeTreeParentId(pedigreeState.byId.get(parentId));
  }
  return ids;
}

function pedigreeCountLabel(row) {
  const children = pedigreeState.childrenOf.get(row.id) || [];
  if (!children.length) return '';
  const all = livestockDescendantIds(pedigreeState.childrenOf, row.id).size;
  const main = row.sex === 'qochqor' ? `${children.length} qo'zi otasi` : `${children.length} qo'zi`;
  return all > children.length ? `${main} · avlodi ${all}` : main;
}

function pedigreeSexMark(row) {
  return html`<span class="pedigree-sex sex-${row.sex}" title="${LIVESTOCK_SEX_LABELS[row.sex] || ''}">${row.sex === 'qochqor' ? '♂' : '♀'}</span>`;
}

function drawPedigreeTree() {
  const treeEl = document.getElementById('pedigree-tree');
  if (!treeEl) return;
  const query = document.getElementById('pedigree-search').value.trim().toLowerCase();
  const aliveOnly = document.getElementById('pedigree-status').value === 'alive';
  const rows = pedigreeState.rows;
  const filtering = !!query || aliveOnly;

  // Filtr bo'lsa - mos kelganlar va ularning ajdodlari (yo'l ko'rinsin).
  let visible = null;
  const matches = new Set();
  if (filtering) {
    visible = new Set();
    rows.forEach((row) => {
      if (aliveOnly && (row.died_at || row.is_sold)) return;
      if (query && !row.tag_number.toLowerCase().includes(query) && !(row.name || '').toLowerCase().includes(query)) return;
      matches.add(row.id);
      visible.add(row.id);
      pedigreeAncestorIds(row.id).forEach((id) => visible.add(id));
    });
  }

  const renderNode = (row, depth, seen) => {
    if (seen.has(row.id) || (visible && !visible.has(row.id))) return '';
    seen.add(row.id);
    const children = pedigreeTreeChildren(row.id).filter((child) => !visible || visible.has(child.id));
    const open = children.length > 0 && (filtering || pedigreeState.expanded.has(row.id));
    const status = pedigreeStatus(row);
    const meta = [row.breed, pedigreeDateLabel(row), row.batch_name].filter(Boolean).join(' · ');
    const classes = ['pedigree-row'];
    if (row.id === pedigreeState.selectedId) classes.push('selected');
    if (row.died_at || row.is_sold) classes.push('gone');
    if (filtering && !matches.has(row.id)) classes.push('context');
    return html`<li class="pedigree-node" data-id="${row.id}">
      <div class="${classes.join(' ')}">
        ${
          children.length
            ? html`<button type="button" class="pedigree-toggle ${open ? 'open' : ''}" data-toggle="${row.id}" aria-expanded="${open ? 'true' : 'false'}" aria-label="${open ? 'Yopish' : 'Ochish'}">▸</button>`
            : html`<span class="pedigree-toggle-spacer" aria-hidden="true"></span>`
        }
        <button type="button" class="pedigree-pick" data-pick="${row.id}">
          ${pedigreeSexMark(row)}
          <span class="pedigree-pick-text">
            <span class="pedigree-pick-title"><strong>${row.tag_number}</strong>${row.name && row.name !== row.tag_number ? html` ${row.name}` : ''}</span>
            ${meta ? html`<span class="pedigree-pick-meta">${meta}</span>` : ''}
          </span>
        </button>
        ${status ? html`<span class="pedigree-chip ${status.tone}">${status.label}</span>` : ''}
        <span class="pedigree-count">${pedigreeCountLabel(row)}</span>
      </div>
      ${open ? html`<ul class="pedigree-children">${children.map((child) => raw(renderNode(child, depth + 1, seen)))}</ul>` : ''}
    </li>`;
  };

  const seen = new Set();
  const roots = rows.filter((row) => !pedigreeTreeParentId(row));
  treeEl.innerHTML = html`${roots.map((row) => raw(renderNode(row, 0, seen)))}`;
  const emptyEl = document.getElementById('pedigree-empty');
  emptyEl.textContent = rows.length ? 'Hech narsa topilmadi.' : "Hozircha hayvonlar yo'q.";
  emptyEl.classList.toggle('hidden', !!treeEl.children.length);

  const linked = rows.filter((r) => r.mother_id || r.father_id).length;
  const alive = rows.filter((r) => !r.died_at && !r.is_sold).length;
  document.getElementById('pedigree-summary').textContent = rows.length
    ? `${rows.length} ta hayvon · tirik ${alive} · ona/otasi ma'lum ${linked} · ildiz ${roots.length}`
    : '';
}

function pedigreeRelativeHtml(row, extraMeta) {
  if (!row) return html`<span class="pedigree-rel unknown">Noma'lum</span>`;
  const meta = [extraMeta, pedigreeStatus(row)?.label].filter(Boolean).join(' · ');
  return html`<button type="button" class="pedigree-rel ${row.died_at || row.is_sold ? 'gone' : ''}" data-pick="${row.id}">
    ${pedigreeSexMark(row)}
    <span class="pedigree-rel-text">
      <span><strong>${row.tag_number}</strong>${row.name && row.name !== row.tag_number ? html` ${row.name}` : ''}</span>
      ${meta ? html`<span class="pedigree-rel-meta">${meta}</span>` : ''}
    </span>
  </button>`;
}

function renderPedigreeDetail() {
  const detailEl = document.getElementById('pedigree-detail');
  if (!detailEl) return;
  const row = pedigreeState.byId.get(pedigreeState.selectedId);
  if (!row) {
    detailEl.innerHTML = html`<div class="pedigree-detail-empty">
      <span class="pedigree-detail-empty-icon" aria-hidden="true">${ICONS.tree}</span>
      <p>Hayvonni tanlang - onasi, otasi va qo'zilari shu yerda ko'rinadi.</p>
    </div>`;
    return;
  }
  const get = (id) => (id ? pedigreeState.byId.get(id) : null);
  const mother = get(row.mother_id);
  const father = get(row.father_id);
  const children = pedigreeState.childrenOf.get(row.id) || [];
  const grandchildren = children.reduce((sum, child) => sum + (pedigreeState.childrenOf.get(child.id) || []).length, 0);
  const descendants = livestockDescendantIds(pedigreeState.childrenOf, row.id).size;
  const siblingsBy = mother ? 'mother_id' : father ? 'father_id' : null;
  const siblings = siblingsBy
    ? (pedigreeState.childrenOf.get(row[siblingsBy]) || []).filter((r) => r.id !== row.id && r[siblingsBy] === row[siblingsBy])
    : [];
  const status = pedigreeStatus(row);
  const sourceLabel = { birth: "Tug'ish hujjatidan", manual: "Qo'lda belgilangan" }[row.parent_source] || "Noma'lum";
  const expectedFather = get(row.expected_father_id);
  const canEditParents = row.parent_source !== 'birth' && canDo('edit');
  const ancestor = (label, animal, cls) => html`<div class="pa-cell ${cls}">
    <span class="pa-label">${label}</span>
    ${pedigreeRelativeHtml(animal, animal ? pedigreeDateLabel(animal) : '')}
  </div>`;

  detailEl.innerHTML = html`
    <div class="pedigree-detail-head">
      <span class="pedigree-avatar sex-${row.sex}" aria-hidden="true">${row.sex === 'qochqor' ? '♂' : '♀'}</span>
      <div class="pedigree-detail-title">
        <h3><strong>${row.tag_number}</strong>${row.name && row.name !== row.tag_number ? html` ${row.name}` : ''}</h3>
        <span class="pedigree-detail-meta">${[LIVESTOCK_SEX_LABELS[row.sex], row.breed, row.color].filter(Boolean).join(' · ')}</span>
      </div>
      <span class="pedigree-chip ${status ? status.tone : 'alive'}">${status ? status.label : 'Partiyada'}</span>
    </div>
    <dl class="pedigree-facts">
      ${row.birth_date ? html`<div><dt>Tug'ilgan</dt><dd>${livestockDateLabel(row.birth_date)}</dd></div>` : ''}
      ${!row.birth_date && row.arrived_on ? html`<div><dt>Kelgan</dt><dd>${livestockDateLabel(row.arrived_on)}</dd></div>` : ''}
      ${row.batch_name ? html`<div><dt>Partiya</dt><dd>${row.batch_name}</dd></div>` : ''}
      <div><dt>Ona/ota</dt><dd>${sourceLabel}</dd></div>
      ${
        row.expected_birth_date
          ? html`<div><dt>Tug'ishi kutilmoqda</dt><dd>${livestockDateLabel(row.expected_birth_date)}${expectedFather ? ` · otasi ${expectedFather.tag_number}` : ''}</dd></div>`
          : ''
      }
    </dl>

    <div class="pedigree-section-head">
      <h4>Ajdodlari</h4>
      ${canEditParents ? html`<button type="button" class="secondary-btn pedigree-edit-btn" data-edit-parents="${row.id}">${ICONS.edit} Onasi/otasini belgilash</button>` : ''}
    </div>
    <div class="pedigree-ancestors">
      ${ancestor('Onasi', mother, 'pa-parent pa-mother')}
      ${ancestor('Buvisi (ona tomondan)', get(mother?.mother_id), 'pa-grand pa-m1')}
      ${ancestor('Bobosi (ona tomondan)', get(mother?.father_id), 'pa-grand pa-m2')}
      ${ancestor('Otasi', father, 'pa-parent pa-father')}
      ${ancestor('Buvisi (ota tomondan)', get(father?.mother_id), 'pa-grand pa-f1')}
      ${ancestor('Bobosi (ota tomondan)', get(father?.father_id), 'pa-grand pa-f2')}
    </div>

    <div class="pedigree-section-head">
      <h4>${row.sex === 'qochqor' ? "Qo'zilari (otasi)" : "Qo'zilari"} <span class="pedigree-section-count">${children.length}</span></h4>
      ${grandchildren ? html`<span class="pedigree-section-note">nevaralari ${grandchildren} · jami avlodi ${descendants}</span>` : ''}
    </div>
    ${
      children.length
        ? html`<div class="pedigree-relatives">${children.map((child) => {
            const other = get(row.sex === 'qochqor' ? child.mother_id : child.father_id);
            const otherLabel = other ? `${row.sex === 'qochqor' ? 'onasi' : 'otasi'} ${other.tag_number}` : '';
            return pedigreeRelativeHtml(child, [pedigreeDateLabel(child), otherLabel].filter(Boolean).join(' · '));
          })}</div>`
        : html`<p class="pedigree-none">Hali qo'zisi yo'q.</p>`
    }

    ${
      siblings.length
        ? html`<div class="pedigree-section-head"><h4>${siblingsBy === 'mother_id' ? 'Bir onadan' : 'Bir otadan'} <span class="pedigree-section-count">${siblings.length}</span></h4></div>
          <div class="pedigree-relatives">${siblings.map((sibling) => pedigreeRelativeHtml(sibling, pedigreeDateLabel(sibling)))}</div>`
        : ''
    }
  `;
}

function selectPedigreeAnimal(id, { reveal = false } = {}) {
  if (!pedigreeState.byId.has(id)) return;
  pedigreeState.selectedId = id;
  if (reveal) pedigreeAncestorIds(id).forEach((ancestorId) => pedigreeState.expanded.add(ancestorId));
  drawPedigreeTree();
  renderPedigreeDetail();
  if (reveal) {
    document.querySelector(`#pedigree-tree .pedigree-node[data-id="${id}"] > .pedigree-row`)?.scrollIntoView({ block: 'center' });
  }
  // Tor ekranda karta daraxt ostida - tanlangach ko'rinsin.
  if (window.matchMedia('(max-width: 1100px)').matches) {
    document.getElementById('pedigree-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

async function loadLivestockPedigree() {
  if (!reportsPedigreePanelEl) return;
  if (!reportsPedigreePanelEl.dataset.wired) {
    reportsPedigreePanelEl.dataset.wired = '1';
    document.getElementById('pedigree-search').addEventListener('input', drawPedigreeTree);
    document.getElementById('pedigree-status').addEventListener('change', drawPedigreeTree);
    document.getElementById('pedigree-expand-all').addEventListener('click', () => {
      pedigreeState.childrenOf.forEach((_, id) => pedigreeState.expanded.add(id));
      drawPedigreeTree();
    });
    document.getElementById('pedigree-collapse-all').addEventListener('click', () => {
      pedigreeState.expanded.clear();
      drawPedigreeTree();
    });
    reportsPedigreePanelEl.addEventListener('click', (event) => {
      const toggle = event.target.closest('[data-toggle]');
      if (toggle) {
        const id = Number(toggle.dataset.toggle);
        if (pedigreeState.expanded.has(id)) pedigreeState.expanded.delete(id);
        else pedigreeState.expanded.add(id);
        drawPedigreeTree();
        return;
      }
      const editBtn = event.target.closest('[data-edit-parents]');
      if (editBtn) {
        openPedigreeParentsModal(Number(editBtn.dataset.editParents));
        return;
      }
      const pick = event.target.closest('[data-pick]');
      if (pick) {
        // Kartadagi qarindosh bosilsa - daraxtda ham ochib ko'rsatamiz.
        selectPedigreeAnimal(Number(pick.dataset.pick), { reveal: !!pick.closest('#pedigree-detail') });
      }
    });
  }
  const rows = await apiRequest('/api/livestock-pedigree');
  pedigreeState.rows = rows;
  pedigreeState.byId = new Map(rows.map((r) => [r.id, r]));
  pedigreeState.childrenOf = pedigreeChildrenIndex(rows);
  if (!pedigreeState.byId.has(pedigreeState.selectedId)) pedigreeState.selectedId = null;
  if (pedigreeState.revealSelected && pedigreeState.selectedId) {
    pedigreeState.revealSelected = false;
    selectPedigreeAnimal(pedigreeState.selectedId, { reveal: true });
    return;
  }
  drawPedigreeTree();
  renderPedigreeDetail();
}

// Ma'lumotlar > Hayvonlar qatoridagi "Shajara" tugmasi.
function openPedigreeFor(animalId) {
  pedigreeState.selectedId = animalId;
  pedigreeState.revealSelected = true;
  setActiveView('reports');
  switchReportsTab('pedigree');
}

// Shajara kartasidan ona/otani belgilash (faqat shu ikkisi -
// PUT /api/livestock-animals/:id/parents).
const pedigreeParentsModalEl = document.getElementById('pedigree-parents-modal-overlay');
let pedigreeParentsAnimalId = null;

function closePedigreeParentsModal() {
  pedigreeParentsModalEl?.classList.add('hidden');
  pedigreeParentsAnimalId = null;
}

function openPedigreeParentsModal(animalId) {
  const row = pedigreeState.byId.get(animalId);
  if (!row || !pedigreeParentsModalEl) return;
  pedigreeParentsAnimalId = animalId;
  document.getElementById('pedigree-parents-animal').textContent = `${LIVESTOCK_SEX_LABELS[row.sex] || ''}: ${livestockAnimalLabel(row)}`;
  document.getElementById('pedigree-parents-mother').innerHTML = livestockParentOptionsHtml(pedigreeState.rows, row.id, 'qoy', row.mother_id);
  document.getElementById('pedigree-parents-father').innerHTML = livestockParentOptionsHtml(pedigreeState.rows, row.id, 'qochqor', row.father_id);
  document.getElementById('pedigree-parents-error').textContent = '';
  pedigreeParentsModalEl.classList.remove('hidden');
}

document.getElementById('pedigree-parents-form')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!pedigreeParentsAnimalId) return;
  const submitBtn = event.target.querySelector('button[type="submit"]');
  submitBtn.disabled = true;
  try {
    const value = (id) => document.getElementById(id).value;
    await apiRequest(`/api/livestock-animals/${pedigreeParentsAnimalId}/parents`, {
      method: 'PUT',
      body: JSON.stringify({
        motherId: value('pedigree-parents-mother') ? Number(value('pedigree-parents-mother')) : null,
        fatherId: value('pedigree-parents-father') ? Number(value('pedigree-parents-father')) : null,
      }),
    });
    const id = pedigreeParentsAnimalId;
    closePedigreeParentsModal();
    pedigreeState.selectedId = id;
    pedigreeState.revealSelected = true;
    await loadLivestockPedigree();
  } catch (error) {
    document.getElementById('pedigree-parents-error').textContent = error.message;
  } finally {
    submitBtn.disabled = false;
  }
});
document.getElementById('pedigree-parents-cancel')?.addEventListener('click', closePedigreeParentsModal);
document.getElementById('pedigree-parents-modal-close')?.addEventListener('click', closePedigreeParentsModal);
pedigreeParentsModalEl?.addEventListener('click', (event) => {
  if (event.target === pedigreeParentsModalEl) closePedigreeParentsModal();
});

// Barcha valyutalarni KOMPANIYA VALYUTASIGA aylantirish uchun "Kurs"
// ro'yxatidagi (currency_rates) kurslar bir marta olib kesh qilinadi -
// dashboard bir necha joyda shu kursdan foydalanadi (Kassa jami, Aktiv/Passiv
// jami). Qaysi valyutaga aylantirishni server hal qiladi
// (companies.base_currency_id), bu yerga tayyor koeffitsiyent keladi.
let exchangeRatesPromise = null;
async function fetchExchangeRates() {
  if (!exchangeRatesPromise) {
    exchangeRatesPromise = apiRequest('/api/exchange-rates').catch(() => []);
  }
  return exchangeRatesPromise;
}

function buildUsdConverter(rates) {
  const byId = new Map(rates.map((row) => [row.id, row]));
  return (amount, currencyId) => {
    const info = byId.get(currencyId);
    if (!info || info.rate == null) return null;
    return Number(amount) * Number(info.rate);
  };
}

// Jami summalar kompaniyaning asosiy valyutasida ko'rsatiladi (profil bilan
// birga keladi). Dollarga tanish "$1 234.56" ko'rinishi, so'mga "1 234.56
// so'm", qolganlariga nomdagi uch harfli kod ("1 234.56 EUR") ishlatiladi;
// kod ham topilmasa valyuta nomining o'zi yoziladi.
function baseCurrencyDisplay() {
  const name = currentProfile?.base_currency_name || '';
  const code = name.match(/\(([A-Z]{3})\)/)?.[1] || '';
  if (code === 'USD') return { prefix: '$', suffix: '' };
  if (code === 'UZS') return { prefix: '', suffix: " so'm" };
  if (code) return { prefix: '', suffix: ` ${code}` };
  return name ? { prefix: '', suffix: ` ${name}` } : { prefix: '$', suffix: '' };
}

function formatUsd(amount) {
  if (amount == null) return "Kurs yo'q";
  const sign = amount < 0 ? '-' : '';
  const { prefix, suffix } = baseCurrencyDisplay();
  return `${sign}${prefix}${amountFormatter.format(Math.abs(amount))}${suffix}`;
}

// Har bir turdagi qator (Kassa, Ombor qoldig'i, Debitorlik, Kreditorlik) bir
// nechta valyutada bo'lishi mumkin - shularning barchasi bitta yig'ma qatorga
// (kompaniya asosiy valyutasi - USD - hisobida) birlashtiriladi; bosilganda
// har bir valyutadagi asl summa va uning dollardagi qiymati ("summa /
// dollardagi qiymati") ochilib ko'rsatiladi.
function cashDetailRowHtml(currencyName, amount, usdValue) {
  const amountText =
    usdValue != null ? `${amountFormatter.format(amount)} / ${formatUsd(usdValue)}` : amountFormatter.format(amount);
  return html`
    <li class="compact-balance-row compact-balance-row-sub">
      <span class="compact-balance-row-label">${currencyName}</span>
      <span class="compact-balance-row-amount">${amountText}</span>
    </li>
  `;
}

// Har bir turdagi qator (Asosiy vositalar, Ombor qoldig'i, Kassa,
// kontragent turi bo'yicha haqqimiz/qarzimiz) bir nechta valyutada bo'lishi
// mumkin - shularning barchasi bitta yig'ma qatorga (USD) birlashtiriladi;
// bosilganda har bir valyutadagi asl summa ochilib ko'rsatiladi. Qiymati
// yo'q (bo'sh) qatorlar ham "0" bilan har doim ko'rsatiladi.
function collapsibleBalanceRowHtml(idSuffix, label, entries, toUsd) {
  const toggleId = `financial-balance-${idSuffix}-toggle`;
  const detailId = `financial-balance-${idSuffix}-detail`;
  if (!entries.length) {
    return {
      html: html`
        <li class="compact-balance-row">
          <span class="compact-balance-row-label">${label}</span>
          <span class="compact-balance-row-amount">0</span>
        </li>
      `,
      toggleId: null,
      detailId: null,
    };
  }
  let usdTotal = 0;
  let hasRate = true;
  entries.forEach((entry) => {
    // isDetail - ochib ko'rsatiladigan tafsilot qatori (masalan Ustav ichidagi
    // "Taqsimlanmagan foyda"ning tarkibi). U yuqoridagi qatorning ichida
    // allaqachon hisoblangani uchun jamiga QO'SHILMAYDI, faqat ko'rsatiladi.
    if (entry.isDetail) return;
    const usd = toUsd(entry.amount, entry.currencyId);
    if (usd == null) hasRate = false;
    else usdTotal += usd;
  });
  const detailHtml = entries
    .map((entry) => cashDetailRowHtml(entry.currencyName, entry.amount, toUsd(entry.amount, entry.currencyId)))
    .join('');
  const rowHtml = html`
    <li class="compact-balance-row compact-balance-row-toggle" id="${toggleId}">
      <span class="compact-balance-row-label">${label}</span>
      <span class="compact-balance-row-amount">${
        hasRate ? formatUsd(usdTotal) : amountFormatter.format(entries[0].amount)
      }</span>
    </li>
    <ul class="compact-balance-list compact-balance-sublist hidden" id="${detailId}">${raw(detailHtml)}</ul>
  `;
  return { html: rowHtml, toggleId, detailId };
}

// Manbasi bo'lmagan (yoki hozircha bo'sh) qatorlar uchun umumiy "0" ko'rinishi.
function staticZeroRowHtml(label) {
  return html`
    <li class="compact-balance-row">
      <span class="compact-balance-row-label">${label}</span>
      <span class="compact-balance-row-amount">0</span>
    </li>
  `;
}

// Kompaniya va Filial har doim foydalanuvchining o'ziga biriktirilgan
// (profildan olinadi, tanlab bo'lmaydi) - faqat Hudud (shu Filialning
// hududlari orasidan) o'zi tanlaydi.
let financialBalanceBranchesCache = [];
let financialBalanceRegionsCache = [];

// Kompaniya tanlanishi majburiy - Filial va Hudud shu kompaniyaga qarab
// kaskad tarzda (avval Filial, keyin Hudud) to'ldiriladi va ixtiyoriy bo'lib
// qoladi (tanlanmasa, shu kompaniyaning barcha filial/hududlari hisobga olinadi).
// Boshlang'ich qiymat sifatida foydalanuvchining o'z Kompaniya/Filiali
// avtomatik tanlab qo'yiladi, lekin bu tanlovni istalgan vaqt o'zgartirish
// mumkin (select'lar bloklanmagan).
async function populateFinancialBalanceFilters() {
  if (!financialBalanceCompanyFilterEl || financialBalanceCompanyFilterEl.dataset.loaded) return;
  const [companies, branches, regions] = await Promise.all([
    apiRequest('/api/companies'),
    apiRequest('/api/branches'),
    apiRequest('/api/regions'),
  ]);
  financialBalanceBranchesCache = branches;
  financialBalanceRegionsCache = regions;
  financialBalanceCompanyFilterEl.insertAdjacentHTML(
    'beforeend',
    companies.map((company) => html`<option value="${company.id}">${company.name}</option>`).join('')
  );
  financialBalanceCompanyFilterEl.dataset.loaded = 'true';

  if (currentProfile?.company_id) {
    financialBalanceCompanyFilterEl.value = String(currentProfile.company_id);
    populateCascadingSelect(
      financialBalanceBranchFilterEl,
      financialBalanceBranchesCache,
      currentProfile.company_id,
      currentProfile.branch_id,
      'Avval kompaniyani tanlang'
    );
    if (currentProfile.branch_id) {
      populateCascadingSelect(
        financialBalanceRegionFilterEl,
        financialBalanceRegionsCache,
        currentProfile.branch_id,
        currentProfile.region_id,
        'Avval filialni tanlang'
      );
    }
  }

  financialBalanceCompanyFilterEl.addEventListener('change', () => {
    populateCascadingSelect(
      financialBalanceBranchFilterEl,
      financialBalanceBranchesCache,
      financialBalanceCompanyFilterEl.value,
      null,
      'Avval kompaniyani tanlang'
    );
    populateCascadingSelect(financialBalanceRegionFilterEl, financialBalanceRegionsCache, '', null, 'Avval filialni tanlang');
    loadFinancialBalance();
  });
  financialBalanceBranchFilterEl.addEventListener('change', () => {
    populateCascadingSelect(
      financialBalanceRegionFilterEl,
      financialBalanceRegionsCache,
      financialBalanceBranchFilterEl.value,
      null,
      'Avval filialni tanlang'
    );
    loadFinancialBalance();
  });
  financialBalanceRegionFilterEl.addEventListener('change', () => loadFinancialBalance());
  if (financialBalanceDateFilterEl) {
    if (!financialBalanceDateFilterEl.value) financialBalanceDateFilterEl.value = todayDateInputValue();
    financialBalanceDateFilterEl.addEventListener('change', () => loadFinancialBalance());
  }
}

// ---------- Balans: mobil ilova bilan bir xil ko'rinish ----------
//
// Mobil (reports_screen.dart: _BalanceHero / _BalanceSide / _BalanceLine) ning
// web nusxasi: gradientli hero (Aktiv | Passiv jamlari + holat yorlig'i),
// so'ng har bir tomon uchun karta - rangli tarkib chizig'i, har bir moddaning
// ulushi, bosilganda tafsiloti; nolga teng moddalar bitta "N ta modda 0 ga
// teng" qatoriga yig'iladi. Summalar loadFinancialBalance() hisoblagan
// qiymatlarning o'zi - bu yerda faqat chiziladi.
const BALANCE_ROW_STYLES = {
  'Asosiy vositalar': ['briefcase', '#6366F1'],
  'Ombor qoldiqlari': ['box', '#F59E0B'],
  Kassa: ['wallet', '#10B981'],
  'Ta‘minotchilardan haqqimiz': ['truck', '#0EA5E9'],
  'Mijozlardan haqqimiz': ['tag', '#EC4899'],
  'Jismoniy shaxslardan haqqimiz': ['user', '#8B5CF6'],
  'Investorlardan haqqimiz': ['usersRound', '#14B8A6'],
  Ustav: ['scale', '#64748B'],
  'Ta‘minotchilardan qarzimiz': ['truck', '#0EA5E9'],
  'Mijozlardan qarzimiz': ['tag', '#EC4899'],
  'Jismoniy shaxslardan qarzimiz': ['user', '#8B5CF6'],
  'Investorlarga qarzimiz': ['usersRound', '#14B8A6'],
  'Investorlar kapitali': ['coin', '#F97316'],
};

function balanceRowModel(label, entries, toUsd) {
  let total = 0;
  let hasRate = true;
  entries.forEach((entry) => {
    if (entry.isDetail) return;
    const usd = toUsd(entry.amount, entry.currencyId);
    if (usd == null) hasRate = false;
    else total += usd;
  });
  const [icon, color] = BALANCE_ROW_STYLES[label] || ['tag', '#64748B'];
  const totalOrNull = entries.length ? (hasRate ? total : null) : 0;
  return {
    label,
    entries,
    total: totalOrNull,
    icon,
    color,
    isZero: !entries.length || (totalOrNull != null && Math.abs(totalOrNull) < 0.005),
    amountText:
      totalOrNull != null ? formatUsd(totalOrNull) : entries.length ? amountFormatter.format(entries[0].amount) : '0',
  };
}

function balanceSideHtml(side, rows, toUsd) {
  const nonZero = rows.filter((r) => !r.isZero);
  const zero = rows.filter((r) => r.isZero);
  const absSum = nonZero.reduce((s, r) => s + Math.abs(r.total ?? 0), 0);
  const share = (r) => (absSum > 0 && r.total != null ? Math.abs(r.total) / absSum : null);

  const bar = absSum
    ? html`<div class="fb-comp">
        ${nonZero
          .filter((r) => r.total != null && Math.abs(r.total) > 0)
          .map(
            (r) =>
              html`<span class="fb-comp-seg" data-w="${(share(r) * 100).toFixed(2)}" style="background:${r.color}" title="${r.label}: ${(
                share(r) * 100
              ).toFixed(1)}%"></span>`
          )}
      </div>`
    : '';

  const lines = nonZero.map((r) => {
    const s = share(r);
    return html`
      <div class="fb-line" style="--c:${r.color}">
        <button type="button" class="fb-line-head" aria-expanded="false">
          <span class="fb-line-ico">${ICONS[r.icon]}</span>
          <span class="fb-line-main">
            <span class="fb-line-top">
              <span class="fb-line-label">${r.label}</span>
              <span class="fb-line-amount ${r.total != null && r.total < 0 ? 'neg' : ''}">${r.amountText}</span>
            </span>
            <span class="fb-line-bottom">
              <span class="fb-line-track"><span class="fb-line-fill" data-w="${s == null ? 0 : (s * 100).toFixed(2)}"></span></span>
              <span class="fb-line-pct">${s == null ? '' : `${Math.round(s * 100)}%`}</span>
              <span class="fb-chev" aria-hidden="true"></span>
            </span>
          </span>
        </button>
        <div class="fb-line-detail" hidden>
          ${r.entries.map((entry) => {
            const usd = toUsd(entry.amount, entry.currencyId);
            return html`<div class="fb-entry">
              <span class="fb-entry-label">${entry.currencyName}</span>
              <span class="fb-entry-amount">
                ${amountFormatter.format(entry.amount)}
                ${usd != null ? html`<small>${formatUsd(usd)}</small>` : ''}
              </span>
            </div>`;
          })}
        </div>
      </div>
    `;
  });

  const zeroBlock = zero.length
    ? html`
        <div class="fb-zero">
          <button type="button" class="fb-zero-head" aria-expanded="false">
            <span class="fb-zero-ico" aria-hidden="true">−</span>
            <span class="fb-zero-label">${zero.length} ta modda 0 ga teng</span>
            <span class="fb-chev" aria-hidden="true"></span>
          </button>
          <div class="fb-zero-list" hidden>
            ${zero.map(
              (r) => html`<div class="fb-zero-row" style="--c:${r.color}">
                <span class="fb-zero-row-ico">${ICONS[r.icon]}</span>
                <span>${r.label}</span>
                <strong>0</strong>
              </div>`
            )}
          </div>
        </div>
      `
    : '';

  return html`
    <section class="fb-side ${side.cls}">
      <header class="fb-side-head">
        <span class="fb-side-badge" style="background:linear-gradient(135deg, ${side.gradient[0]}, ${side.gradient[1]})">${ICONS[side.icon]}</span>
        <span class="fb-side-titles">
          <strong style="color:${side.gradient[0]}">${side.title}</strong>
          <small>${side.subtitle}</small>
        </span>
        <span class="fb-side-total" style="color:${side.gradient[0]}">${side.total == null ? "Kurs yo'q" : formatUsd(side.total)}</span>
      </header>
      ${bar}
      <div class="fb-lines">${lines}</div>
      ${zeroBlock}
    </section>
  `;
}

// Hero'dagi jamlar 0 dan hisoblab chiqadi (mobil AnimatedAmount kabi).
function animateBalanceAmount(el, target) {
  if (!el) return;
  const start = performance.now();
  const duration = 1100;
  const step = (now) => {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = formatUsd(target * eased);
    if (t < 1) requestAnimationFrame(step);
    else el.textContent = formatUsd(target);
  };
  requestAnimationFrame(step);
}

function renderModernBalance(container, { aktivModel, passivModel, toUsd, aktivTotal, passivTotal, hasRate }) {
  if (!container) return;
  const aktivRows = aktivModel.map(([label, entries]) => balanceRowModel(label, entries, toUsd));
  const passivRows = passivModel.map(([label, entries]) => balanceRowModel(label, entries, toUsd));
  const diff = aktivTotal - passivTotal;
  const balanced = Math.abs(diff) < 0.01;

  container.innerHTML = html`
    <div class="fb-hero">
      <div class="fb-hero-figs">
        <div class="fb-hero-fig">
          <span class="fb-hero-cap">${ICONS.kirim} AKTIV</span>
          <strong class="fb-hero-amt" id="fb-hero-aktiv">${hasRate ? formatUsd(0) : "Kurs yo'q"}</strong>
        </div>
        <span class="fb-hero-div" aria-hidden="true"></span>
        <div class="fb-hero-fig">
          <span class="fb-hero-cap">${ICONS.scale} PASSIV</span>
          <strong class="fb-hero-amt" id="fb-hero-passiv">${hasRate ? formatUsd(0) : "Kurs yo'q"}</strong>
        </div>
      </div>
      ${hasRate
        ? html`<span class="fb-hero-pill ${balanced ? 'ok' : 'bad'}">
            ${balanced ? "✓ Balans to'g'ri: Aktiv = Passiv" : `⚠ Farq: ${formatUsd(diff)} (hisobga olinmagan)`}
          </span>`
        : ''}
    </div>
    <div class="fb-sides">
      ${balanceSideHtml(
        {
          cls: 'aktiv',
          title: 'Aktiv',
          subtitle: "Kompaniya egalik qiladigan mablag'lar",
          icon: 'kirim',
          gradient: ['#047857', '#10B981'],
          total: hasRate ? aktivTotal : null,
        },
        aktivRows,
        toUsd
      )}
      ${balanceSideHtml(
        {
          cls: 'passiv',
          title: 'Passiv',
          subtitle: 'Manbalar va majburiyatlar',
          icon: 'scale',
          gradient: ['#C2410C', '#FB923C'],
          total: hasRate ? passivTotal : null,
        },
        passivRows,
        toUsd
      )}
    </div>
  `.toString();

  // Qatorlar va "0 ga teng" bloki ochilib-yopiladi.
  container.querySelectorAll('.fb-line-head, .fb-zero-head').forEach((btn) => {
    btn.addEventListener('click', () => {
      const detail = btn.nextElementSibling;
      const open = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', String(open));
      if (detail) detail.hidden = !open;
    });
  });

  // Chiziqlar 0 dan o'sib chiqadi.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      container.querySelectorAll('[data-w]').forEach((el) => {
        el.style.width = `${el.dataset.w}%`;
      });
    })
  );
  if (hasRate) {
    animateBalanceAmount(container.querySelector('#fb-hero-aktiv'), aktivTotal);
    animateBalanceAmount(container.querySelector('#fb-hero-passiv'), passivTotal);
  }
}

async function loadFinancialBalance() {
  if (!financialBalanceAktivEl || !financialBalancePassivEl || !financialBalanceEmptyEl) return;
  await populateFinancialBalanceFilters();

  const companyId = financialBalanceCompanyFilterEl?.value || '';
  if (!companyId) {
    financialBalanceSelectCompanyHintEl?.classList.remove('hidden');
    financialBalanceContentEl?.classList.add('hidden');
    return;
  }
  financialBalanceSelectCompanyHintEl?.classList.add('hidden');
  financialBalanceContentEl?.classList.remove('hidden');

  const branchId = financialBalanceBranchFilterEl?.value || '';
  const regionId = financialBalanceRegionFilterEl?.value || '';
  const asOfDate = financialBalanceDateFilterEl?.value || '';
  const params = new URLSearchParams();
  params.set('companyId', companyId);
  if (branchId) params.set('branchId', branchId);
  if (regionId) params.set('regionId', regionId);
  if (asOfDate) params.set('asOfDate', asOfDate);

  const [balance, rates] = await Promise.all([
    apiRequest(`/api/reports/financial-balance?${params.toString()}`),
    fetchExchangeRates(),
  ]);
  const rows = balance.rows;
  const counterpartyRows = balance.counterpartyRows;
  const fixedAssetRows = balance.fixedAssetRows || [];
  const fixedAssetDetailRows = balance.fixedAssetDetailRows || [];
  const cashRegisterRows = balance.cashRegisterRows || [];
  const profitRows = balance.profitRows || [];
  const stockRowsBySource = balance.stockRows || [];
  const investorCapitalRows = balance.investorCapitalRows || [];
  const openingRows = balance.openingRows || [];
  const toUsd = buildUsdConverter(rates);

  // "Asosiy vositalar" ustiga bosilganda VALYUTA emas, HAR BIR vositaning
  // o'zi ko'rsatiladi - amortizatsiya qanday hisoblanganini (xarid summasi,
  // muddat, to'plangan eskirish) foydalanuvchi darrov ko'rsin, faqat yig'ma
  // qoldiq qiymatiga ishonib o'tirmasin.
  const fixedAssetEntries = fixedAssetDetailRows.map((row) => ({
    currencyId: row.currency_id,
    currencyName: `${row.fixed_asset_name} (xarid ${amountFormatter.format(row.purchase_amount)} ${row.currency_name}, ${row.useful_life_months} oy, eskirgan ${amountFormatter.format(row.accumulated_depreciation)})`,
    amount: row.book_value,
  }));

  // "Ustav" (batafsil izoh server.js'dagi computeEquityComponents ustida).
  // "Ochilish qoldig'i" - "Boshlang'ich qoldiq" hujjatlarining (kassa/asosiy
  // vosita/kontragent qarzi/investor qoldig'i) Aktivga yozilgan qismiga
  // qarshi yozuv - buni Ustav/Passiv jamiga qo'shmasdan yashirish "Balans
  // farqi"ni doimiy, foydalanuvchiga tushunarsiz noldan farqli summaga
  // aylantirgani uchun (masalan amortizatsiyani o'chirgandan keyin bu farq
  // kattalashib ketdi) 2026-10-20 da qaytarildi - endi har doim ko'rsatiladi
  // va jamiga qo'shiladi.
  // "Kapital kirim" bu yerda YO'Q - u Passivda "Investorlar kapitali" nomi
  // bilan alohida, investor bo'yicha qator sifatida ko'rsatiladi (pastda),
  // ikki marta hisoblanmasligi uchun.
  // "Taqsimlanmagan foyda/zarar" - server.js'da ALLAQACHON "Foyda taqsimoti"
  // orqali investorlarga chiqarilgan qism ayirilgan holda keladi (profitRows),
  // ya'ni bu doim HOZIRGI qoldiqni ko'rsatadi - butun summa taqsimlansa,
  // qator 0 ga tushib butunlay ko'rinmay qoladi (alohida "Investorlarga
  // taqsimlangan" manfiy qator endi kerak emas - ikkalasi allaqachon bitta
  // qatorda birlashtirilgan).
  // Bir nechta valyutada bir xil label ("Taqsimlanmagan zarar"/"Ochilish
  // qoldig'i") ikki marta takrorlanishi mumkin - "Ustav" bitta tekis ro'yxat
  // bo'lgani uchun (valyuta bo'yicha alohida sarlavha yo'q), bu ikkita
  // mustaqil valyutani BITTA guruh deb o'qib qo'yish xavfini tug'diradi
  // (foydalanuvchi: "Yuk tashish foydasi valyuta ayirboshlash foydasiga
  // aylanib qolayabdi" - aslida ikkisi ikki xil valyutaning alohida
  // qatorlari edi). Shuning uchun valyuta nomi qavs ichida qo'shiladi.
  const capitalEntries = [
    ...openingRows
      .filter((row) => Number(row.opening) !== 0)
      .map((row) => ({
        currencyId: row.currency_id,
        currencyName: `Ochilish qoldig'i${row.currency_name ? ` (${row.currency_name})` : ''}`,
        amount: row.opening,
      })),
    // 2026-10-21, foydalanuvchi so'rovi: tarkibiy tafsilot qatorlari (Savdo/
    // Chorva/Yuk tashish/Boshqa daromad/Valyuta ayirboshlash/Amortizatsiya)
    // BUTUNLAY olib tashlandi - faqat yakuniy "Taqsimlanmagan foyda/zarar"
    // summasi ko'rsatiladi (xuddi "Xarajatlar" kabi, u ham ilgari shu
    // sababdan yashirilgan edi). Hisoblashga ta'siri yo'q - bu faqat
    // KO'RSATISH, sub-summalar netProfit'ga allaqachon qo'shilgan.
    ...profitRows
      .filter((row) => Number(row.profit) !== 0)
      .map((row) => ({
        currencyId: row.currency_id,
        currencyName: `${Number(row.profit) < 0 ? 'Taqsimlanmagan zarar' : 'Taqsimlanmagan foyda'}${
          row.currency_name ? ` (${row.currency_name})` : ''
        }`,
        amount: row.profit,
      })),
  ];

  // Debitorlik/Kreditorlik ustiga bosilganda valyuta emas, qaysi kontragentda
  // (nomi bilan) ekanligi ko'rsatiladi: musbat balans = kontragent bizga
  // qarzdor (haqqimiz), manfiy balans = biz kontragentga qarzdormiz.
  const entriesForCounterpartyType = (counterpartyType, field) =>
    counterpartyRows
      .filter((row) => row.counterparty_type === counterpartyType)
      .filter((row) => (field === 'receivable' ? Number(row.balance) > 0 : Number(row.balance) < 0))
      .map((row) => ({
        currencyId: row.currency_id,
        currencyName: row.counterparty_name,
        amount: field === 'receivable' ? row.balance : -row.balance,
      }));

  // "Ombor qoldiqlari" ustiga bosilganda valyuta emas, Mahsulot va Partiya
  // qoldig'i alohida-alohida ko'rsatiladi (har biri o'z valyutasi bilan).
  const STOCK_SOURCE_LABELS = { mahsulot: 'Mahsulot', partiya: 'Partiya' };
  const stockEntries = stockRowsBySource
    .filter((row) => Number(row.stock) !== 0)
    .map((row) => ({
      currencyId: row.currency_id,
      currencyName: `${STOCK_SOURCE_LABELS[row.source_type] || row.source_type} (${row.currency_name})`,
      amount: row.stock,
    }));

  // "Kassa" ustiga bosilganda valyuta emas, qaysi kassa registrida qancha
  // pul borligi ko'rsatiladi.
  const cashRegisterEntries = cashRegisterRows
    .filter((row) => Number(row.balance) !== 0)
    .map((row) => ({ currencyId: row.currency_id, currencyName: row.name, amount: row.balance }));

  // "Investorlar kapitali" ustiga bosilganda valyuta emas, qaysi investor
  // qancha kapital (investitsiya) kiritgani ko'rsatiladi. Bu "Investorlarga
  // qarzimiz"dan ATAYIN alohida - u yerdagi summa foyda ulushi bo'yicha
  // erkin, bu yerdagi esa qulflangan investitsiya.
  const investorCapitalEntries = investorCapitalRows
    .filter((row) => Number(row.capital) !== 0)
    .map((row) => ({ currencyId: row.currency_id, currencyName: row.investor_name, amount: row.capital }));

  const fixedAssetRow = collapsibleBalanceRowHtml('fixed-assets', 'Asosiy vositalar', fixedAssetEntries, toUsd);
  const stockRow = collapsibleBalanceRowHtml('stock', 'Ombor qoldiqlari', stockEntries, toUsd);
  const cashRow = collapsibleBalanceRowHtml('cash', 'Kassa', cashRegisterEntries, toUsd);
  const supplierReceivableRow = collapsibleBalanceRowHtml(
    'receivable-supplier',
    'Ta‘minotchilardan haqqimiz',
    entriesForCounterpartyType('supplier', 'receivable'),
    toUsd
  );
  const customerReceivableRow = collapsibleBalanceRowHtml(
    'receivable-customer',
    'Mijozlardan haqqimiz',
    entriesForCounterpartyType('customer', 'receivable'),
    toUsd
  );
  const individualReceivableRow = collapsibleBalanceRowHtml(
    'receivable-individual',
    'Jismoniy shaxslardan haqqimiz',
    entriesForCounterpartyType('individual', 'receivable'),
    toUsd
  );
  const investorReceivableRow = collapsibleBalanceRowHtml(
    'receivable-investor',
    'Investorlardan haqqimiz',
    entriesForCounterpartyType('investor', 'receivable'),
    toUsd
  );
  const supplierPayableRow = collapsibleBalanceRowHtml(
    'payable-supplier',
    'Ta‘minotchilardan qarzimiz',
    entriesForCounterpartyType('supplier', 'payable'),
    toUsd
  );
  const customerPayableRow = collapsibleBalanceRowHtml(
    'payable-customer',
    'Mijozlardan qarzimiz',
    entriesForCounterpartyType('customer', 'payable'),
    toUsd
  );
  const individualPayableRow = collapsibleBalanceRowHtml(
    'payable-individual',
    'Jismoniy shaxslardan qarzimiz',
    entriesForCounterpartyType('individual', 'payable'),
    toUsd
  );
  const investorPayableRow = collapsibleBalanceRowHtml(
    'payable-investor',
    'Investorlarga qarzimiz',
    entriesForCounterpartyType('investor', 'payable'),
    toUsd
  );
  const investorCapitalRow = collapsibleBalanceRowHtml('investor-capital', 'Investorlar kapitali', investorCapitalEntries, toUsd);

  const capitalRow = capitalEntries.length
    ? collapsibleBalanceRowHtml('capital', 'Ustav', capitalEntries, toUsd)
    : { html: staticZeroRowHtml('Ustav'), toggleId: null, detailId: null };

  const aktivRows = [
    fixedAssetRow,
    stockRow,
    cashRow,
    supplierReceivableRow,
    customerReceivableRow,
    individualReceivableRow,
    investorReceivableRow,
  ];
  const passivRows = [
    capitalRow,
    supplierPayableRow,
    customerPayableRow,
    individualPayableRow,
    investorPayableRow,
    investorCapitalRow,
  ];
  const aktivHtml = aktivRows.map((row) => row.html).join('');
  const passivHtml = passivRows.map((row) => row.html).join('');

  // Yangi (mobil uslubidagi) ko'rinish uchun xuddi shu moddalar va ularning
  // yozuvlari - tartib va nomlar yuqoridagi qatorlar bilan bir xil.
  const aktivModel = [
    ['Asosiy vositalar', fixedAssetEntries],
    ['Ombor qoldiqlari', stockEntries],
    ['Kassa', cashRegisterEntries],
    ['Ta‘minotchilardan haqqimiz', entriesForCounterpartyType('supplier', 'receivable')],
    ['Mijozlardan haqqimiz', entriesForCounterpartyType('customer', 'receivable')],
    ['Jismoniy shaxslardan haqqimiz', entriesForCounterpartyType('individual', 'receivable')],
    ['Investorlardan haqqimiz', entriesForCounterpartyType('investor', 'receivable')],
  ];
  const passivModel = [
    ['Ustav', capitalEntries],
    ['Ta‘minotchilardan qarzimiz', entriesForCounterpartyType('supplier', 'payable')],
    ['Mijozlardan qarzimiz', entriesForCounterpartyType('customer', 'payable')],
    ['Jismoniy shaxslardan qarzimiz', entriesForCounterpartyType('individual', 'payable')],
    ['Investorlarga qarzimiz', entriesForCounterpartyType('investor', 'payable')],
    ['Investorlar kapitali', investorCapitalEntries],
  ];

  financialBalanceAktivEl.innerHTML = aktivHtml;
  financialBalancePassivEl.innerHTML = passivHtml;

  [...aktivRows, ...passivRows].forEach(({ toggleId, detailId }) => {
    if (!toggleId) return;
    document.getElementById(toggleId)?.addEventListener('click', () => {
      document.getElementById(detailId)?.classList.toggle('hidden');
    });
  });

  if (!aktivHtml && !passivHtml) {
    financialBalanceEmptyEl.classList.remove('hidden');
  } else {
    financialBalanceEmptyEl.classList.add('hidden');
  }

  if (financialBalanceAktivUsdEl && financialBalancePassivUsdEl) {
    let aktivTotal = 0;
    let passivTotal = 0;
    let hasRate = false;
    rows.forEach((row) => {
      const cashReceivable = Number(row.cash) + Number(row.stock) + Number(row.receivable);
      const aktivUsd = toUsd(cashReceivable, row.currency_id);
      const passivUsd = toUsd(row.payable, row.currency_id);
      if (aktivUsd != null) {
        aktivTotal += aktivUsd;
        hasRate = true;
      }
      if (passivUsd != null) {
        passivTotal += passivUsd;
        hasRate = true;
      }
    });
    fixedAssetRows.forEach((row) => {
      const usd = toUsd(row.fixed_assets, row.currency_id);
      if (usd != null) {
        aktivTotal += usd;
        hasRate = true;
      }
    });
    // Ochilish qoldig'i - Ustav jamiga qo'shiladi (2026-10-20 da qaytarildi,
    // yuqoridagi capitalEntries izohiga qarang) - buning aksi "Balans farqi"ni
    // doimiy, chalkash summaga aylantirardi.
    openingRows.forEach((row) => {
      const usd = toUsd(row.opening, row.currency_id);
      if (usd != null) {
        passivTotal += usd;
        hasRate = true;
      }
    });
    // Investorlar kapitali - endi Ustav ichida emas, alohida Passiv qatori
    // sifatida, lekin jamiga (Aktiv = Passiv tekshiruvi uchun) baribir
    // qo'shiladi - faqat KO'RSATILISHI o'zgardi, summa emas.
    investorCapitalRows.forEach((row) => {
      const usd = toUsd(row.capital, row.currency_id);
      if (usd != null) {
        passivTotal += usd;
        hasRate = true;
      }
    });
    // profitRows.profit endi server.js'da allaqachon "Foyda taqsimoti" orqali
    // chiqarilgan qism ayirilgan holda keladi - alohida "distributed" qatori
    // endi kerak emas (ikkalasi bitta qatorda birlashtirilgan).
    profitRows.forEach((row) => {
      const usd = toUsd(row.profit, row.currency_id);
      if (usd != null) {
        passivTotal += usd;
        hasRate = true;
      }
    });
    financialBalanceAktivUsdEl.textContent = hasRate ? formatUsd(aktivTotal) : "Kurs yo'q";
    financialBalancePassivUsdEl.textContent = hasRate ? formatUsd(passivTotal) : "Kurs yo'q";

    if (financialBalanceDiffEl) {
      if (hasRate && (aktivHtml || passivHtml)) {
        // Bu qator ILGARI "sof foyda/zarar" deb atalardi, lekin aslida u
        // hech qachon foyda bo'lmagan - u Ustavga yozilmay qolgan summa edi
        // (asosan xarajatlar). Endi Ustav to'liq hisoblanadi, shuning uchun
        // farq NOL bo'lishi kerak; nol bo'lmasa - bu haqiqiy xato belgisi.
        const diff = aktivTotal - passivTotal;
        financialBalanceDiffEl.textContent =
          Math.abs(diff) < 0.01
            ? 'Balans to‘g‘ri: Aktiv = Passiv'
            : `Balans farqi (hisobga olinmagan summa): ${formatUsd(diff)}`;
        financialBalanceDiffEl.classList.toggle('balance-diff-warning', Math.abs(diff) >= 0.01);
        financialBalanceDiffEl.classList.remove('hidden');
      } else {
        financialBalanceDiffEl.classList.add('hidden');
      }
    }
    renderModernBalance(document.getElementById('financial-balance-modern'), {
      aktivModel,
      passivModel,
      toUsd,
      aktivTotal,
      passivTotal,
      hasRate,
    });
  }
}

async function loadExchangeRates() {
  if (!topbarRatesEl) return;
  const rows = await fetchExchangeRates();
  const displayRows = rows.filter((row) => row.code && row.code !== 'UZS' && row.rate != null);
  topbarRatesEl.innerHTML = displayRows
    .map(
      (row) => html`
      <span class="rate-chip" title="${row.date ? row.date + ' holatiga (CBU)' : ''}">
        ${ICONS.coin}
        <span>${row.code} ${amountFormatter.format(row.rate)}</span>
      </span>
    `
    )
    .join('');
}

// ---------- Dashboard: umumiy ko'rinish (KPI, grafiklar) ----------
//
// Hamma summalar kompaniya valyutasiga /api/exchange-rates kurslari bilan
// o'giriladi (Kassalar qoldig'i bilan bir xil manba - ikki raqam mos qolsin).
// Kursi yo'q valyutadagi summa yig'indiga qo'shilmaydi va kartada
// "Kurs yo'q valyuta bor" belgisi chiqadi - noto'g'ri jami ko'rsatgandan
// ko'ra shunisi halol. Grafiklar kutubxonasiz, qo'lda chizilgan SVG.

const DASH_PERIOD_STORAGE_KEY = 'kassa.dashPeriodDays';
const DASH_SERIES = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#6250d6'];
const DASH_OTHER_COLOR = '#a9b8bd';
const UZ_MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const UZ_MONTHS_SHORT = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];
const UZ_WEEKDAYS = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];

let dashPeriodDays = 30;
try {
  const saved = Number(localStorage.getItem(DASH_PERIOD_STORAGE_KEY));
  if ([7, 30, 90, 365].includes(saved)) dashPeriodDays = saved;
} catch (error) {
  // localStorage yo'q - standart 30 kun.
}
let dashLastRender = null;
let dashTips = [];
let dashLoadSeq = 0;

function dashIsoDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function dashParseIso(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function dashAddDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function dashDayLabel(iso) {
  const d = dashParseIso(iso);
  return `${d.getDate()}-${UZ_MONTHS_SHORT[d.getMonth()]}`;
}

function dashCssVar(name, fallback) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

// O'qda va kartalarda ixcham summa: 950 / 12.5 ming / 3.4 mln / 1.2 mlrd.
function dashCompactNumber(amount) {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  const trim = (n) => (n >= 100 ? Math.round(n).toString() : n.toFixed(1).replace(/\.0$/, ''));
  let body;
  if (abs >= 1e9) body = `${trim(abs / 1e9)} mlrd`;
  else if (abs >= 1e6) body = `${trim(abs / 1e6)} mln`;
  else if (abs >= 1e4) body = `${trim(abs / 1e3)} ming`;
  else body = amountFormatter.format(Math.round(abs));
  return { sign, body };
}

function dashCompact(amount) {
  const { sign, body } = dashCompactNumber(amount);
  const { prefix, suffix } = baseCurrencyDisplay();
  return `${sign}${prefix}${body}${suffix}`;
}

function dashNiceMax(value) {
  if (value <= 0) return 1;
  const exp = 10 ** Math.floor(Math.log10(value));
  const f = value / exp;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * exp;
}

function dashTip(content) {
  dashTips.push(content);
  return dashTips.length - 1;
}

function dashTipHtml(title, rows) {
  return html`
    <p class="dash-tip-title">${title}</p>
    ${rows.map(
      (row) => html`
        <p class="dash-tip-row">
          ${row.color ? html`<i class="dash-tip-key" style="background:${row.color}"></i>` : ''}
          <span>${row.label}</span><strong>${row.value}</strong>
        </p>
      `
    )}
  `;
}

function dashDelta(current, previous, upIsGood) {
  if (!previous) return current ? html`<span class="dash-delta neutral">Yangi</span>` : '';
  const pct = ((current - previous) / Math.abs(previous)) * 100;
  if (!Number.isFinite(pct)) return '';
  const up = pct >= 0;
  const cls = Math.abs(pct) < 0.5 ? 'neutral' : up === upIsGood ? 'good' : 'bad';
  const shown = Math.abs(pct) >= 1000 ? '999+' : Math.abs(pct).toFixed(Math.abs(pct) < 10 ? 1 : 0);
  return html`<span class="dash-delta ${cls}">${up ? '↑' : '↓'} ${shown}%</span>`;
}

function dashSparkline(values, color) {
  if (values.length < 2 || values.every((v) => v === values[0])) return '';
  const w = 120;
  const h = 34;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 3 - ((v - min) / span) * (h - 6)]);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
  const area = `${line} L${w} ${h} L0 ${h} Z`;
  return raw(`<svg class="dash-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
    <path d="${area}" fill="${color}" opacity="0.14"/>
    <path d="${line}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
  </svg>`);
}

// Kunlik qatorlarni davr bo'laklariga (kun / hafta / oy) yig'adi.
function dashBuckets(fromIso, toIso, days) {
  const from = dashParseIso(fromIso);
  const to = dashParseIso(toIso);
  const buckets = [];
  if (days <= 31) {
    for (let d = new Date(from); d <= to; d = dashAddDays(d, 1)) {
      const iso = dashIsoDate(d);
      buckets.push({ start: iso, end: iso, label: dashDayLabel(iso), title: `${d.getDate()}-${UZ_MONTHS[d.getMonth()]}, ${UZ_WEEKDAYS[d.getDay()]}` });
    }
  } else if (days <= 120) {
    for (let d = new Date(from); d <= to; d = dashAddDays(d, 7)) {
      const endDate = dashAddDays(d, 6) > to ? to : dashAddDays(d, 6);
      const s = dashIsoDate(d);
      const e = dashIsoDate(endDate);
      buckets.push({ start: s, end: e, label: dashDayLabel(s), title: `${dashDayLabel(s)} – ${dashDayLabel(e)}` });
    }
  } else {
    let d = new Date(from.getFullYear(), from.getMonth(), 1);
    while (d <= to) {
      const monthEnd = new Date(d.getFullYear(), d.getMonth() + 1, 0);
      const month = UZ_MONTHS[d.getMonth()];
      buckets.push({
        start: dashIsoDate(d < from ? from : d),
        end: dashIsoDate(monthEnd > to ? to : monthEnd),
        label: UZ_MONTHS_SHORT[d.getMonth()],
        title: `${month[0].toUpperCase()}${month.slice(1)} ${d.getFullYear()}`,
      });
      d = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    }
  }
  return buckets.map((b) => ({ ...b, kirim: 0, chiqim: 0 }));
}

// opts.full / opts.compact - summa formatlari (standart: kompaniya valyutasi).
// Hisobotlardagi "Kassa oqimi" grafigi shu funksiyani o'z valyutasi bilan
// chaqiradi.
function renderDashFlowChart(container, buckets, opts = {}) {
  const fmtFull = opts.full || formatUsd;
  const fmtCompact = opts.compact || dashCompact;
  const hasData = buckets.some((b) => b.kirim || b.chiqim);
  if (!hasData) {
    container.innerHTML = html`<div class="dash-empty-chart">Bu davrda kirim yoki chiqim yo'q.</div>`.toString();
    return;
  }
  // Balandlik kartaga moslashadi (Dashboard ekranga to'liq sig'ishi uchun) -
  // o'lchashdan oldin eski grafik olib tashlanadi, u o'lchamga ta'sir qilmasin.
  container.innerHTML = '';
  const width = Math.max(container.clientWidth || 640, 300);
  const height = Math.max(100, container.clientHeight || 270);
  const pad = { top: 14, right: 8, bottom: 28, left: 70 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const rawMax = Math.max(...buckets.map((b) => Math.max(b.kirim, b.chiqim)), 0);
  const rawMin = Math.min(0, ...buckets.map((b) => b.kirim - b.chiqim));
  const tickStep = dashNiceMax((rawMax - rawMin) / 4 || 1);
  const maxVal = Math.max(tickStep, Math.ceil(rawMax / tickStep) * tickStep);
  // Juda kichik manfiy sof oqim uchun butun bir manfiy qator qo'shilmaydi.
  const minVal = rawMin < -tickStep * 0.15 ? Math.floor(rawMin / tickStep) * tickStep : 0;
  const y = (v) => pad.top + ((maxVal - v) / (maxVal - minVal)) * plotH;
  const band = plotW / buckets.length;
  const barW = Math.max(2, Math.min(18, (band - 6) / 2));
  const inColor = dashCssVar('--dash-in', '#16a34a');
  const outColor = dashCssVar('--dash-out', '#e34948');
  const netColor = dashCssVar('--dash-net', '#2a78d6');

  const ticks = [];
  for (let t = minVal; t <= maxVal + tickStep / 2; t += tickStep) ticks.push(Math.abs(t) < tickStep / 1e6 ? 0 : t);
  const grid = ticks
    .map(
      (t) => `<line x1="${pad.left}" x2="${width - pad.right}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}" class="${Math.abs(t) < 1e-9 ? 'dash-axis-zero' : 'dash-gridline'}"/>
      <text x="${pad.left - 10}" y="${(y(t) + 4).toFixed(1)}" text-anchor="end" class="dash-axis-text">${escapeHtml(fmtCompact(t))}</text>`
    )
    .join('');

  // Barcha yorliqlar sig'maydi - har n-chisini ko'rsatamiz.
  const labelEvery = Math.ceil(buckets.length / Math.max(1, Math.floor(plotW / 56)));
  const zeroY = y(0);
  const roundedBar = (x, top, w, color) => {
    const h = zeroY - top;
    if (h < 0.5) return '';
    const r = Math.min(4, w / 2, h);
    return `<path d="M${x.toFixed(1)} ${zeroY.toFixed(1)} V${(top + r).toFixed(1)} Q${x.toFixed(1)} ${top.toFixed(1)} ${(x + r).toFixed(1)} ${top.toFixed(1)} H${(x + w - r).toFixed(1)} Q${(x + w).toFixed(1)} ${top.toFixed(1)} ${(x + w).toFixed(1)} ${(top + r).toFixed(1)} V${zeroY.toFixed(1)} Z" fill="${color}"/>`;
  };

  let bands = '';
  let bars = '';
  let hits = '';
  let labels = '';
  const netPts = [];
  buckets.forEach((b, i) => {
    const x0 = pad.left + band * i;
    const cx = x0 + band / 2;
    bands += `<rect class="dash-band" data-band="${i}" x="${x0.toFixed(1)}" y="${pad.top}" width="${band.toFixed(1)}" height="${plotH}" rx="6"/>`;
    bars += roundedBar(cx - barW - 1, y(b.kirim), barW, inColor);
    bars += roundedBar(cx + 1, y(b.chiqim), barW, outColor);
    netPts.push([cx, y(b.kirim - b.chiqim)]);
    const tipId = dashTip(
      dashTipHtml(b.title, [
        { label: 'Kirim', value: fmtFull(b.kirim), color: inColor },
        { label: 'Chiqim', value: fmtFull(b.chiqim), color: outColor },
        { label: 'Sof oqim', value: fmtFull(b.kirim - b.chiqim), color: netColor },
      ])
    );
    hits += `<rect data-tip="${tipId}" data-hover-band="${i}" x="${x0.toFixed(1)}" y="${pad.top}" width="${band.toFixed(1)}" height="${plotH}" fill="transparent"/>`;
    if (i % labelEvery === 0) {
      labels += `<text x="${cx.toFixed(1)}" y="${height - 8}" text-anchor="middle" class="dash-axis-text">${escapeHtml(b.label)}</text>`;
    }
  });
  const netPath = netPts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
  const netDots =
    buckets.length <= 31
      ? netPts.map((p) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="4" fill="${netColor}" stroke="#fff" stroke-width="2"/>`).join('')
      : '';

  container.innerHTML = `<svg class="dash-svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Pul oqimi grafigi">
    ${grid}
    <g>${bands}</g>
    <g>${bars}</g>
    <path d="${netPath}" fill="none" stroke="${netColor}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    ${netDots}
    ${labels}
    ${hits}
  </svg>`;
}

function renderDashDonut(container, items, total) {
  if (!items.length || total <= 0) {
    container.innerHTML = html`<div class="dash-empty-chart">Kassada qoldiq yo'q.</div>`.toString();
    return;
  }
  const size = 176;
  const r = 70;
  const stroke = 22;
  const c = 2 * Math.PI * r;
  const gap = items.length > 1 ? 3 : 0;
  let offset = 0;
  const segs = items
    .map((item) => {
      const len = (item.value / total) * c;
      const dash = Math.max(0.5, len - gap);
      const tipId = dashTip(
        dashTipHtml(item.label, [
          { label: 'Qoldiq', value: formatUsd(item.value), color: item.color },
          { label: 'Ulushi', value: `${((item.value / total) * 100).toFixed(1)}%` },
        ])
      );
      const seg = `<circle class="dash-donut-seg" data-tip="${tipId}" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${item.color}" stroke-width="${stroke}"
        stroke-dasharray="${dash.toFixed(2)} ${(c - dash).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}"/>`;
      offset += len;
      return seg;
    })
    .join('');
  container.innerHTML = html`
    <div class="dash-donut-wrap">
      <div class="dash-donut">
        ${raw(`<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="Kassa tarkibi">
          <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--surface-2)" stroke-width="${stroke}"/>
          <g transform="rotate(-90 ${size / 2} ${size / 2})">${segs}</g>
        </svg>`)}
        <div class="dash-donut-center">
          <span>Jami</span>
          <strong>${dashCompact(total)}</strong>
        </div>
      </div>
      <ul class="dash-donut-legend">
        ${items.map(
          (item) => html`
            <li>
              <i class="dash-key" style="background:${item.color}"></i>
              <span class="dash-donut-label" title="${item.label}">${item.label}</span>
              <span class="dash-donut-value">${dashCompact(item.value)}</span>
              <span class="dash-donut-pct">${((item.value / total) * 100).toFixed(0)}%</span>
            </li>
          `
        )}
      </ul>
    </div>
  `.toString();
}

function renderDashBars(container, items, color, emptyText) {
  if (!items.length) {
    container.innerHTML = html`<div class="dash-empty-chart">${emptyText}</div>`.toString();
    return;
  }
  const max = Math.max(...items.map((i) => i.value));
  const total = items.reduce((s, i) => s + i.value, 0);
  container.innerHTML = html`
    <ul class="dash-bars">
      ${items.map((item) => {
        const tipId = dashTip(
          dashTipHtml(item.label, [
            { label: 'Summa', value: formatUsd(item.value), color },
            { label: 'Ulushi', value: `${((item.value / total) * 100).toFixed(1)}%` },
            { label: 'Hujjatlar', value: `${item.count} ta` },
          ])
        );
        return html`
          <li class="dash-bar-row" data-tip="${tipId}">
            <div class="dash-bar-top">
              <span class="dash-bar-label">${item.label}</span>
              <span class="dash-bar-value">${dashCompact(item.value)}<small>${((item.value / total) * 100).toFixed(0)}%</small></span>
            </div>
            <div class="dash-bar-track">
              <div class="dash-bar-fill" style="width:${Math.max(1.5, (item.value / max) * 100).toFixed(1)}%;background:${color}"></div>
            </div>
          </li>
        `;
      })}
    </ul>
  `.toString();
}

function dashTopWithOther(entries, limit) {
  const sorted = [...entries].sort((a, b) => b.value - a.value);
  if (sorted.length <= limit) return sorted;
  const head = sorted.slice(0, limit - 1);
  const rest = sorted.slice(limit - 1);
  head.push({
    label: `Boshqa (${rest.length})`,
    value: rest.reduce((s, e) => s + e.value, 0),
    count: rest.reduce((s, e) => s + (e.count || 0), 0),
    isOther: true,
  });
  return head;
}

function renderDashDebts(container, counterpartyRows, conv) {
  let receivable = 0;
  let payable = 0;
  const recv = new Map();
  const pay = new Map();
  counterpartyRows.forEach((row) => {
    const typeLabel = COUNTERPARTY_META[row.counterparty_type]?.label || row.counterparty_type;
    const key = `${row.counterparty_type}:${row.counterparty_id ?? row.counterparty_name}`;
    const add = (map, value) => {
      const cur = map.get(key) || { label: row.counterparty_name, type: typeLabel, value: 0 };
      cur.value += value;
      map.set(key, cur);
    };
    const r = Number(row.receivable) > 0 ? conv(row.receivable, row.currency_id) : 0;
    const p = Number(row.payable) > 0 ? conv(row.payable, row.currency_id) : 0;
    if (r) {
      receivable += r;
      add(recv, r);
    }
    if (p) {
      payable += p;
      add(pay, p);
    }
  });
  if (!receivable && !payable) {
    container.innerHTML = html`<div class="dash-empty-chart">Ochiq hisob-kitob yo'q.</div>`.toString();
    return;
  }
  const total = receivable + payable;
  const recvPct = (receivable / total) * 100;
  const top = (map) => [...map.values()].sort((a, b) => b.value - a.value).slice(0, 3);
  const list = (rows, cls) =>
    rows.length
      ? html`<ul class="dash-debt-list">
          ${rows.map(
            (row) => html`<li>
              <span class="dash-avatar ${cls}">${(row.label || '?').trim().charAt(0).toUpperCase()}</span>
              <span class="dash-debt-name">${row.label}<small>${row.type}</small></span>
              <span class="dash-debt-amount">${dashCompact(row.value)}</span>
            </li>`
          )}
        </ul>`
      : html`<p class="dash-debt-none">Yo'q</p>`;
  container.innerHTML = html`
    <div class="dash-debt-totals">
      <div>
        <span class="dash-debt-cap"><i class="dash-key dash-key-in"></i>Bizga qarzdor</span>
        <strong>${dashCompact(receivable)}</strong>
      </div>
      <div class="align-right">
        <span class="dash-debt-cap"><i class="dash-key dash-key-out"></i>Biz qarzdormiz</span>
        <strong>${dashCompact(payable)}</strong>
      </div>
    </div>
    <div class="dash-seg">
      ${receivable ? html`<div class="dash-seg-part in" style="width:${recvPct.toFixed(2)}%"></div>` : ''}
      ${payable ? html`<div class="dash-seg-part out" style="width:${(100 - recvPct).toFixed(2)}%"></div>` : ''}
    </div>
    <div class="dash-debt-cols">
      <div><p class="dash-debt-head">Eng katta haqdorlik</p>${list(top(recv), 'in')}</div>
      <div><p class="dash-debt-head">Eng katta qarzdorlik</p>${list(top(pay), 'out')}</div>
    </div>
  `.toString();
}

function renderDashRecent(listEl, rows) {
  if (!rows.length) {
    listEl.innerHTML = html`<li class="dash-empty-chart">Bu davrda operatsiya yo'q.</li>`.toString();
    return;
  }
  listEl.innerHTML = rows
    .map((row) => {
      const isIn = row.doc_type === 'kirim';
      const title = row.counterparty_name || row.expense_name_name || row.category || row.cash_register_name;
      return html`
        <li class="dash-recent-row">
          <span class="dash-recent-icon ${isIn ? 'in' : 'out'}">${isIn ? ICONS.kirim : ICONS.chiqim}</span>
          <span class="dash-recent-main">
            <span class="dash-recent-title">${title}</span>
            <span class="dash-recent-sub">${row.category} · ${row.cash_register_name}${row.note ? ` · ${row.note}` : ''}</span>
          </span>
          <span class="dash-recent-side">
            <span class="dash-recent-amount ${isIn ? 'in' : 'out'}">${isIn ? '+' : '−'}${amountFormatter.format(row.amount)} ${row.currency_name}</span>
            <span class="dash-recent-date">${dashDayLabel(row.day)}</span>
          </span>
        </li>
      `;
    })
    .join('');
}

function renderDashHero() {
  const now = new Date();
  const hour = now.getHours();
  const greet = hour < 5 ? 'Xayrli tun' : hour < 11 ? 'Xayrli tong' : hour < 17 ? 'Xayrli kun' : hour < 22 ? 'Xayrli kech' : 'Xayrli tun';
  const name = (currentUserNameEl?.textContent || '').trim();
  const first = name && name !== 'Anonim' ? name.split(/\s+/)[0] : '';
  const dateEl = document.getElementById('dash-date');
  const greetEl = document.getElementById('dash-greeting');
  const companyEl = document.getElementById('dash-company');
  if (dateEl) dateEl.textContent = `${UZ_WEEKDAYS[now.getDay()]}, ${now.getDate()}-${UZ_MONTHS[now.getMonth()]} ${now.getFullYear()}`;
  if (greetEl) greetEl.textContent = first ? `${greet}, ${first}!` : `${greet}!`;
  if (companyEl) {
    const parts = [currentProfile?.company_name, currentProfile?.branch_name, currentProfile?.region_name].filter(Boolean);
    companyEl.textContent = parts.length ? parts.join(' · ') : 'Biznesingizning bugungi holati';
  }
}

function renderDashKpis(k) {
  const el = document.getElementById('dash-kpis');
  if (!el) return;
  const inColor = dashCssVar('--dash-in', '#16a34a');
  const outColor = dashCssVar('--dash-out', '#e34948');
  const netColor = dashCssVar('--dash-net', '#2a78d6');
  const missing = k.missingRate
    ? html`<span class="dash-kpi-warn" title="Ba'zi valyutalarning kursi kiritilmagan - ular jamiga qo'shilmadi">Kurs yo'q valyuta bor</span>`
    : '';
  const prevLabel = `Oldingi ${dashPeriodDays} kun`;
  const tiles = [
    { label: 'Kirim', icon: 'kirim', value: k.kirim, prev: k.prevKirim, up: true, color: inColor, series: k.kirimSeries, tone: 'in' },
    { label: 'Chiqim', icon: 'chiqim', value: k.chiqim, prev: k.prevChiqim, up: false, color: outColor, series: k.chiqimSeries, tone: 'out' },
    { label: 'Sof oqim', icon: 'coin', value: k.kirim - k.chiqim, prev: k.prevKirim - k.prevChiqim, up: true, color: netColor, series: k.netSeries, tone: 'net' },
  ];
  el.innerHTML = html`
    <div class="dash-kpi dash-kpi-hero">
      <div class="dash-kpi-head">
        <span class="dash-kpi-icon">${ICONS.wallet}</span>
        <span class="dash-kpi-label">Kassalardagi pul</span>
        <span class="dash-chip-mark" aria-hidden="true"></span>
      </div>
      <p class="dash-kpi-value">${formatUsd(k.cashTotal)}</p>
      <p class="dash-kpi-foot">
        <span class="dash-hero-change">${k.cashChange >= 0 ? '↑' : '↓'} ${dashCompact(Math.abs(k.cashChange))}</span>
        <span>davr boshidan · ${k.registerCount} ta kassa</span>
        ${missing}
      </p>
      ${dashSparkline(k.balanceSeries, '#ffffff')}
    </div>
    ${tiles.map(
      (t) => html`
        <div class="dash-kpi">
          <div class="dash-kpi-head">
            <span class="dash-kpi-icon ${t.tone}">${ICONS[t.icon]}</span>
            <span class="dash-kpi-label">${t.label}</span>
            ${dashDelta(t.value, t.prev, t.up)}
          </div>
          <p class="dash-kpi-value">${dashCompact(t.value)}</p>
          <p class="dash-kpi-foot"><span>${prevLabel}: ${dashCompact(t.prev)}</span></p>
          ${dashSparkline(t.series, t.color)}
        </div>
      `
    )}
    <div class="dash-kpi">
      <div class="dash-kpi-head">
        <span class="dash-kpi-icon sale">${ICONS.tag}</span>
        <span class="dash-kpi-label">Savdo</span>
        ${dashDelta(k.sales, k.prevSales, true)}
      </div>
      <p class="dash-kpi-value">${dashCompact(k.sales)}</p>
      <p class="dash-kpi-foot"><span>${k.salesCount} ta savdo · foyda ${dashCompact(k.salesProfit)}</span></p>
      ${dashSparkline(k.salesSeries, '#6250d6')}
    </div>
  `.toString();
}

function drawDashboard() {
  const d = dashLastRender;
  if (!d) return;
  dashTips = [];
  const flowEl = document.getElementById('dash-flow-chart');
  if (flowEl) renderDashFlowChart(flowEl, d.buckets);
  const donutEl = document.getElementById('dash-cash-donut');
  if (donutEl) renderDashDonut(donutEl, d.donutItems, d.donutTotal);
  const expEl = document.getElementById('dash-expense-bars');
  if (expEl) renderDashBars(expEl, d.expenseItems, dashCssVar('--dash-out', '#e34948'), "Bu davrda chiqim yo'q.");
  const incEl = document.getElementById('dash-income-bars');
  if (incEl) renderDashBars(incEl, d.incomeItems, dashCssVar('--dash-in', '#16a34a'), "Bu davrda kirim yo'q.");
  const debtEl = document.getElementById('dash-debts');
  if (debtEl) renderDashDebts(debtEl, d.counterpartyRows, d.conv);
  const recentEl = document.getElementById('dash-recent');
  if (recentEl) renderDashRecent(recentEl, d.recent);
}

async function loadDashboardOverview() {
  const seq = ++dashLoadSeq;
  renderDashHero();
  document.querySelectorAll('.dash-period-btn').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.days) === dashPeriodDays);
  });
  const days = dashPeriodDays;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const from = dashAddDays(today, -(days - 1));
  const prevFrom = dashAddDays(from, -days);
  const toIso = dashIsoDate(today);
  const fromIso = dashIsoDate(from);
  const prevFromIso = dashIsoDate(prevFrom);

  const [overview, rates, regionRows, counterpartyRows] = await Promise.all([
    apiRequest(`/api/dashboard/overview?from=${fromIso}&to=${toIso}&prevFrom=${prevFromIso}`),
    fetchExchangeRates(),
    apiRequest('/api/reports/cash-by-region').catch(() => []),
    apiRequest('/api/reports/counterparty-balances').catch(() => []),
  ]);
  if (seq !== dashLoadSeq) return;
  const toUsd = buildUsdConverter(rates);
  let missingRate = false;
  const conv = (amount, currencyId) => {
    const v = toUsd(amount, currencyId);
    if (v == null) {
      if (Number(amount)) missingRate = true;
      return 0;
    }
    return v;
  };

  // Kassa jami va tarkibi (hudud bo'yicha).
  let cashTotal = 0;
  const byRegion = new Map();
  const branchCount = new Set(regionRows.filter((r) => r.branch_id != null).map((r) => r.branch_id)).size;
  regionRows.forEach((row) => {
    const v = conv(row.balance, row.currency_id);
    cashTotal += v;
    const label =
      row.region_id == null
        ? 'Hudud belgilanmagan'
        : branchCount > 1 && row.branch_name
          ? `${row.region_name} · ${row.branch_name}`
          : row.region_name;
    byRegion.set(label, (byRegion.get(label) || 0) + v);
  });
  const registerCount = new Set(regionRows.map((r) => r.cash_register_id)).size;
  const positiveRegions = [...byRegion].filter(([, v]) => v > 0).map(([label, value]) => ({ label, value }));
  const donutItems = dashTopWithOther(positiveRegions, 6).map((item, i) => ({
    ...item,
    color: item.isOther ? DASH_OTHER_COLOR : DASH_SERIES[i % DASH_SERIES.length],
  }));
  const donutTotal = donutItems.reduce((s, i) => s + i.value, 0);

  // Davr va oldingi davr oqimi.
  const buckets = dashBuckets(fromIso, toIso, days);
  const bucketIndex = (day) => buckets.findIndex((b) => day >= b.start && day <= b.end);
  let kirim = 0;
  let chiqim = 0;
  let prevKirim = 0;
  let prevChiqim = 0;
  overview.daily.forEach((row) => {
    const k = conv(row.kirim, row.currency_id);
    const c = conv(row.chiqim, row.currency_id);
    if (row.day < fromIso) {
      prevKirim += k;
      prevChiqim += c;
      return;
    }
    kirim += k;
    chiqim += c;
    const idx = bucketIndex(row.day);
    if (idx >= 0) {
      buckets[idx].kirim += k;
      buckets[idx].chiqim += c;
    }
  });

  // Kassa qoldig'i trendi: hozirgi jamidan keyingi bo'laklarning sof oqimini
  // ayirib, har bir bo'lak OXIRIDAGI qoldiq tiklanadi. Bu taxminiy (kassa
  // boshlang'ich qoldig'i hujjatlari oqimga kirmaydi), faqat yo'nalish uchun.
  const balanceSeries = [];
  let running = cashTotal;
  for (let i = buckets.length - 1; i >= 0; i -= 1) {
    balanceSeries.unshift(running);
    running -= buckets[i].kirim - buckets[i].chiqim;
  }
  balanceSeries.unshift(running);
  const cashChange = cashTotal - running;

  let sales = 0;
  let salesProfit = 0;
  let salesCount = 0;
  let prevSales = 0;
  const salesSeries = buckets.map(() => 0);
  overview.sales.forEach((row) => {
    const v = conv(row.amount, row.currency_id);
    if (row.day < fromIso) {
      prevSales += v;
      return;
    }
    sales += v;
    salesProfit += conv(row.profit, row.currency_id);
    salesCount += row.count;
    const idx = bucketIndex(row.day);
    if (idx >= 0) salesSeries[idx] += v;
  });

  const catMap = { kirim: new Map(), chiqim: new Map() };
  overview.categories.forEach((row) => {
    const map = catMap[row.doc_type];
    if (!map) return;
    const cur = map.get(row.category) || { label: row.category, value: 0, count: 0 };
    cur.value += conv(row.total, row.currency_id);
    cur.count += row.count;
    map.set(row.category, cur);
  });
  const catItems = (map) => dashTopWithOther([...map.values()].filter((i) => i.value > 0), 6);

  renderDashKpis({
    cashTotal,
    cashChange,
    missingRate,
    registerCount,
    balanceSeries,
    kirim,
    chiqim,
    prevKirim,
    prevChiqim,
    kirimSeries: buckets.map((b) => b.kirim),
    chiqimSeries: buckets.map((b) => b.chiqim),
    netSeries: buckets.map((b) => b.kirim - b.chiqim),
    sales,
    prevSales,
    salesProfit,
    salesCount,
    salesSeries,
  });

  const flowSub = document.getElementById('dash-flow-sub');
  if (flowSub) {
    const unit = days <= 31 ? 'kunlik' : days <= 120 ? 'haftalik' : 'oylik';
    flowSub.textContent = `Oxirgi ${days} kun, ${unit} · ichki o'tkazma va konvertatsiyasiz`;
  }

  dashLastRender = {
    buckets,
    donutItems,
    donutTotal,
    expenseItems: catItems(catMap.chiqim),
    incomeItems: catItems(catMap.kirim),
    counterpartyRows,
    conv,
    recent: overview.recent,
  };
  drawDashboard();
}

// Grafik tooltip'i butun sahifa uchun bitta: Dashboard va Hisobotlardagi
// grafiklar uchun ham ishlaydi. Tooltip matnlari grafik konteynerining
// `_tips` massivida (data-tip-scope), bo'lmasa Dashboard'ning dashTips'ida.
function initChartTooltips() {
  const tooltip = document.getElementById('dash-tooltip');
  if (!tooltip || tooltip.dataset.wired) return;
  tooltip.dataset.wired = '1';
  // Dashboard paneli yashiringanda tooltip ham ko'rinmay qolmasligi uchun
  // u body'ga ko'chiriladi (position: fixed).
  document.body.appendChild(tooltip);

  let activeBandEl = null;
  const setBand = (el) => {
    if (activeBandEl === el) return;
    activeBandEl?.classList.remove('active');
    activeBandEl = el;
    activeBandEl?.classList.add('active');
  };
  const hide = () => {
    if (tooltip.classList.contains('hidden')) return;
    tooltip.classList.add('hidden');
    tooltip.dataset.current = '';
    setBand(null);
  };

  document.addEventListener('pointermove', (event) => {
    const target = event.target.closest?.('[data-tip]');
    if (!target) {
      hide();
      return;
    }
    const scope = target.closest('[data-tip-scope]');
    const tips = scope?._tips || dashTips;
    const content = tips[Number(target.dataset.tip)];
    if (content == null) return;
    const key = `${scope ? scope.id : 'dash'}:${target.dataset.tip}`;
    if (tooltip.dataset.current !== key) {
      tooltip.innerHTML = String(content);
      tooltip.dataset.current = key;
    }
    const band = target.dataset.hoverBand;
    setBand(band != null ? target.closest('svg')?.querySelector(`.dash-band[data-band="${band}"]`) : null);
    tooltip.classList.remove('hidden');
    const rect = tooltip.getBoundingClientRect();
    let left = event.clientX + 16;
    let top = event.clientY + 16;
    if (left + rect.width > window.innerWidth - 8) left = event.clientX - rect.width - 16;
    if (top + rect.height > window.innerHeight - 8) top = event.clientY - rect.height - 16;
    tooltip.style.left = `${Math.max(8, left)}px`;
    tooltip.style.top = `${Math.max(8, top)}px`;
  });
  document.addEventListener('pointerleave', hide);
  window.addEventListener('blur', hide);
}

function initDashboardInteractions() {
  initChartTooltips();
  const panel = document.getElementById('view-dashboard');
  if (!panel || panel.dataset.wired) return;
  panel.dataset.wired = '1';

  document.getElementById('dash-period')?.addEventListener('click', (event) => {
    const btn = event.target.closest('.dash-period-btn');
    if (!btn) return;
    dashPeriodDays = Number(btn.dataset.days);
    try {
      localStorage.setItem(DASH_PERIOD_STORAGE_KEY, String(dashPeriodDays));
    } catch (error) {
      // e'tiborsiz
    }
    loadDashboardOverview().catch((error) => console.error('Dashboard overview:', error));
  });

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (panel.classList.contains('active')) drawDashboard();
      // Hisobotdagi Kassa oqimi grafigi ham kenglikka moslashadi.
      if (cashflowChartEl?.offsetParent && cashflowChartEl.childElementCount) renderCashFlowForSelectedCurrency();
    }, 150);
  });
}

async function refreshDashboard() {
  initDashboardInteractions();
  await loadDashboardOverview().catch((error) => console.error('Dashboard overview:', error));
}

// ---------- Hisobotlar: Vaqt bo'yicha (kunlik/oylik) kassa oqimi ----------

let cashflowBranchesCache = [];
let cashflowRegionsCache = [];
let cashflowDataByCurrency = new Map();

async function populateCashFlowFilters() {
  if (!cashflowCompanyFilterEl || cashflowCompanyFilterEl.dataset.loaded) return;
  const [companies, branches, regions] = await Promise.all([
    apiRequest('/api/companies'),
    apiRequest('/api/branches'),
    apiRequest('/api/regions'),
  ]);
  cashflowBranchesCache = branches;
  cashflowRegionsCache = regions;
  cashflowCompanyFilterEl.insertAdjacentHTML(
    'beforeend',
    companies.map((company) => html`<option value="${company.id}">${company.name}</option>`).join('')
  );
  cashflowCompanyFilterEl.dataset.loaded = 'true';

  if (currentProfile?.company_id) {
    cashflowCompanyFilterEl.value = String(currentProfile.company_id);
    populateCascadingSelect(
      cashflowBranchFilterEl,
      cashflowBranchesCache,
      currentProfile.company_id,
      currentProfile.branch_id,
      'Avval kompaniyani tanlang'
    );
    if (currentProfile.branch_id) {
      populateCascadingSelect(
        cashflowRegionFilterEl,
        cashflowRegionsCache,
        currentProfile.branch_id,
        currentProfile.region_id,
        'Avval filialni tanlang'
      );
    }
  }

  cashflowCompanyFilterEl.addEventListener('change', () => {
    populateCascadingSelect(cashflowBranchFilterEl, cashflowBranchesCache, cashflowCompanyFilterEl.value, null, 'Avval kompaniyani tanlang');
    populateCascadingSelect(cashflowRegionFilterEl, cashflowRegionsCache, '', null, 'Avval filialni tanlang');
    loadCashFlowTimeline();
  });
  cashflowBranchFilterEl.addEventListener('change', () => {
    populateCascadingSelect(cashflowRegionFilterEl, cashflowRegionsCache, cashflowBranchFilterEl.value, null, 'Avval filialni tanlang');
    loadCashFlowTimeline();
  });
  cashflowRegionFilterEl.addEventListener('change', () => loadCashFlowTimeline());
  cashflowFromFilterEl?.addEventListener('change', () => loadCashFlowTimeline());
  cashflowToFilterEl?.addEventListener('change', () => loadCashFlowTimeline());
  cashflowGranularityFilterEl?.addEventListener('change', () => loadCashFlowTimeline());
  cashflowCurrencyFilterEl?.addEventListener('change', () => renderCashFlowForSelectedCurrency());
}

// Kunlik ko'rinishda sana kabi ("22.07.2026"), oylik ko'rinishda oy.yil kabi
// ("07.2026") - period har doim davr boshining sanasi (server date_trunc'i).
function cashFlowPeriodLabel(period, granularity) {
  const date = new Date(period);
  if (granularity === 'day') return dateFormatter.format(date);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${month}.${date.getFullYear()}`;
}

// Dashboard'dagi "Pul oqimi" grafigi bilan bir xil chizma (ustunlar + sof
// oqim chizig'i + tooltip), faqat summalar tanlangan valyutada.
function renderCashFlowChart(points, granularity, currencyName = '') {
  if (!cashflowChartEl) return;
  if (!points.length) {
    cashflowChartEl.innerHTML = '';
    return;
  }
  const buckets = points.map((p) => {
    const label = cashFlowPeriodLabel(p.period, granularity);
    return { label, title: label, kirim: Number(p.kirimTotal), chiqim: Number(p.chiqimTotal) };
  });
  const suffix = currencyName ? ` ${currencyName}` : '';
  const savedTips = dashTips;
  dashTips = [];
  renderDashFlowChart(cashflowChartEl, buckets, {
    full: (v) => `${amountFormatter.format(v)}${suffix}`,
    compact: (v) => {
      const { sign, body } = dashCompactNumber(v);
      return `${sign}${body}`;
    },
  });
  cashflowChartEl._tips = dashTips;
  cashflowChartEl.dataset.tipScope = '1';
  dashTips = savedTips;
}

function renderCashFlowForSelectedCurrency() {
  const rawCurrencyId = cashflowCurrencyFilterEl?.value;
  const currencyId = rawCurrencyId ? Number(rawCurrencyId) : [...cashflowDataByCurrency.keys()][0];
  const entry = cashflowDataByCurrency.get(currencyId);
  const points = entry ? entry.points : [];
  const granularity = cashflowGranularityFilterEl?.value || 'month';

  renderCashFlowChart(points, granularity, entry?.currencyName || '');

  renderList(cashflowTableListEl, cashflowEmptyEl, points, (row) => {
    const kirim = Number(row.kirimTotal);
    const chiqim = Number(row.chiqimTotal);
    const net = Number(row.netTotal);
    return html`
      <div class="item-main">
        <span class="item-lead-icon" aria-hidden="true">${ICONS.building}</span>
        <div class="item-info">
          <span class="item-title">${cashFlowPeriodLabel(row.period, granularity)}</span>
        </div>
      </div>
      <div class="region-balance-figures">
        <span class="region-balance-figure total">Sof: ${amountFormatter.format(net)}</span>
        <span class="region-balance-figure kirim">Kirim: ${amountFormatter.format(kirim)}</span>
        <span class="region-balance-figure chiqim">Chiqim: ${amountFormatter.format(chiqim)}</span>
      </div>
    `;
  });
}

async function loadCashFlowTimeline() {
  if (!cashflowContentEl) return;
  await populateCashFlowFilters();

  const companyId = cashflowCompanyFilterEl?.value || '';
  if (!companyId) {
    cashflowSelectCompanyHintEl?.classList.remove('hidden');
    cashflowContentEl.classList.add('hidden');
    cashflowEmptyEl?.classList.add('hidden');
    return;
  }
  cashflowSelectCompanyHintEl?.classList.add('hidden');

  const branchId = cashflowBranchFilterEl?.value || '';
  const regionId = cashflowRegionFilterEl?.value || '';
  const from = cashflowFromFilterEl?.value || '';
  const to = cashflowToFilterEl?.value || '';
  const granularity = cashflowGranularityFilterEl?.value || 'month';

  const params = new URLSearchParams();
  params.set('companyId', companyId);
  if (branchId) params.set('branchId', branchId);
  if (regionId) params.set('regionId', regionId);
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  params.set('granularity', granularity);

  const rows = await apiRequest(`/api/reports/cash-flow-timeline?${params.toString()}`);

  cashflowDataByCurrency = new Map();
  rows.forEach((row) => {
    if (!cashflowDataByCurrency.has(row.currencyId)) {
      cashflowDataByCurrency.set(row.currencyId, { currencyName: row.currencyName, points: [] });
    }
    cashflowDataByCurrency.get(row.currencyId).points.push(row);
  });

  if (!cashflowDataByCurrency.size) {
    cashflowContentEl.classList.add('hidden');
    cashflowEmptyEl?.classList.remove('hidden');
    cashflowCurrencyFieldEl?.classList.add('hidden');
    return;
  }
  cashflowEmptyEl?.classList.add('hidden');
  cashflowContentEl.classList.remove('hidden');

  const currencyIds = [...cashflowDataByCurrency.keys()];
  const previousCurrencyId = cashflowCurrencyFilterEl?.value;
  if (cashflowCurrencyFilterEl) {
    cashflowCurrencyFilterEl.innerHTML = currencyIds
      .map((id) => html`<option value="${id}">${cashflowDataByCurrency.get(id).currencyName}</option>`)
      .join('');
    if (previousCurrencyId && currencyIds.some((id) => String(id) === previousCurrencyId)) {
      cashflowCurrencyFilterEl.value = previousCurrencyId;
    }
  }
  cashflowCurrencyFieldEl?.classList.toggle('hidden', currencyIds.length < 2);

  renderCashFlowForSelectedCurrency();
}

let activeReportsTab = 'balance';

function switchReportsTab(reportTab) {
  activeReportsTab = reportTab;
  reportsSubtabsEl?.querySelectorAll('.doc-type-card').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.report === reportTab);
  });
  // Sarlavhada umumiy "Hisobot" emas, tanlangan hisobot nomi ko'rinadi.
  const reportsTitleEl = document.querySelector('#view-reports .documents-main-header .section-subtitle');
  const activeReportBtn = reportsSubtabsEl?.querySelector(`.doc-type-card[data-report="${reportTab}"]`);
  if (reportsTitleEl && activeReportBtn) reportsTitleEl.textContent = activeReportBtn.textContent.trim();
  reportsBalancePanelEl?.classList.toggle('hidden', reportTab !== 'balance');
  reportsCashflowPanelEl?.classList.toggle('hidden', reportTab !== 'cashflow');
  reportsOtherPanelEl?.classList.toggle('hidden', reportTab !== 'other');
  reportsLivestockPanelEl?.classList.toggle('hidden', reportTab !== 'livestock');
  reportsBreedingPanelEl?.classList.toggle('hidden', reportTab !== 'breeding');
  reportsAnimalsPanelEl?.classList.toggle('hidden', reportTab !== 'animals');
  reportsPedigreePanelEl?.classList.toggle('hidden', reportTab !== 'pedigree');
  reportsProductLedgerPanelEl?.classList.toggle('hidden', reportTab !== 'product-ledger');
  reportsCashLedgerPanelEl?.classList.toggle('hidden', reportTab !== 'cash-ledger');

  if (reportTab === 'balance') {
    loadFinancialBalance();
  } else if (reportTab === 'cashflow') {
    loadCashFlowTimeline();
  } else if (reportTab === 'livestock') {
    loadLivestockBatchesReport();
  } else if (reportTab === 'breeding') {
    loadLivestockBreedingReport();
  } else if (reportTab === 'animals') {
    loadLivestockAnimalsReport();
  } else if (reportTab === 'pedigree') {
    loadLivestockPedigree();
  } else if (reportTab === 'product-ledger') {
    loadProductLedger();
  } else if (reportTab === 'cash-ledger') {
    loadCashLedger();
  }
}

async function loadAppData() {
  try {
    await Promise.all([
      loadRegionBalances(),
      loadCounterpartyBalances(),
      loadRegionCashflow(),
      loadRegionKassaReconciliation(),
      loadProductStock(),
      loadLivestockBatchesReport(),
      loadActiveResourceList(),
      loadDocList(),
      refreshDashboard(),
      loadFinancialBalance(),
      loadExchangeRates(),
    ]);
  } catch (error) {
    // Faqat haqiqiy 401 (sessiya tugagan/yo'q) holatida login ekraniga
    // qaytariladi - aks holda bitta panel (masalan bitta hisobot) 500
    // qaytarsa yoki tarmoqda vaqtinchalik uzilish bo'lsa, butun ilova va
    // ishlayotgan sessiya bekorga login ekraniga tashlab yuborilardi.
    if (error.status === 401) {
      showLogin();
    } else {
      console.error('loadAppData: kamida bitta panel yuklanmadi', error);
    }
  }
}

// ---------- Ma'lumotlar: hierarchical reference data (CRUD) ----------

const RESOURCE_CONFIG = {
  companies: {
    label: 'Kompaniya',
    parents: [
      { key: 'parentId', dbKey: 'parent_id', label: 'Asosiy valyuta', source: 'currencies', required: false },
      {
        key: 'openingBalanceInvestorId',
        dbKey: 'opening_balance_investor_id',
        label: "Ochilish qoldig'i investor",
        source: 'investors',
        required: false,
      },
    ],
  },
  branches: {
    label: 'Filial',
    parents: [
      { key: 'parentId', dbKey: 'parent_id', label: 'Kompaniya', source: 'companies' },
      { key: 'directionId', dbKey: 'direction_id', label: 'Yo‘nalish', source: 'directions', required: false },
    ],
  },
  regions: {
    label: 'Hudud',
    parents: [{ key: 'parentId', dbKey: 'parent_id', label: 'Filial', source: 'branches' }],
  },
  // Partiya - guruh: o'z formasi (renderLivestockBatchFormFields), bosh soni va
  // summasi Hayvon kirimi hujjatlaridan yig'iladi.
  'livestock-batches': {
    label: 'Partiyalar',
    isLivestockBatch: true,
    parents: [],
  },
  'livestock-animals': {
    label: 'Hayvonlar',
    nameLast: true,
    parents: [],
    extraFields: [
      { key: 'tagNumber', dbKey: 'tag_number', label: 'Maxsus raqami', type: 'text', required: true, excludeFromName: true },
      {
        key: 'sex',
        dbKey: 'sex',
        label: 'Turi',
        type: 'select',
        required: true,
        excludeFromName: true,
        options: [
          { value: 'qoy', label: "Qo'y" },
          { value: 'qochqor', label: "Qo'chqor" },
        ],
      },
      { key: 'breed', dbKey: 'breed', label: 'Zoti', type: 'text', excludeFromName: true },
      { key: 'color', dbKey: 'color', label: 'Rangi', type: 'text', excludeFromName: true },
      { key: 'arrivalDate', dbKey: 'arrival_date', label: 'Qachon kelgani', type: 'date', excludeFromName: true },
      // Shajara: Tug'ish hujjatisiz kiritilgan hayvonga qo'lda. Tug'ilgan
      // qo'zida o'sha hujjatdan - forma faqat ko'rsatadi (yubormaydi).
      { key: 'motherId', dbKey: 'mother_id', label: 'Onasi', type: 'livestock-parent', parentSex: 'qoy', excludeFromName: true },
      { key: 'fatherId', dbKey: 'father_id', label: 'Otasi', type: 'livestock-parent', parentSex: 'qochqor', excludeFromName: true },
    ],
  },
  warehouses: {
    label: 'Ombor',
    parents: [{ key: 'parentId', dbKey: 'parent_id', label: 'Hudud', source: 'regions' }],
    extraFields: [
      {
        key: 'warehouseType',
        dbKey: 'warehouse_type',
        label: 'Ombor turi',
        type: 'select',
        required: true,
        options: [
          { value: 'tovar', label: 'Tovar ombori' },
          { value: 'partiya', label: 'Partiya ombori' },
        ],
      },
    ],
  },
  directions: { label: 'Yo‘nalish', parents: [] },
  currencies: { label: 'Valyuta', parents: [] },
  'currency-rates': { label: 'Kurs', isCurrencyRate: true },
  'cash-register-types': { label: 'Kassa turi', parents: [] },
  'cash-registers': {
    label: 'Kassa',
    parents: [
      { key: 'currencyId', dbKey: 'currency_id', label: 'Valyuta', source: 'currencies' },
      { key: 'cashRegisterTypeId', dbKey: 'cash_register_type_id', label: 'Kassa turi', source: 'cash-register-types' },
    ],
    passive: true,
  },
  users: { label: 'Foydalanuvchilar', isUsers: true },
  'tg-accounts': { label: 'Tg Account', isTgAccount: true },
  'expense-types': {
    label: 'Xarajat turi',
    parents: [{ key: 'directionId', dbKey: 'direction_id', label: 'Yo‘nalish', source: 'directions', required: false }],
  },
  'expense-names': {
    label: 'Xarajat nomi',
    parents: [{ key: 'parentId', dbKey: 'parent_id', label: 'Xarajat turi', source: 'expense-types' }],
    passive: true,
  },
  suppliers: {
    label: 'Ta‘minotchi',
    parents: [
      { key: 'parentId', dbKey: 'parent_id', label: 'Hudud', source: 'regions', required: false },
      { key: 'directionId', dbKey: 'direction_id', label: 'Yo‘nalish', source: 'directions', required: false },
    ],
    extraFields: [{ key: 'tgAccounts', dbKey: 'tg_accounts', label: 'Tg Account', type: 'tg-accounts-linker', excludeFromName: true }],
    passive: true,
  },
  customers: {
    label: 'Mijoz',
    parents: [
      { key: 'parentId', dbKey: 'parent_id', label: 'Hudud', source: 'regions', required: false },
      { key: 'directionId', dbKey: 'direction_id', label: 'Yo‘nalish', source: 'directions', required: false },
    ],
    extraFields: [{ key: 'tgAccounts', dbKey: 'tg_accounts', label: 'Tg Account', type: 'tg-accounts-linker', excludeFromName: true }],
    passive: true,
  },
  individuals: {
    label: 'Jismoniy shaxs',
    parents: [{ key: 'parentId', dbKey: 'parent_id', label: 'Hudud', source: 'regions', required: false }],
    extraFields: [{ key: 'tgAccounts', dbKey: 'tg_accounts', label: 'Tg Account', type: 'tg-accounts-linker', excludeFromName: true }],
    passive: true,
  },
  investors: {
    label: 'Investor',
    parents: [{ key: 'parentId', dbKey: 'parent_id', label: 'Hudud', source: 'regions', required: false }],
    extraFields: [
      { key: 'sharePercent', dbKey: 'share_percent', label: 'Ulush foizi (%)', type: 'number', required: true },
      { key: 'tgAccounts', dbKey: 'tg_accounts', label: 'Tg Account', type: 'tg-accounts-linker', excludeFromName: true },
    ],
    passive: true,
  },
  'fixed-asset-types': { label: 'Vosita turi', parents: [] },
  'fixed-assets': {
    label: 'Asosiy vosita',
    // dbKey 'parent_id' - GET /api/fixed-assets `fa.asset_type_id AS parent_id` deb
    // qaytaradi (xuddi generic registerLookupResource'dagi parent'lar kabi), asl
    // ustun nomi emas. Bu ilgari 'asset_type_id' edi - row[dbKey] doim undefined
    // chiqib, tahrirlashda "Turi" har doim bo'sh (Tanlanmagan) ko'rinar edi, garchi
    // qiymat bazada saqlangan bo'lsa ham (2026-08-25 tuzatildi).
    parents: [{ key: 'parentId', dbKey: 'parent_id', label: 'Turi', source: 'fixed-asset-types', required: false }],
    passive: true,
  },
  'product-types': {
    label: 'Mahsulot turi',
    parents: [],
    extraFields: [
      {
        key: 'directionIds',
        dbKey: 'direction_ids',
        label: 'Yo‘nalish',
        type: 'directions-multiselect',
        excludeFromName: true,
      },
    ],
  },
  brands: { label: 'Brend', parents: [] },
  units: { label: "O'lchov birligi", parents: [] },
  products: {
    label: 'Mahsulotlar',
    nameLabel: 'Info',
    nameLast: true,
    nameAuto: true,
    passive: true,
    parents: [
      { key: 'productTypeId', dbKey: 'product_type_id', label: 'Turi', source: 'product-types', required: false },
      { key: 'brandId', dbKey: 'brand_id', label: 'Brend', source: 'brands', required: false },
      { key: 'unitId', dbKey: 'unit_id', label: "O'lchov birligi", source: 'units', required: false },
    ],
    extraFields: [
      { key: 'model', dbKey: 'model', label: 'Model', type: 'text' },
      { key: 'specification', dbKey: 'specification', label: 'Xarakteristikasi', type: 'text' },
      { key: 'artikul', dbKey: 'artikul', label: "Artikul (o'zgarmas kod)", type: 'text', required: true, excludeFromName: true },
      {
        key: 'directionIds',
        dbKey: 'direction_ids',
        label: 'Yo‘nalish',
        type: 'directions-multiselect',
        excludeFromName: true,
        // Yangi mahsulot qo'shilganda, tanlangan Turining Yo'nalishlari
        // avtomatik belgilanadi (keyin qo'lda o'zgartirish mumkin) - shunda
        // ko'pchilik holatda foydalanuvchi hech narsa qilmasdan saqlay oladi.
        autoFillFromParentKey: 'productTypeId',
      },
    ],
  },
};

const DATA_CATEGORIES = [
  { key: 'org', label: 'Tashkiliy tuzilma', resources: ['companies', 'branches', 'regions', 'warehouses', 'directions'] },
  { key: 'currency', label: 'Valyuta', resources: ['currencies', 'currency-rates'] },
  { key: 'cash', label: 'Kassa', resources: ['cash-register-types', 'cash-registers'] },
  { key: 'expense', label: 'Xarajat', resources: ['expense-types', 'expense-names'] },
  { key: 'counterparties', label: 'Kontragentlar', resources: ['suppliers', 'customers', 'individuals'] },
  { key: 'investors', label: 'Investorlar', resources: ['investors'] },
  { key: 'fixed-assets', label: 'Asosiy vositalar', resources: ['fixed-asset-types', 'fixed-assets'] },
  { key: 'products', label: 'Mahsulotlar', resources: ['product-types', 'brands', 'units', 'products'] },
  { key: 'livestock', label: 'Chorvachilik', resources: ['livestock-batches', 'livestock-animals'] },
  { key: 'users', label: 'Foydalanuvchilar', resources: ['users'] },
  { key: 'tg-accounts', label: 'Tg Account', resources: ['tg-accounts'] },
];

let activeResource = 'companies';
let activeDataCategory = 'org';
let editingId = null;
let currentResourceRows = [];
let modalMode = 'data';

function closeDataForm() {
  dataModalOverlay?.classList.add('hidden');
  dataModalOverlay?.classList.remove('fullscreen');
  dataModalDialogEl?.classList.remove('wide');
  dataFormEl?.querySelector('.form-actions')?.classList.remove('hidden');
  if (dataFormErrorEl) dataFormErrorEl.textContent = '';
  editingId = null;
  editingDocId = null;
  pendingInvoiceNumber = null;
}

let confirmModalResolve = null;

function showConfirm(message) {
  return new Promise((resolve) => {
    confirmModalResolve = resolve;
    if (confirmModalMessageEl) confirmModalMessageEl.textContent = message;
    confirmModalOverlay?.classList.remove('hidden');
    confirmModalOkBtn?.focus();
  });
}

function resolveConfirm(result) {
  confirmModalOverlay?.classList.add('hidden');
  if (confirmModalResolve) {
    const resolve = confirmModalResolve;
    confirmModalResolve = null;
    resolve(result);
  }
}

confirmModalOkBtn?.addEventListener('click', () => resolveConfirm(true));
confirmModalCancelBtn?.addEventListener('click', () => resolveConfirm(false));
confirmModalCloseBtn?.addEventListener('click', () => resolveConfirm(false));
confirmModalOverlay?.addEventListener('click', (event) => {
  if (event.target === confirmModalOverlay) resolveConfirm(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !confirmModalOverlay?.classList.contains('hidden')) resolveConfirm(false);
});

async function renderLookupFormFields(config, row, container, idPrefix) {
  const fieldsEl = container || dataFormFieldsEl;
  const prefix = idPrefix || 'data-field-';
  if (!fieldsEl) return;
  fieldsEl.innerHTML = '';

  const nameField = document.createElement('div');
  nameField.className = 'form-field';
  nameField.innerHTML = html`<label for="${prefix}name">${config.nameLabel || 'Nomi'}</label><input type="text" id="${prefix}name" required ${
    config.nameAuto ? 'readonly' : ''
  } />`;
  const nameInput = nameField.querySelector('input');
  nameInput.value = row ? row.name || '' : '';
  if (!config.nameLast) fieldsEl.appendChild(nameField);

  const autoNameInputs = [];

  const parentSelectsByKey = {};

  // Ona/ota tanlovi uchun kompaniyaning hayvonlari - formaga bir marta.
  let pedigreeRowsPromise = null;
  const pedigreeRowsForForm = () => (pedigreeRowsPromise ||= apiRequest('/api/livestock-pedigree'));

  for (const parent of config.parents) {
    const parentRows = await apiRequest(`/api/${parent.source}`);
    const field = document.createElement('div');
    field.className = 'form-field';
    const selectId = `${prefix}${parent.key}`;
    const isRequired = parent.required !== false;
    field.innerHTML = html`<label for="${selectId}">${parent.label}</label><select id="${selectId}" ${isRequired ? 'required' : ''}></select>`;
    const select = field.querySelector('select');
    select.innerHTML =
      html`<option value="">${isRequired ? 'Tanlang...' : 'Tanlanmagan'}</option>` +
      parentRows.map((p) => html`<option value="${p.id}">${p.name}</option>`).join('');
    fieldsEl.appendChild(field);

    if (row && row[parent.dbKey] != null) {
      select.value = String(row[parent.dbKey]);
    }
    select._lookupRows = parentRows;
    parentSelectsByKey[parent.key] = select;
    autoNameInputs.push(select);

    // Inline-create modal ham shu funksiyadan foydalanadi (bitta umumiy modal) -
    // agar shu yerda ham ichki "+ Yangi qo'shish" ochilsa, tashqi (hali submit
    // qilinmagan) forma ustidan yozib, uni yo'qotib qo'yadi. Shu sababli faqat
    // asosiy (Ma'lumotlar) modalida ochilganda ulanadi, inline-create modal
    // ichida emas.
    if (fieldsEl !== inlineCreateFormFieldsEl) {
      attachCreateNewOption(select, parent.source, (created) => {
        select._lookupRows.push(created);
      });
    }
  }

  for (const extra of config.extraFields || []) {
    const field = document.createElement('div');
    field.className = 'form-field';
    const fieldId = `${prefix}${extra.key}`;
    if (extra.type === 'select') {
      const requiredAttr = extra.required ? ' required' : '';
      const optionsHtml = raw((extra.options || []).map((o) => html`<option value="${o.value}">${o.label}</option>`).join(''));
      field.innerHTML = html`<label for="${fieldId}">${extra.label}</label><select id="${fieldId}"${raw(requiredAttr)}>${optionsHtml}</select>`;
      const select = field.querySelector('select');
      fieldsEl.appendChild(field);
      if (row && row[extra.dbKey] != null) select.value = row[extra.dbKey];
      if (!extra.excludeFromName) autoNameInputs.push(select);
      continue;
    }
    if (extra.type === 'livestock-parent') {
      const animals = await pedigreeRowsForForm();
      const selectedId = row ? row[extra.dbKey] ?? null : null;
      if (row?.is_born) {
        // Tug'ish hujjatidan - o'zgartirilmaydi, yig'uvchi disabled'ni o'tkazib yuboradi.
        const parentRow = animals.find((a) => a.id === selectedId);
        field.innerHTML = html`<label for="${fieldId}">${extra.label}</label><select id="${fieldId}" disabled><option>${
          parentRow ? livestockAnimalLabel(parentRow) : "Noma'lum"
        }</option></select><p class="form-hint">Tug'ish hujjatidan</p>`;
      } else {
        field.innerHTML = html`<label for="${fieldId}">${extra.label}</label><select id="${fieldId}">${livestockParentOptionsHtml(
          animals,
          row ? row.id : null,
          extra.parentSex,
          selectedId
        )}</select>`;
      }
      fieldsEl.appendChild(field);
      continue;
    }
    if (extra.type === 'directions-multiselect') {
      const directions = await apiRequest('/api/directions');
      const checkedIds = new Set((row && row[extra.dbKey]) || []);
      field.innerHTML = html`
        <label>${extra.label}</label>
        <div class="checkbox-list" id="${fieldId}">
          ${directions
            .map(
              (d) => html`
                <label class="checkbox-item">
                  <input type="checkbox" value="${d.id}" ${checkedIds.has(d.id) ? 'checked' : ''} />
                  <span>${d.name}</span>
                </label>
              `
            )
            }
        </div>
      `;
      fieldsEl.appendChild(field);

      if (extra.autoFillFromParentKey) {
        const parentSelect = parentSelectsByKey[extra.autoFillFromParentKey];
        parentSelect?.addEventListener('change', () => {
          if (row) return; // tahrirlashda saqlangan tanlovni ustidan yozmaymiz
          const selectedType = parentSelect._lookupRows?.find((r) => String(r.id) === parentSelect.value);
          const typeDirectionIds = new Set(selectedType?.direction_ids || []);
          fieldsEl.querySelectorAll(`#${fieldId} input[type="checkbox"]`).forEach((checkbox) => {
            checkbox.checked = typeDirectionIds.has(Number(checkbox.value));
          });
        });
      }
      continue;
    }
    if (extra.type === 'tg-accounts-linker') {
      const allTgAccounts = await apiRequest('/api/tg-accounts');
      const linkedInitial = (row && row[extra.dbKey]) || [];

      field.innerHTML = html`
        <label>${extra.label}</label>
        <div class="checkbox-list" id="${fieldId}-linked"></div>
        <div class="tg-account-picker-row">
          <select id="${fieldId}-picker"></select>
          <button type="button" class="secondary-btn" id="${fieldId}-add-btn">+ Qo'shish</button>
        </div>
        ${!allTgAccounts.length ? html`<p class="form-hint">Hali botdan ro'yxatdan o'tgan hech kim yo'q.</p>` : ''}
      `;
      fieldsEl.appendChild(field);

      const linkedListEl = field.querySelector(`#${fieldId}-linked`);
      const pickerEl = field.querySelector(`#${fieldId}-picker`);
      const addBtn = field.querySelector(`#${fieldId}-add-btn`);

      function refreshPicker() {
        const linkedNowIds = new Set(
          Array.from(linkedListEl.querySelectorAll('[data-tg-id]')).map((el) => Number(el.dataset.tgId))
        );
        const available = allTgAccounts.filter((ta) => !linkedNowIds.has(ta.id));
        pickerEl.innerHTML =
          '<option value="">Tanlang...</option>' +
          available.map((ta) => html`<option value="${ta.id}">Chat ID: ${ta.telegram_chat_id} · Tel: ${ta.phone_number}</option>`).join('');
      }

      function addLinkedRow(ta) {
        const itemEl = document.createElement('div');
        itemEl.className = 'checkbox-item';
        itemEl.dataset.tgId = ta.id;
        itemEl.innerHTML = html`
          <input type="checkbox" ${ta.is_active !== false ? 'checked' : ''} />
          <span>Chat ID: ${ta.telegram_chat_id} · Tel: ${ta.phone_number}</span>
          <button type="button" class="item-icon-btn danger" title="Olib tashlash" aria-label="Olib tashlash">${ICONS.trash}</button>
        `;
        itemEl.querySelector('button').addEventListener('click', () => {
          itemEl.remove();
          refreshPicker();
        });
        linkedListEl.appendChild(itemEl);
      }

      linkedInitial.forEach(addLinkedRow);
      refreshPicker();

      addBtn.addEventListener('click', () => {
        const selectedId = Number(pickerEl.value);
        if (!selectedId) return;
        const ta = allTgAccounts.find((t) => t.id === selectedId);
        if (!ta) return;
        addLinkedRow({ ...ta, is_active: true });
        refreshPicker();
      });
      continue;
    }
    const numericAttrs = extra.type === 'number' ? ' min="0" step="0.01"' : '';
    const requiredAttr = extra.required ? ' required' : '';
    field.innerHTML = html`<label for="${fieldId}">${extra.label}</label><input type="${extra.type}" id="${fieldId}"${numericAttrs}${requiredAttr} />`;
    const input = field.querySelector('input');
    fieldsEl.appendChild(field);
    if (row && row[extra.dbKey] != null) {
      input.value = row[extra.dbKey];
    } else if (!row && extra.type === 'date') {
      input.value = todayDateInputValue();
    }
    if (!extra.excludeFromName) autoNameInputs.push(input);
  }

  if (config.nameAuto) {
    const recomputeName = () => {
      const parts = autoNameInputs.map((el) => {
        if (el.tagName === 'SELECT') {
          const selected = el.options[el.selectedIndex];
          return selected && selected.value ? selected.textContent : '';
        }
        return el.value.trim();
      });
      nameInput.value = parts.filter(Boolean).join(' ');
    };
    autoNameInputs.forEach((el) => el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', recomputeName));
    recomputeName();
  }

  if (config.nameLast) fieldsEl.appendChild(nameField);

  // "Passiv" - belgilansa, bu yozuv eski hujjatlar/ro'yxatda ko'rinishda
  // qolaveradi, lekin YANGI hujjat yaratishda tanlov ro'yxatida (select)
  // endi chiqmaydi (passiveOptions() ga qarang).
  if (config.passive) {
    const passiveField = document.createElement('div');
    passiveField.className = 'form-field';
    passiveField.innerHTML = html`<label class="checkbox-item"><input type="checkbox" id="${prefix}is-passive" ${
      row?.is_passive ? 'checked' : ''
    } /><span>Passiv (yangi hujjatlarda tanlov ro'yxatida ko'rinmaydi)</span></label>`;
    fieldsEl.appendChild(passiveField);
  }
}

function collectLookupFormPayload(config, container, idPrefix) {
  const fieldsEl = container || dataFormFieldsEl;
  const prefix = idPrefix || 'data-field-';
  const name = fieldsEl.querySelector(`#${prefix}name`).value.trim();
  const payload = { name };
  config.parents.forEach((parent) => {
    const value = fieldsEl.querySelector(`#${prefix}${parent.key}`).value;
    payload[parent.key] = value ? Number(value) : null;
  });
  (config.extraFields || []).forEach((extra) => {
    if (extra.type === 'directions-multiselect') {
      payload[extra.key] = Array.from(
        fieldsEl.querySelectorAll(`#${prefix}${extra.key} input[type="checkbox"]:checked`)
      ).map((checkbox) => Number(checkbox.value));
      return;
    }
    if (extra.type === 'livestock-parent') {
      const selectEl = fieldsEl.querySelector(`#${prefix}${extra.key}`);
      if (selectEl && !selectEl.disabled) payload[extra.key] = selectEl.value ? Number(selectEl.value) : null;
      return;
    }
    const value = fieldsEl.querySelector(`#${prefix}${extra.key}`).value;
    if (extra.type === 'number') {
      payload[extra.key] = value ? Number(value) : null;
    } else {
      payload[extra.key] = value ? value.trim() : null;
    }
  });
  if (config.passive) {
    payload.isPassive = fieldsEl.querySelector(`#${prefix}is-passive`).checked;
  }
  return payload;
}

// Inline "+ Yangi qo'shish..." affordance for <select> elements throughout
// Hujjatlar forms: lets the user create a Ma'lumotlar entity (counterparty,
// expense type, investor, fixed asset, product, ...) without leaving the
// document form. Reuses RESOURCE_CONFIG so the popup form matches the
// Ma'lumotlar section's fields/validation exactly.
const INLINE_CREATE_NEW_VALUE = '__inline_create_new__';
let inlineCreateResolve = null;

function buildInlineCreateOption() {
  const option = document.createElement('option');
  option.value = INLINE_CREATE_NEW_VALUE;
  option.textContent = "+ Yangi qo'shish...";
  return option;
}

function closeInlineCreateModal() {
  inlineCreateModalOverlay?.classList.add('hidden');
  if (inlineCreateFormErrorEl) inlineCreateFormErrorEl.textContent = '';
  if (inlineCreateResolve) {
    const resolve = inlineCreateResolve;
    inlineCreateResolve = null;
    resolve(null);
  }
}

function openInlineCreateModal(resource, prefillRow) {
  const config = RESOURCE_CONFIG[resource];
  if (inlineCreateModalTitleEl) inlineCreateModalTitleEl.textContent = `${config.label} qo'shish`;
  if (inlineCreateFormErrorEl) inlineCreateFormErrorEl.textContent = '';
  inlineCreateFormEl.dataset.resource = resource;
  inlineCreateModalOverlay?.classList.remove('hidden');
  renderLookupFormFields(config, prefillRow || null, inlineCreateFormFieldsEl, 'inline-field-');

  return new Promise((resolve) => {
    inlineCreateResolve = resolve;
  });
}

async function handleInlineCreateSubmit(event) {
  event.preventDefault();
  const resource = inlineCreateFormEl?.dataset.resource;
  if (!resource) return;
  const config = RESOURCE_CONFIG[resource];
  const payload = collectLookupFormPayload(config, inlineCreateFormFieldsEl, 'inline-field-');

  try {
    const { id } = await apiRequest(`/api/${resource}`, { method: 'POST', body: JSON.stringify(payload) });
    inlineCreateModalOverlay?.classList.add('hidden');
    const resolve = inlineCreateResolve;
    inlineCreateResolve = null;
    if (resolve) resolve({ id, name: payload.name });
  } catch (error) {
    if (inlineCreateFormErrorEl) inlineCreateFormErrorEl.textContent = error.message;
  }
}

inlineCreateFormEl?.addEventListener('submit', handleInlineCreateSubmit);
inlineCreateModalCloseBtn?.addEventListener('click', closeInlineCreateModal);
inlineCreateFormCancelBtn?.addEventListener('click', closeInlineCreateModal);
inlineCreateModalOverlay?.addEventListener('click', (event) => {
  if (event.target === inlineCreateModalOverlay) closeInlineCreateModal();
});

// selectEl: the <select> to augment. resourceGetter: () => resource key
// (string) currently applicable, e.g. suppliers/customers/expense-types/
// investors/fixed-assets/products - may change dynamically (counterparty
// type selects). onCreated(newRow) lets callers patch sibling selects fed
// by the same lookup on the same screen.
function attachCreateNewOption(selectEl, resourceGetter, onCreated, prefillGetter) {
  if (!selectEl || selectEl.dataset.inlineCreateAttached) return;
  selectEl.dataset.inlineCreateAttached = '1';
  let previousValue = selectEl.value;

  selectEl.addEventListener('mousedown', () => {
    previousValue = selectEl.value;
  });

  selectEl.addEventListener('change', async () => {
    if (selectEl.value !== INLINE_CREATE_NEW_VALUE) {
      previousValue = selectEl.value;
      return;
    }
    const resource = typeof resourceGetter === 'function' ? resourceGetter() : resourceGetter;
    if (!resource) {
      selectEl.value = previousValue;
      return;
    }
    const prefillRow = typeof prefillGetter === 'function' ? prefillGetter() : null;
    const created = await openInlineCreateModal(resource, prefillRow);
    if (!created) {
      selectEl.value = previousValue;
      return;
    }
    const option = document.createElement('option');
    option.value = String(created.id);
    option.textContent = created.name;
    selectEl.insertBefore(option, selectEl.querySelector(`option[value="${INLINE_CREATE_NEW_VALUE}"]`));
    selectEl.value = String(created.id);
    previousValue = selectEl.value;
    if (onCreated) onCreated(created);
    selectEl.dispatchEvent(new Event('change'));
  });

  if (!selectEl.querySelector(`option[value="${INLINE_CREATE_NEW_VALUE}"]`)) {
    selectEl.appendChild(buildInlineCreateOption());
  }
}

// 1/x hisoblab, 6 xonagacha yaxlitlaydi, lekin ortiqcha dumli nollarni
// ("12000.000000") olib tashlaydi - Number(...).toString() buni avtomatik
// qiladi (qiymat allaqachon 6 xonaga kesilgan bo'lgani uchun aniqlik
// yo'qolmaydi).
function formatInverseRateValue(rate) {
  const inv = 1 / Number(rate);
  if (!Number.isFinite(inv)) return '';
  return Number(inv.toFixed(6)).toString();
}

// Kurs ikkita valyuta orasida erkin tanlanadi (masalan "1 Yevro = necha
// Dollar"), shuning uchun umumiy renderLookupFormFields o'rniga alohida
// forma - ikkita valyuta select'i bitta umumiy ro'yxatdan to'ldiriladi.
// DB semantikasi: har bir yozuv "1 currency_id = rate dona base_currency_id"
// (server.js: convertCurrencyAmount izohiga qarang). Shuning uchun bu yerda
// currency_id = kompaniyaning asosiy valyutasi, base_currency_id = foydalanuvchi
// tanlagan valyuta qilib saqlanadi - natijada "1 Dollar = 12500 Sum" kabi
// tabiiy o'qiladigan kurs hosil bo'ladi.
async function renderCurrencyRateFormFields(row) {
  if (!dataFormFieldsEl) return;
  const [currencies, companies] = await Promise.all([apiRequest('/api/currencies'), apiRequest('/api/companies')]);
  const companyCurrencyId = row
    ? row.currency_id
    : companies.find((c) => c.id === currentProfile?.company_id)?.parent_id || null;
  const companyCurrency = currencies.find((c) => c.id === companyCurrencyId);

  const optionsHtml = (selectedId) =>
    raw(
      '<option value="">Tanlang...</option>' +
        currencies
          .filter((c) => c.id !== companyCurrencyId)
          .map((c) => html`<option value="${c.id}"${raw(String(c.id) === String(selectedId) ? ' selected' : '')}>${c.name}</option>`)
          .join('')
    );

  dataFormFieldsEl.innerHTML = html`
    <div class="form-row">
      <div class="form-field">
        <label for="data-field-currency">Qaysi valyutaning kursini kiritmoqchisiz</label>
        <select id="data-field-currency" required>${optionsHtml(row ? row.base_currency_id : '')}</select>
      </div>
      <div class="form-field">
        <label for="data-field-rate-date">Sana</label>
        <input type="date" id="data-field-rate-date" required />
      </div>
    </div>
    <div class="form-row">
      <div class="form-field">
        <label for="data-field-rate">1 <span id="data-field-rate-company-label">${companyCurrency ? companyCurrency.name : 'kompaniya valyutasi'}</span> = necha <span id="data-field-rate-selected-label-1"></span></label>
        <input type="text" inputmode="decimal" id="data-field-rate" required ${companyCurrency ? '' : 'disabled'} />
      </div>
      <div class="form-field">
        <label for="data-field-rate-inverse">1 <span id="data-field-rate-selected-label-2"></span> = necha ${companyCurrency ? companyCurrency.name : 'kompaniya valyutasi'}</label>
        <input type="text" inputmode="decimal" id="data-field-rate-inverse" ${companyCurrency ? '' : 'disabled'} />
      </div>
    </div>
    ${companyCurrency ? '' : html`<div class="form-row" style="color:#b91c1c;">Avval Ma'lumotlar → Kompaniya bo'limida asosiy valyutani tanlang.</div>`}
  `;
  dataFormFieldsEl.querySelector('#data-field-rate-date').value = row ? row.rate_date.slice(0, 10) : todayDateInputValue();
  setupAmountInput(dataFormFieldsEl.querySelector('#data-field-rate'), row ? row.rate : '');
  setupAmountInput(dataFormFieldsEl.querySelector('#data-field-rate-inverse'), row && row.rate ? formatInverseRateValue(row.rate) : '');
  dataFormFieldsEl.dataset.companyCurrencyId = companyCurrencyId || '';
  dataFormFieldsEl.dataset.companyCurrencyName = companyCurrency ? companyCurrency.name : '';

  const currencySelect = dataFormFieldsEl.querySelector('#data-field-currency');
  const rateInput = dataFormFieldsEl.querySelector('#data-field-rate');
  const inverseInput = dataFormFieldsEl.querySelector('#data-field-rate-inverse');
  const label1 = dataFormFieldsEl.querySelector('#data-field-rate-selected-label-1');
  const label2 = dataFormFieldsEl.querySelector('#data-field-rate-selected-label-2');

  const updateLabels = () => {
    const currencyName = currencySelect.options[currencySelect.selectedIndex]?.textContent || '...';
    label1.textContent = currencyName;
    label2.textContent = currencyName;
  };
  let syncing = false;
  rateInput.addEventListener('input', () => {
    if (syncing) return;
    const rateValue = parseAmountInputValue(rateInput.value);
    if (!rateValue || Number(rateValue) <= 0) return;
    syncing = true;
    inverseInput.value = formatInverseRateValue(rateValue);
    syncing = false;
  });
  inverseInput.addEventListener('input', () => {
    if (syncing) return;
    const inverseValue = parseAmountInputValue(inverseInput.value);
    if (!inverseValue || Number(inverseValue) <= 0) return;
    syncing = true;
    rateInput.value = formatInverseRateValue(inverseValue);
    syncing = false;
  });
  currencySelect.addEventListener('change', updateLabels);
  updateLabels();
}

function collectCurrencyRatePayload() {
  const currencySelect = dataFormFieldsEl.querySelector('#data-field-currency');
  const baseCurrencyId = currencySelect.value;
  const currencyId = dataFormFieldsEl.dataset.companyCurrencyId;
  const companyCurrencyName = dataFormFieldsEl.dataset.companyCurrencyName || '';
  const rate = parseAmountInputValue(dataFormFieldsEl.querySelector('#data-field-rate').value);
  const baseCurrencyName = currencySelect.options[currencySelect.selectedIndex]?.textContent || '';

  return {
    name: companyCurrencyName && baseCurrencyName ? `${companyCurrencyName} → ${baseCurrencyName}` : '',
    currencyId: currencyId ? Number(currencyId) : null,
    baseCurrencyId: baseCurrencyId ? Number(baseCurrencyId) : null,
    rateDate: dataFormFieldsEl.querySelector('#data-field-rate-date').value,
    rate: rate ? Number(rate) : null,
  };
}

// "Passiv" (is_passive) deb belgilangan yozuvlar YANGI tanlov ro'yxatida
// (select) ko'rinmasligi kerak - lekin hujjat/yozuv ALLAQACHON o'sha
// qiymatga ishora qilayotgan bo'lsa (masalan eski hujjatni tahrirlashda),
// shu qiymat ro'yxatda qolaveradi, aks holda tanlov bo'sh ko'rinib qolardi.
// Har bir Ta'minotchi/Mijoz/Jismoniy shaxs/Investor/Xarajat nomi/Kassa/
// Asosiy vosita/Mahsulot select'ini quruvchi joyda ishlatiladi.
function passiveOptions(rows, selectedId) {
  return (rows || []).filter((r) => !r.is_passive || (selectedId != null && String(r.id) === String(selectedId)));
}

function populateCascadingSelect(selectEl, allRows, parentValue, selectedId, emptyPlaceholder) {
  if (!parentValue) {
    selectEl.innerHTML = html`<option value="">${emptyPlaceholder}</option>`;
    selectEl.disabled = true;
    return;
  }
  const filtered = allRows.filter((r) => String(r.parent_id) === String(parentValue));
  selectEl.innerHTML =
    '<option value="">Tanlang...</option>' + filtered.map((r) => html`<option value="${r.id}">${r.name}</option>`).join('');
  selectEl.disabled = false;
  if (selectedId) selectEl.value = String(selectedId);
}

// Hujjat formalarida Kompaniya/Filial/Hudud kaskadini bir xil tarzda
// chizish va ulash uchun umumiy yordamchilar. Hudud select'i formaning
// o'zida mavjud bo'ladi (id="${idPrefix}-region"); bu yerda unga
// Kompaniya va Filial select'lari qo'shib, kaskad bog'lanadi.
function orgCascadeCompanyBranchHtml(idPrefix) {
  return raw(html`
    <div class="form-field">
      <label for="${idPrefix}-company">Kompaniya</label>
      <select id="${idPrefix}-company">
        <option value="">Tanlang...</option>
      </select>
    </div>
    <div class="form-field">
      <label for="${idPrefix}-branch">Filial</label>
      <select id="${idPrefix}-branch" disabled>
        <option value="">Avval kompaniyani tanlang</option>
      </select>
    </div>
  `);
}

function wireOrgCascade({ container, idPrefix, companies, branches, regions, selectedRegionId, hasOwnBranchSelect }) {
  const companySelect = container.querySelector(`#${idPrefix}-company`);
  const branchSelect = container.querySelector(`#${idPrefix}-branch`);
  const regionSelect = container.querySelector(`#${idPrefix}-region`);
  if (!companySelect || !branchSelect || !regionSelect) return;

  companySelect.insertAdjacentHTML('beforeend', companies.map((c) => html`<option value="${c.id}">${c.name}</option>`).join(''));

  companySelect.addEventListener('change', () => {
    populateCascadingSelect(branchSelect, branches, companySelect.value, null, 'Avval kompaniyani tanlang');
    if (hasOwnBranchSelect) {
      regionSelect.innerHTML = '<option value="">Avval filialni tanlang</option>';
      regionSelect.disabled = true;
    } else {
      populateCascadingSelect(regionSelect, regions, '', null, 'Avval filialni tanlang');
    }
  });
  if (!hasOwnBranchSelect) {
    branchSelect.addEventListener('change', () => {
      populateCascadingSelect(regionSelect, regions, branchSelect.value, null, 'Avval filialni tanlang');
    });
  }

  let branchId = null;
  let regionId = selectedRegionId || null;
  if (selectedRegionId) {
    const regionRow = regions.find((r) => String(r.id) === String(selectedRegionId));
    branchId = regionRow ? regionRow.parent_id : null;
  } else if (currentProfile?.branch_id) {
    branchId = currentProfile.branch_id;
    regionId = currentProfile.region_id || null;
  }
  const branchRow = branchId ? branches.find((b) => String(b.id) === String(branchId)) : null;
  const companyId = branchRow ? branchRow.parent_id : currentProfile?.company_id || null;

  if (companyId) {
    companySelect.value = String(companyId);
    populateCascadingSelect(branchSelect, branches, companyId, branchId, 'Avval kompaniyani tanlang');
  }
  if (!hasOwnBranchSelect && branchId) {
    populateCascadingSelect(regionSelect, regions, branchId, regionId, 'Avval filialni tanlang');
  }
}

async function renderUserFormFields(row) {
  if (!dataFormFieldsEl) return;

  const [companies, branches, regions, warehouses, cashRegisters] = await Promise.all([
    apiRequest('/api/companies'),
    apiRequest('/api/branches'),
    apiRequest('/api/regions'),
    apiRequest('/api/warehouses'),
    apiRequest('/api/cash-registers'),
  ]);

  dataFormFieldsEl.innerHTML = html`
    <div class="form-field">
      <label for="data-field-login">Login</label>
      <input type="text" id="data-field-login" autocomplete="off" ${row ? 'disabled' : 'required'} />
    </div>
    <div class="form-field">
      <label for="data-field-displayname">Ism</label>
      <input type="text" id="data-field-displayname" required />
    </div>
    <div class="form-field">
      <label for="data-field-password">${row ? 'Yangi parol (ixtiyoriy)' : 'Parol'}</label>
      <input type="password" id="data-field-password" autocomplete="new-password" ${row ? '' : 'required'} />
    </div>
    <div class="form-field">
      <label for="user-field-company">Kompaniya</label>
      <select id="user-field-company">
        <option value="">Tanlanmagan</option>
        ${companies.map((c) => html`<option value="${c.id}">${c.name}</option>`)}
      </select>
    </div>
    <div class="form-field">
      <label for="user-field-branch">Filial</label>
      <select id="user-field-branch" disabled>
        <option value="">Avval kompaniyani tanlang</option>
      </select>
    </div>
    <div class="form-field">
      <label for="user-field-region">Hudud</label>
      <select id="user-field-region" disabled>
        <option value="">Avval filialni tanlang</option>
      </select>
    </div>
    <div class="form-field">
      <label for="user-field-warehouse">Ombor</label>
      <select id="user-field-warehouse" disabled>
        <option value="">Avval hududni tanlang</option>
      </select>
    </div>
    <div class="form-field">
      <label>Ruxsat etilgan kassalar</label>
      <div class="checkbox-list" id="user-field-cash-registers">
        ${
          // Passiv kassa yangi tayinlash uchun taklif qilinmaydi, lekin bu
          // foydalanuvchi ALLAQACHON o'shanga ruxsatli bo'lsa (tahrirlash),
          // checkbox'i qolaveradi - aks holda tanlovi jimgina yo'qolib
          // qolardi. Mirrors passiveOptions(), lekin bu yerda bitta emas,
          // bir NECHTA (ruxsat etilgan) id saqlanishi kerak.
          (() => {
            const assignedIds = new Set((row?.cash_registers || []).map((c) => String(c.id)));
            return cashRegisters.filter((c) => !c.is_passive || assignedIds.has(String(c.id)));
          })()
            .map(
              (c) => html`
          <label class="checkbox-item">
            <input type="checkbox" value="${c.id}" />
            <span>${c.name}</span>
          </label>
        `
            )
        }
      </div>
      <p class="form-hint">Hech narsa tanlanmasa, foydalanuvchi barcha kassalardan foydalana oladi.</p>
    </div>
    <div class="form-field">
      <label class="checkbox-item">
        <input type="checkbox" id="user-field-is-admin" />
        <span>Admin (foydalanuvchilarni va huquqlarni boshqaradi)</span>
      </label>
    </div>
    ${
      // Administrator huquqini faqat Administratorning o'zi bera oladi -
      // server ham shuni talab qiladi, bu yerda esa maydon boshqalarga
      // umuman ko'rinmaydi (belgilamoqchi bo'lsa 403 olardi).
      isAdministrator()
        ? html`<div class="form-field">
            <label class="checkbox-item">
              <input type="checkbox" id="user-field-is-superadmin" />
              <span>Administrator (barcha kompaniyalar ma'lumotini ko'radi)</span>
            </label>
            <p class="form-hint">
              Admin faqat o'z kompaniyasi ichida ishlaydi. Administrator esa barcha kompaniyalarni ko'radi va
              hujjatlar ro'yxatida "Kompaniya" filtri unga ochiladi. Admin huquqini ham o'z ichiga oladi.
            </p>
          </div>`
        : ''
    }
    <div class="form-field">
      <label>Hujjatlar bo'yicha huquqlar</label>
      <div class="checkbox-list" id="user-field-permissions">
        <label class="checkbox-item">
          <input type="checkbox" id="user-field-can-create" checked />
          <span>Yaratish</span>
        </label>
        <label class="checkbox-item">
          <input type="checkbox" id="user-field-can-edit" checked />
          <span>Tahrirlash</span>
        </label>
        <label class="checkbox-item">
          <input type="checkbox" id="user-field-can-delete" checked />
          <span>O'chirish</span>
        </label>
      </div>
      <p class="form-hint">Kirim/Chiqim, Xarajat va Boshlang'ich holat hujjatlariga tegishli.</p>
    </div>
  `;

  if (row) {
    dataFormFieldsEl.querySelector('#data-field-login').value = row.login;
    dataFormFieldsEl.querySelector('#data-field-displayname').value = row.display_name;
    dataFormFieldsEl.querySelector('#user-field-is-admin').checked = !!row.is_admin;
    const superadminEl = dataFormFieldsEl.querySelector('#user-field-is-superadmin');
    if (superadminEl) superadminEl.checked = !!row.is_superadmin;
    dataFormFieldsEl.querySelector('#user-field-can-create').checked = !!row.can_create_documents;
    dataFormFieldsEl.querySelector('#user-field-can-edit').checked = !!row.can_edit_documents;
    dataFormFieldsEl.querySelector('#user-field-can-delete').checked = !!row.can_delete_documents;
  }

  const companySelect = dataFormFieldsEl.querySelector('#user-field-company');
  const branchSelect = dataFormFieldsEl.querySelector('#user-field-branch');
  const regionSelect = dataFormFieldsEl.querySelector('#user-field-region');
  const warehouseSelect = dataFormFieldsEl.querySelector('#user-field-warehouse');

  companySelect.addEventListener('change', () => {
    populateCascadingSelect(branchSelect, branches, companySelect.value, null, 'Avval kompaniyani tanlang');
    populateCascadingSelect(regionSelect, regions, '', null, 'Avval filialni tanlang');
    populateCascadingSelect(warehouseSelect, warehouses, '', null, 'Avval hududni tanlang');
  });
  branchSelect.addEventListener('change', () => {
    populateCascadingSelect(regionSelect, regions, branchSelect.value, null, 'Avval filialni tanlang');
    populateCascadingSelect(warehouseSelect, warehouses, '', null, 'Avval hududni tanlang');
  });
  regionSelect.addEventListener('change', () => {
    populateCascadingSelect(warehouseSelect, warehouses, regionSelect.value, null, 'Avval hududni tanlang');
  });

  if (row) {
    if (row.company_id) companySelect.value = String(row.company_id);
    if (row.company_id) populateCascadingSelect(branchSelect, branches, row.company_id, row.branch_id, 'Avval kompaniyani tanlang');
    if (row.branch_id) populateCascadingSelect(regionSelect, regions, row.branch_id, row.region_id, 'Avval filialni tanlang');
    if (row.region_id) populateCascadingSelect(warehouseSelect, warehouses, row.region_id, row.warehouse_id, 'Avval hududni tanlang');

    const assignedIds = row.cash_registers.map((c) => String(c.id));
    const cashList = dataFormFieldsEl.querySelector('#user-field-cash-registers');
    cashList.querySelectorAll('input[type="checkbox"]').forEach((checkbox) => {
      checkbox.checked = assignedIds.includes(checkbox.value);
    });
  }
}

async function renderTgAccountFormFields(row) {
  if (!dataFormFieldsEl) return;
  dataFormFieldsEl.innerHTML = html`
    <div class="form-field">
      <label for="data-field-tg-chat-id">Telegram Chat ID</label>
      <input type="text" id="data-field-tg-chat-id" disabled />
    </div>
    <div class="form-field">
      <label for="data-field-tg-first-name">Ism</label>
      <input type="text" id="data-field-tg-first-name" />
    </div>
    <div class="form-field">
      <label for="data-field-tg-last-name">Familiya</label>
      <input type="text" id="data-field-tg-last-name" />
    </div>
    <div class="form-field">
      <label for="data-field-tg-username">Telegram username</label>
      <input type="text" id="data-field-tg-username" />
    </div>
    <div class="form-field">
      <label for="data-field-tg-phone">Telefon raqami</label>
      <input type="text" id="data-field-tg-phone" required />
    </div>
  `;
  if (row) {
    dataFormFieldsEl.querySelector('#data-field-tg-chat-id').value = row.telegram_chat_id;
    dataFormFieldsEl.querySelector('#data-field-tg-first-name').value = row.telegram_first_name || '';
    dataFormFieldsEl.querySelector('#data-field-tg-last-name').value = row.telegram_last_name || '';
    dataFormFieldsEl.querySelector('#data-field-tg-username').value = row.telegram_username || '';
    dataFormFieldsEl.querySelector('#data-field-tg-phone').value = row.phone_number || '';
  }
}

async function openDataForm(row) {
  const config = RESOURCE_CONFIG[activeResource];
  // Tg Account yozuvlari botning ro'yxatdan o'tish oqimi orqali yaratiladi -
  // qo'lda qo'shish formasi yo'q (dataAddBtn shu resurs uchun berkitilgan),
  // lekin admin keyinchalik ism/telefon kabi maydonlarni tahrirlay oladi.
  if (config.isTgAccount && !row) return;

  modalMode = 'data';
  editingId = row ? row.id : null;
  if (dataFormErrorEl) dataFormErrorEl.textContent = '';
  if (dataModalTitleEl) {
    dataModalTitleEl.textContent = row ? `${config.label} — tahrirlash` : `${config.label} qo'shish`;
  }
  dataModalOverlay?.classList.remove('hidden');

  if (config.isUsers) {
    await renderUserFormFields(row);
  } else if (config.isCurrencyRate) {
    await renderCurrencyRateFormFields(row);
  } else if (config.isTgAccount) {
    await renderTgAccountFormFields(row);
  } else if (config.isLivestockBatch) {
    await renderLivestockBatchFormFields(row);
  } else {
    await renderLookupFormFields(config, row);
    // Maxsus raqamni dastur beradi, foydalanuvchi xohlasa o'zgartiradi.
    if (activeResource === 'livestock-animals' && !row) {
      const tagInput = dataFormFieldsEl.querySelector('#data-field-tagNumber');
      if (tagInput && !tagInput.value) tagInput.value = (await apiRequest('/api/livestock-animals-next-tag')).tagNumber;
    }
  }
}

function collectFormPayload(config) {
  if (config.isCurrencyRate) return collectCurrencyRatePayload();
  if (config.isLivestockBatch) return collectLivestockBatchPayload();
  if (config.isTgAccount) {
    return {
      telegramFirstName: dataFormFieldsEl.querySelector('#data-field-tg-first-name').value.trim(),
      telegramLastName: dataFormFieldsEl.querySelector('#data-field-tg-last-name').value.trim(),
      telegramUsername: dataFormFieldsEl.querySelector('#data-field-tg-username').value.trim(),
      phoneNumber: dataFormFieldsEl.querySelector('#data-field-tg-phone').value.trim(),
    };
  }
  if (config.isUsers) {
    const displayName = dataFormFieldsEl.querySelector('#data-field-displayname').value.trim();
    const password = dataFormFieldsEl.querySelector('#data-field-password').value;
    const companyId = dataFormFieldsEl.querySelector('#user-field-company').value;
    const branchId = dataFormFieldsEl.querySelector('#user-field-branch').value;
    const regionId = dataFormFieldsEl.querySelector('#user-field-region').value;
    const warehouseId = dataFormFieldsEl.querySelector('#user-field-warehouse').value;
    const cashRegisterIds = Array.from(
      dataFormFieldsEl.querySelectorAll('#user-field-cash-registers input[type="checkbox"]:checked')
    ).map((checkbox) => Number(checkbox.value));

    const payload = {
      displayName,
      companyId: companyId ? Number(companyId) : null,
      branchId: branchId ? Number(branchId) : null,
      regionId: regionId ? Number(regionId) : null,
      warehouseId: warehouseId ? Number(warehouseId) : null,
      cashRegisterIds,
      isAdmin: dataFormFieldsEl.querySelector('#user-field-is-admin').checked,
      canCreateDocuments: dataFormFieldsEl.querySelector('#user-field-can-create').checked,
      canEditDocuments: dataFormFieldsEl.querySelector('#user-field-can-edit').checked,
      canDeleteDocuments: dataFormFieldsEl.querySelector('#user-field-can-delete').checked,
    };
    // Maydon faqat Administratorda mavjud. Boshqalarda umuman yuborilmaydi
    // (undefined emas, kalitning o'zi yo'q) - server aynan shunda mavjud
    // qiymatni saqlab qoladi, ya'ni oddiy admin foydalanuvchini saqlaganda
    // uning Administrator huquqi tasodifan o'chib ketmaydi.
    const superadminEl = dataFormFieldsEl.querySelector('#user-field-is-superadmin');
    if (superadminEl) payload.isSuperadmin = superadminEl.checked;
    if (!editingId) payload.login = dataFormFieldsEl.querySelector('#data-field-login').value.trim();
    if (password) payload.password = password;
    return payload;
  }

  const name = dataFormFieldsEl.querySelector('#data-field-name').value.trim();
  const payload = { name };
  config.parents.forEach((parent) => {
    const value = dataFormFieldsEl.querySelector(`#data-field-${parent.key}`).value;
    payload[parent.key] = value ? Number(value) : null;
  });
  (config.extraFields || []).forEach((extra) => {
    if (extra.type === 'directions-multiselect') {
      payload[extra.key] = Array.from(
        dataFormFieldsEl.querySelectorAll(`#data-field-${extra.key} input[type="checkbox"]:checked`)
      ).map((checkbox) => Number(checkbox.value));
      return;
    }
    if (extra.type === 'tg-accounts-linker') {
      payload[extra.key] = Array.from(dataFormFieldsEl.querySelectorAll(`#data-field-${extra.key}-linked [data-tg-id]`)).map((itemEl) => ({
        id: Number(itemEl.dataset.tgId),
        isActive: itemEl.querySelector('input[type="checkbox"]').checked,
      }));
      return;
    }
    if (extra.type === 'livestock-parent') {
      // Tug'ilgan qo'zida maydon disabled - kalit umuman yuborilmaydi.
      const selectEl = dataFormFieldsEl.querySelector(`#data-field-${extra.key}`);
      if (selectEl && !selectEl.disabled) payload[extra.key] = selectEl.value ? Number(selectEl.value) : null;
      return;
    }
    const value = dataFormFieldsEl.querySelector(`#data-field-${extra.key}`).value;
    if (extra.type === 'number') {
      payload[extra.key] = value ? Number(value) : null;
    } else {
      payload[extra.key] = value ? value.trim() : null;
    }
  });
  if (config.passive) {
    payload.isPassive = dataFormFieldsEl.querySelector('#data-field-is-passive').checked;
  }
  return payload;
}

// Saqlash tugmasini tez-tez bir necha marta bosish bir xil hujjatni
// bir necha marta yaratib yubormasligi uchun - so'rov tugamaguncha
// qayta yuborishning oldini olamiz va tugmani vaqtincha o'chiramiz.
let isSavingForm = false;

async function handleDataFormSubmit(event) {
  event.preventDefault();
  if (isSavingForm) return;

  isSavingForm = true;
  const submitBtn = dataFormEl?.querySelector('button[type="submit"]');
  if (submitBtn) submitBtn.disabled = true;

  try {
    if (modalMode === 'doc') {
      await handleDocFormSubmit();
      return;
    }

    const config = RESOURCE_CONFIG[activeResource];
    const payload = collectFormPayload(config);

    try {
      if (editingId) {
        await apiRequest(`/api/${activeResource}/${editingId}`, { method: 'PUT', body: JSON.stringify(payload) });
      } else {
        await apiRequest(`/api/${activeResource}`, { method: 'POST', body: JSON.stringify(payload) });
      }
      if (activeResource === 'expense-types' || activeResource === 'expense-names') {
        expenseTypesCache = null;
        expenseNamesCache = null;
      }
      closeDataForm();
      await loadActiveResourceList();
      if (activeResource === 'cash-registers') await refreshDashboard();
    } catch (error) {
      if (dataFormErrorEl) dataFormErrorEl.textContent = error.message;
    }
  } finally {
    isSavingForm = false;
    if (submitBtn) submitBtn.disabled = false;
  }
}

function getRowMeta(config, row) {
  if (config.isUsers) {
    const orgParts = [row.company_name, row.branch_name, row.region_name, row.warehouse_name].filter(Boolean);
    const kassaLabel = row.cash_registers.length ? `${row.cash_registers.length} ta kassa` : 'Barcha kassalar';
    const permLabel = row.is_superadmin
      ? 'Administrator'
      : row.is_admin
      ? 'Admin'
      : [row.can_create_documents && 'Yaratish', row.can_edit_documents && 'Tahrirlash', row.can_delete_documents && "O'chirish"]
          .filter(Boolean)
          .join(', ') || 'Huquqsiz';
    return [row.login, ...orgParts, kassaLabel, permLabel].join(' · ');
  }
  if (activeResource === 'cash-registers') {
    return [row.currency_name, row.type_name, `Qoldiq: ${amountFormatter.format(row.current_balance)}`]
      .filter(Boolean)
      .join(' · ');
  }
  if (activeResource === 'livestock-batches') {
    return [
      row.status === 'closed' ? 'Yopilgan' : null,
      `${row.remaining_head_count}/${row.head_count} bosh`,
      `${amountFormatter.format(row.purchase_amount)} ${row.currency_name}`,
      row.warehouse_name,
      LIVESTOCK_BATCH_TYPE_LABELS[row.batch_type],
      row.supplier_name,
    ]
      .filter(Boolean)
      .join(' · ');
  }
  if (activeResource === 'livestock-animals') {
    const tagOf = (id) => (id ? currentResourceRows.find((r) => r.id === id)?.tag_number : null);
    const motherTag = tagOf(row.mother_id);
    const fatherTag = tagOf(row.father_id);
    return [
      `№${row.tag_number}`,
      LIVESTOCK_SEX_LABELS[row.sex],
      row.breed,
      row.color,
      row.arrival_date ? livestockDateLabel(row.arrival_date) : null,
      motherTag ? `onasi ${motherTag}` : null,
      fatherTag ? `otasi ${fatherTag}` : null,
    ]
      .filter(Boolean)
      .join(' · ');
  }
  if (activeResource === 'products') {
    return [row.product_type_name, row.brand_name, row.unit_name, row.model, `Artikul: ${row.artikul}`]
      .filter(Boolean)
      .join(' · ');
  }
  if (activeResource === 'currency-rates') {
    const lockLabel = row.is_locked ? ' · Asosiy valyuta (qulflangan)' : '';
    // Bazada har doim "1 currency_name(kompaniya valyutasi) = rate
    // base_currency_name(tanlangan valyuta)" saqlanadi - kompaniya valyutasi
    // "arzon" bo'lsa (masalan So'm) bu tabiiy ravishda kichik kasr bo'ladi
    // ("0.0000083" kabi). Shuning uchun bu yerda har doim "katta son" tomoni
    // ko'rsatiladi - to'lov formalaridagi rateInverted bilan bir xil mantiq.
    const rateValue = Number(row.rate);
    const showInverse = rateValue > 0 && rateValue < 1;
    const fromName = showInverse ? row.base_currency_name : row.currency_name;
    const toName = showInverse ? row.currency_name : row.base_currency_name;
    const displayRate = showInverse ? 1 / rateValue : rateValue;
    return `Kurs: 1 ${fromName} = ${amountFormatter.format(displayRate)} ${toName} · ${dateFormatter.format(new Date(row.rate_date))}${lockLabel}`;
  }
  if (activeResource === 'investors') {
    return [`Ulush: ${row.share_percent}%`, row.parent_name].filter(Boolean).join(' · ');
  }
  if (activeResource === 'fixed-assets') {
    const bookValueLabel = row.book_value != null ? `Balans qiymati: ${amountFormatter.format(row.book_value)}` : null;
    return [row.parent_name, bookValueLabel].filter(Boolean).join(' · ');
  }
  if (activeResource === 'branches') {
    return [row.parent_name, row.direction_id_name].filter(Boolean).join(' · ');
  }
  if (activeResource === 'expense-types' || activeResource === 'suppliers' || activeResource === 'customers') {
    return [row.parent_name, row.direction_id_name].filter(Boolean).join(' · ');
  }
  if (config.isTgAccount) {
    const counterpartyLabel = row.counterparty_type
      ? `${RESOURCE_CONFIG[TG_ACCOUNT_COUNTERPARTY_ROUTES[row.counterparty_type]].label}: ${row.counterparty_name || '—'}`
      : null;
    return [
      row.phone_number,
      row.telegram_username ? `@${row.telegram_username}` : null,
      `Chat ID: ${row.telegram_chat_id}`,
      counterpartyLabel,
      dateFormatter.format(new Date(row.created_at)),
    ]
      .filter(Boolean)
      .join(' · ');
  }
  return row.parent_name || '';
}

function renderResourceRow(config, row) {
  const title = config.isUsers
    ? row.display_name
    : config.isTgAccount
    ? [row.telegram_first_name, row.telegram_last_name].filter(Boolean).join(' ') ||
      (row.telegram_username ? `@${row.telegram_username}` : row.phone_number)
    : activeResource === 'currency-rates'
    ? row.base_currency_name
    : row.name;
  const meta = getRowMeta(config, row);
  const iconKey = RESOURCE_ICON[activeResource] || 'tag';
  const counterpartyType = COUNTERPARTY_RESOURCE_TYPE[activeResource];
  const balanceBtnHtml = counterpartyType
    ? html`<button type="button" class="item-icon-btn" data-action="balance" data-id="${row.id}" title="Balans spravkasi" aria-label="Balans spravkasi">${ICONS.fileText}</button>`
    : activeResource === 'livestock-animals'
    ? html`<button type="button" class="item-icon-btn" data-action="pedigree" data-id="${row.id}" title="Shajara" aria-label="Shajara">${ICONS.tree}</button>`
    : '';

  const li = document.createElement('li');
  li.innerHTML = html`
    <div class="item-main">
      <span class="item-lead-icon" aria-hidden="true">${ICONS[iconKey]}</span>
      <div class="item-info">
        <span class="item-title"><span class="doc-type-badge invoice">#${row.id}</span>${
          row.is_passive ? html`<span class="doc-type-badge passive">Passiv</span>` : ''
        }${title}</span>
        ${meta ? html`<span class="item-meta">${meta}</span>` : ''}
      </div>
    </div>
    ${
      row.is_locked
        ? ''
        : rowActionsHtml('action', row.id, {
            allowEdit: canDo('edit') && canEditResourceRow(activeResource, row),
            allowDelete: canDo('delete') && canDeleteResourceRow(activeResource, row),
            extraHtml: balanceBtnHtml,
          })
    }
  `;
  return li;
}

// "Passivlarni ko'rsatish" belgisi o'chiq bo'lsa (standart holat) passiv
// yozuvlar Ma'lumotlar ro'yxatida UMUMAN ko'rinmaydi - faqat shu belgi
// yoqilganda (masalan qaytadan aktiv qilish uchun) ko'rinadi.
let showPassiveItems = false;

async function loadActiveResourceList() {
  const config = RESOURCE_CONFIG[activeResource];
  if (!dataListEl || !dataEmptyEl) return;

  const allRows = await apiRequest(`/api/${activeResource}`);
  const rows = config.passive && !showPassiveItems ? allRows.filter((r) => !r.is_passive) : allRows;
  currentResourceRows = rows;
  dataListEl.innerHTML = '';

  if (!rows.length) {
    dataEmptyEl.classList.remove('hidden');
    return;
  }
  dataEmptyEl.classList.add('hidden');
  rows.forEach((row) => dataListEl.appendChild(renderResourceRow(config, row)));
}

function switchDataCategory(categoryKey) {
  const category = DATA_CATEGORIES.find((c) => c.key === categoryKey);
  if (!category) return;
  activeDataCategory = categoryKey;

  const firstAllowed = category.resources.find((r) => r !== 'users' || currentProfile?.is_admin);
  if (firstAllowed) switchDataResource(firstAllowed);
}

function switchDataResource(resource) {
  activeResource = resource;
  closeDataForm();

  activeDataCategory = DATA_CATEGORIES.find((c) => c.resources.includes(resource))?.key || activeDataCategory;

  dataSubtabsEl?.querySelectorAll('.subtab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.resource === resource);
  });

  const config = RESOURCE_CONFIG[resource];
  if (dataPanelTitleEl) dataPanelTitleEl.textContent = config.label;
  if (dataAddBtn) dataAddBtn.classList.toggle('hidden', !canDo('create') || !!config.isTgAccount || !canCreateResource(resource));

  // Har bir resursga o'tganda standart holatga qaytadi - passiv yozuvlar
  // har doim yashiringan holatdan boshlanadi.
  showPassiveItems = false;
  if (dataShowPassiveToggleEl) dataShowPassiveToggleEl.checked = false;
  dataShowPassiveLabelEl?.classList.toggle('hidden', !config.passive);

  loadActiveResourceList();
}

async function handleDataListClick(event) {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const id = button.dataset.id;
  const action = button.dataset.action;
  const row = currentResourceRows.find((r) => String(r.id) === id);
  if (!row) return;

  if (action === 'balance') {
    const counterpartyType = COUNTERPARTY_RESOURCE_TYPE[activeResource];
    if (counterpartyType) await openBalanceStatement(counterpartyType, row.id, row.name);
    return;
  }

  if (action === 'pedigree') {
    openPedigreeFor(row.id);
    return;
  }

  if (action === 'edit') {
    await openDataForm(row);
    return;
  }

  if (action === 'delete') {
    const config = RESOURCE_CONFIG[activeResource];
    const label = config.isUsers
      ? row.display_name
      : config.isTgAccount
      ? row.phone_number || row.telegram_username || 'Tg Account'
      : row.name;
    if (!(await showConfirm(`"${label}" o'chirilsinmi?`))) return;
    try {
      await apiRequest(`/api/${activeResource}/${id}`, { method: 'DELETE' });
      if (activeResource === 'expense-types' || activeResource === 'expense-names') {
        expenseTypesCache = null;
        expenseNamesCache = null;
      }
      await loadActiveResourceList();
    } catch (error) {
      alert(error.message);
    }
  }
}

// ---------- Hujjatlar: Kirim / Chiqim (cash-in / cash-out) documents ----------

const COUNTERPARTY_META = {
  supplier: { label: 'Ta‘minotchi', source: 'suppliers' },
  customer: { label: 'Mijoz', source: 'customers' },
  individual: { label: 'Jismoniy shaxs', source: 'individuals' },
  investor: { label: 'Investor', source: 'investors' },
};

// Kontragentga jo'natish uchun mo'ljallangan, chop etiladigan qisqa
// spravka: /api/counterparty-balance shu kontragentning barcha manbalar
// (Boshlang'ich qarz, Kirim/Chiqim, Mahsulot kirimi va h.k.) bo'yicha
// joriy balansini valyuta kesimida qaytaradi - shu yerda faqat oxirgi
// holat (musbat/manfiy) o'qish uchun qulay ko'rinishda chiziladi.
async function openBalanceStatement(type, id, name) {
  if (!balanceStatementModalOverlay) return;
  if (balanceStatementNameEl) balanceStatementNameEl.textContent = name || '';
  if (balanceStatementTypeEl) balanceStatementTypeEl.textContent = COUNTERPARTY_META[type]?.label || '';
  if (balanceStatementCompanyEl) balanceStatementCompanyEl.textContent = currentProfile?.company_name || '';
  if (balanceStatementDateEl) balanceStatementDateEl.textContent = dateFormatter.format(new Date());
  if (balanceStatementRowsEl)
    balanceStatementRowsEl.innerHTML = '<li class="balance-statement-loading">Yuklanmoqda...</li>';
  balanceStatementModalOverlay.classList.remove('hidden');

  try {
    const result = await apiRequest(`/api/counterparty-balance?type=${type}&id=${id}`);
    renderBalanceStatementRows(result);
  } catch (error) {
    if (balanceStatementRowsEl)
      balanceStatementRowsEl.innerHTML = html`<li class="balance-statement-error">${error.message}</li>`;
  }
}

function renderBalanceStatementRows(result) {
  if (!balanceStatementRowsEl) return;
  const debts = result.debts || [];
  const capital = result.capital || [];

  if (!debts.length && !capital.length) {
    balanceStatementRowsEl.innerHTML =
      '<li class="balance-statement-zero">Joriy qarz yoki haqdorlik yo‘q. Hisob-kitob to‘liq yopilgan.</li>';
    return;
  }

  // Investorning kiritgan kapitali (investitsiyasi) - qarz/haqdorlikdan
  // ATAYIN alohida ko'rsatiladi: bu qulflangan summa, "qarz" emas. DIQQAT:
  // .map() natijasi (RawHtml massivi) to'g'ridan-to'g'ri shablonga beriladi,
  // .join('') QILINMAYDI - aks holda RawHtml o'rami yo'qolib, tashqi shablon
  // uni oddiy satr deb qayta ekranlab yuboradi (teglar matn sifatida chiqadi).
  const capitalRowsHtml = capital.map(
    (row) => html`
      <li class="balance-statement-row balance-statement-capital">
        <div class="balance-statement-row-main">
          <span class="balance-statement-currency">${row.currency_name}</span>
          <span class="balance-statement-amount">${amountFormatter.format(Number(row.balance))}</span>
        </div>
      </li>
    `
  );

  const debtRowsHtml = debts.map((row) => {
    const owesUs = Number(row.balance) > 0;
    const abs = amountFormatter.format(Math.abs(row.balance));
    const label = owesUs ? 'Sizning qarzingiz' : 'Bizning qarzimiz';
    return html`
      <li class="balance-statement-row ${owesUs ? 'owes-us' : 'owes-them'}">
        <div class="balance-statement-row-main">
          <span class="balance-statement-currency">${row.currency_name}</span>
          <span class="balance-statement-amount">${abs}</span>
        </div>
        <span class="balance-statement-badge">${label}</span>
      </li>
    `;
  });

  balanceStatementRowsEl.innerHTML = html`
    ${capital.length ? html`<li class="balance-statement-section-title">Kiritilgan kapital (investitsiya)</li>` : ''}
    ${capitalRowsHtml}
    ${capital.length && debts.length ? html`<li class="balance-statement-section-title">Foyda ulushi bo'yicha balans</li>` : ''}
    ${debtRowsHtml}
  `;
}

function closeBalanceStatement() {
  balanceStatementModalOverlay?.classList.add('hidden');
}

let activeDocType = 'payment-supplier';
let editingDocId = null;
let pendingInvoiceNumber = null;
let currentDocRows = [];

async function populateCounterpartySelect(selectEl, type, selectedId) {
  if (!type) {
    selectEl.innerHTML = '<option value="">Avval turini tanlang</option>';
    selectEl.disabled = true;
    return;
  }
  selectEl.dataset.counterpartyType = type;
  const rows = await apiRequest(`/api/${COUNTERPARTY_META[type].source}`);
  const options = passiveOptions(rows, selectedId);
  selectEl.innerHTML =
    '<option value="">Tanlang...</option>' + options.map((r) => html`<option value="${r.id}">${r.name}</option>`).join('');
  selectEl.disabled = false;
  if (selectedId) selectEl.value = String(selectedId);
  attachCreateNewOption(selectEl, () => COUNTERPARTY_META[selectEl.dataset.counterpartyType]?.source);
}

// investorPaymentType === 'kapital' bo'lganda ("Investor to'lovi" hujjatida
// investitsiyani qaytarish) qarz balansi emas, investorning KAPITAL qoldig'i
// ko'rsatiladi - aynan shu summa kamayadi, qarzga esa bu to'lov umuman
// tegmaydi (server.js'dagi NOT_CAPITAL_INVESTOR_PAYMENT izohiga qarang).
async function updateCounterpartyBalanceHint(type, id, currencyId, investorPaymentType) {
  const balanceEl = dataFormFieldsEl?.querySelector('#doc-field-debt-balance');
  const balanceLabelEl = dataFormFieldsEl?.querySelector('label[for="doc-field-debt-balance"]');
  if (!balanceEl) return;
  const isCapital = type === 'investor' && investorPaymentType === 'kapital';
  if (balanceLabelEl) balanceLabelEl.textContent = isCapital ? 'Kapital qoldig‘i' : 'Qarz balansi';
  if (!type || !id || !currencyId) {
    balanceEl.value = '';
    return;
  }
  try {
    const result = await apiRequest(`/api/counterparty-balance?type=${type}&id=${id}`);
    if (isCapital) {
      const capitalRow = (result.capital || []).find((r) => String(r.currency_id) === String(currencyId));
      balanceEl.value = capitalRow
        ? `Kiritilgan kapitali: ${amountFormatter.format(capitalRow.balance)} ${capitalRow.currency_name}`
        : 'Bu valyutada kapitali yo‘q.';
      return;
    }
    const row = (result.debts || []).find((r) => String(r.currency_id) === String(currencyId));
    if (!row) {
      balanceEl.value = 'Joriy qarzi yo‘q.';
      return;
    }
    const abs = amountFormatter.format(Math.abs(row.balance));
    balanceEl.value = row.balance > 0 ? `Sizga qarzdor: ${abs} ${row.currency_name}` : `Siz qarzdor: ${abs} ${row.currency_name}`;
  } catch (error) {
    balanceEl.value = '';
  }
}

function populateExpenseNameSelect(selectEl, expenseNames, expenseTypeId, selectedId) {
  const filtered = expenseTypeId ? expenseNames.filter((e) => String(e.parent_id) === String(expenseTypeId)) : [];
  const options = passiveOptions(filtered, selectedId);
  selectEl.innerHTML =
    '<option value="">Tanlanmagan</option>' + options.map((e) => html`<option value="${e.id}">${e.name}</option>`).join('');
  if (selectedId) selectEl.value = String(selectedId);
  selectEl.disabled = !expenseTypeId;
}

// Tahrirlashda hujjatning o'zidagi, yaratishda esa forma ochilganda oldindan
// band qilingan (pendingInvoiceNumber) raqamni ko'rsatadi - shu tufayli
// Faktura raqami hujjat saqlanishidan oldin ham ko'rinib turadi.
function currentDocInvoiceNumber(row) {
  return row ? row.invoice_number : pendingInvoiceNumber;
}

// currency_rates: har bir yozuv "1 currency_id = rate dona base_currency_id"
// ma'nosini bildiradi (server.js'dagi convertCurrencyAmount bilan bir xil
// mantiq) - shu sanaga eng yaqin (undan oldingi yoki teng) kursni topib,
// summani o'giradi. Kurs topilmasa null qaytaradi.
function convertWithRatesList(rates, amount, fromCurrencyId, toCurrencyId, date) {
  if (!fromCurrencyId || !toCurrencyId) return null;
  if (String(fromCurrencyId) === String(toCurrencyId)) return Number(amount);

  const pick = (currencyId, baseCurrencyId) =>
    rates
      .filter(
        (r) =>
          String(r.currency_id) === String(currencyId) &&
          String(r.base_currency_id) === String(baseCurrencyId) &&
          r.rate_date.slice(0, 10) <= date
      )
      .sort((a, b) => (a.rate_date < b.rate_date ? 1 : -1))[0];

  const direct = pick(fromCurrencyId, toCurrencyId);
  if (direct) return Number(amount) * Number(direct.rate);

  const inverse = pick(toCurrencyId, fromCurrencyId);
  if (inverse) return Number(amount) / Number(inverse.rate);

  return null;
}

async function renderTransactionFormFields(row) {
  if (!dataFormFieldsEl) return;

  const [cashRegisters, regions, currencyRates, companies, branches] = await Promise.all([
    apiRequest('/api/my/cash-registers'),
    apiRequest('/api/regions'),
    apiRequest('/api/currency-rates'),
    apiRequest('/api/companies'),
    apiRequest('/api/branches'),
  ]);

  const today = todayDateInputValue();
  const currencies = await apiRequest('/api/currencies');

  dataFormFieldsEl.innerHTML = html`
    <div class="form-section" id="doc-section-counterparty">
      <div class="form-row">
        ${
          currentDocInvoiceNumber(row)
            ? html`<div class="form-field">
                <label for="doc-field-invoice">Faktura raqami</label>
                <input type="text" id="doc-field-invoice" value="№${currentDocInvoiceNumber(row)}" disabled />
              </div>`
            : ''
        }
        <div class="form-field">
          <label for="doc-field-date">Sana</label>
          <input type="date" id="doc-field-date" required />
        </div>
        ${orgCascadeCompanyBranchHtml('doc-field')}
        <div class="form-field">
          <label for="doc-field-region">Hudud</label>
          <select id="doc-field-region" required disabled>
            <option value="">Avval filialni tanlang</option>
          </select>
        </div>
        <div class="form-field">
          <label for="doc-field-type">Hujjat turi</label>
          <select id="doc-field-type" required>
            <option value="kirim">Kirim</option>
            <option value="chiqim">Chiqim</option>
          </select>
        </div>
      </div>
      <div class="form-row" id="doc-field-income-category-row" style="display: none">
        <div class="form-field form-field-full">
          <label for="doc-field-income-category">Kirim turi</label>
          <select id="doc-field-income-category">
            <option value="daromad">Daromad (savdo/xizmatdan)</option>
            <option value="kapital">Kapital kiritish</option>
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-field" id="doc-field-counterparty-type-wrap">
          <label for="doc-field-counterparty-type">Kontragent turi</label>
          <select id="doc-field-counterparty-type">
            <option value="">Tanlanmagan</option>
            <option value="supplier">Ta‘minotchi</option>
            <option value="customer">Mijoz</option>
            <option value="individual">Jismoniy shaxs</option>
            <option value="investor">Investor</option>
          </select>
        </div>
      </div>
      <div class="form-row" id="doc-field-investor-payment-type-row" style="display: none">
        <div class="form-field form-field-full">
          <label for="doc-field-investor-payment-type">To'lov turi</label>
          <select id="doc-field-investor-payment-type">
            <option value="foyda">Foyda (foyda ulushi bo'yicha hisob-kitob)</option>
            <option value="kapital">Kapital (investitsiyani qaytarish)</option>
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-field">
          <label for="doc-field-counterparty">Kontragent</label>
          <select id="doc-field-counterparty" disabled>
            <option value="">Avval turini tanlang</option>
          </select>
        </div>
        <div class="form-field">
          <label for="doc-field-currency">Valyuta</label>
          <select id="doc-field-currency">
            <option value="">Tanlang...</option>
            ${currencies.map((c) => html`<option value="${c.id}">${c.name}</option>`)}
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-field">
          <label for="doc-field-debt-amount">Summa</label>
          <input type="text" inputmode="decimal" id="doc-field-debt-amount" />
        </div>
        <div class="form-field">
          <label for="doc-field-debt-balance">Qarz balansi</label>
          <input type="text" id="doc-field-debt-balance" disabled />
        </div>
      </div>
    </div>
    <div class="form-section" id="doc-section-cash">
      <div class="form-row">
        <div class="form-field">
          <label for="doc-field-cash">Kassa</label>
          <select id="doc-field-cash" required>
            <option value="">Tanlang...</option>
            ${passiveOptions(cashRegisters, row?.cash_register_id).map((c) => html`<option value="${c.id}">${c.name}</option>`)}
          </select>
        </div>
        <div class="form-field">
          <label for="doc-field-amount">To'lov summa</label>
          <input type="text" inputmode="decimal" id="doc-field-amount" required />
        </div>
      </div>
      <div class="form-row" id="doc-field-rate-row" style="display: none">
        <div class="form-field form-field-full">
          <label for="doc-field-rate">Kurs</label>
          <input type="text" inputmode="decimal" id="doc-field-rate" />
        </div>
      </div>
      <div class="form-row">
        <div class="form-field form-field-full">
          <label for="doc-field-note">Izoh</label>
          <input type="text" id="doc-field-note" />
        </div>
      </div>
    </div>
  `;

  const docTypeSelect = dataFormFieldsEl.querySelector('#doc-field-type');
  docTypeSelect.value = row ? row.doc_type : 'kirim';

  dataFormFieldsEl.querySelector('#doc-field-date').value = row ? row.transaction_date.slice(0, 10) : today;
  if (row) dataFormFieldsEl.querySelector('#doc-field-cash').value = String(row.cash_register_id);
  wireOrgCascade({
    container: dataFormFieldsEl,
    idPrefix: 'doc-field',
    companies,
    branches,
    regions,
    selectedRegionId: row ? row.region_id : null,
  });

  const typeSelect = dataFormFieldsEl.querySelector('#doc-field-counterparty-type');
  const counterpartySelect = dataFormFieldsEl.querySelector('#doc-field-counterparty');
  const currencySelect = dataFormFieldsEl.querySelector('#doc-field-currency');
  const incomeCategoryRow = dataFormFieldsEl.querySelector('#doc-field-income-category-row');
  const incomeCategorySelect = dataFormFieldsEl.querySelector('#doc-field-income-category');
  incomeCategorySelect.value = row && row.income_category ? row.income_category : 'daromad';

  // Investor to'lovi ikki xil bo'ladi: "Foyda" (Foyda taqsimoti orqali paydo
  // bo'lgan qarzni naqd qilish - qarz balansiga ta'sir qiladi) yoki "Kapital"
  // (investorning kiritgan investitsiyasini qaytarish - qarzga umuman
  // tegmaydi, Balansdagi "Investorlar kapitali" qatorini kamaytiradi).
  // Shuning uchun maydon FAQAT investor tanlanganda ko'rinadi.
  const investorPaymentTypeRow = dataFormFieldsEl.querySelector('#doc-field-investor-payment-type-row');
  const investorPaymentTypeSelect = dataFormFieldsEl.querySelector('#doc-field-investor-payment-type');
  investorPaymentTypeSelect.value = row && row.investor_payment_type === 'kapital' ? 'kapital' : 'foyda';

  function refreshIncomeCategoryVisibility() {
    const presetCounterpartyType = PAYMENT_COUNTERPARTY_TYPE[activeDocType];
    incomeCategoryRow.style.display =
      !presetCounterpartyType && docTypeSelect.value === 'kirim' && !typeSelect.value ? '' : 'none';
    investorPaymentTypeRow.style.display = typeSelect.value === 'investor' ? '' : 'none';
  }

  // Balans maydoni tanlangan to'lov turiga qarab boshqa summani ko'rsatadi -
  // "Kapital"da qarz emas, investorning kapital qoldig'i muhim.
  const refreshBalanceHint = () =>
    updateCounterpartyBalanceHint(typeSelect.value, counterpartySelect.value, currencySelect.value, investorPaymentTypeSelect.value);

  docTypeSelect.addEventListener('change', refreshIncomeCategoryVisibility);
  typeSelect.addEventListener('change', () => {
    populateCounterpartySelect(counterpartySelect, typeSelect.value, null);
    updateCounterpartyBalanceHint('', '', '');
    refreshIncomeCategoryVisibility();
  });
  counterpartySelect.addEventListener('change', refreshBalanceHint);
  currencySelect.addEventListener('change', refreshBalanceHint);
  investorPaymentTypeSelect.addEventListener('change', refreshBalanceHint);

  const presetCounterpartyType = PAYMENT_COUNTERPARTY_TYPE[activeDocType];

  if (row && row.counterparty_type) {
    typeSelect.value = row.counterparty_type;
    await populateCounterpartySelect(counterpartySelect, row.counterparty_type, row.counterparty_id);
  } else if (presetCounterpartyType) {
    typeSelect.value = presetCounterpartyType;
    await populateCounterpartySelect(counterpartySelect, presetCounterpartyType, null);
  }

  if (row && row.currency_id) {
    currencySelect.value = String(row.currency_id);
  }
  if (row && row.counterparty_type) {
    await updateCounterpartyBalanceHint(
      row.counterparty_type,
      row.counterparty_id,
      currencySelect.value,
      investorPaymentTypeSelect.value
    );
  }

  if (presetCounterpartyType) {
    typeSelect.disabled = true;
    const typeWrapEl = dataFormFieldsEl.querySelector('#doc-field-counterparty-type-wrap');
    if (typeWrapEl) typeWrapEl.style.display = 'none';
  }

  refreshIncomeCategoryVisibility();

  const amountInput = dataFormFieldsEl.querySelector('#doc-field-amount');
  const cashSelect = dataFormFieldsEl.querySelector('#doc-field-cash');
  const dateInput = dataFormFieldsEl.querySelector('#doc-field-date');
  const rateRowEl = dataFormFieldsEl.querySelector('#doc-field-rate-row');
  const rateInput = dataFormFieldsEl.querySelector('#doc-field-rate');
  const rateLabelEl = dataFormFieldsEl.querySelector('label[for="doc-field-rate"]');
  const debtAmountInput = dataFormFieldsEl.querySelector('#doc-field-debt-amount');

  function activeCashCurrency() {
    return cashRegisters.find((c) => String(c.id) === String(cashSelect.value))?.currency_id;
  }

  // Kurs har doim "katta son" tomonida ko'rsatiladi: yo'nalish shunday
  // tanlanadiki, maydonda "12000" kabi son tursin, "0.0000833" kabi kasr
  // emas - oxirgisini na o'qib, na tekshirib bo'ladi. Ya'ni qaysi valyuta
  // qimmatroq bo'lsa, "1 [qimmat] = ? [arzon]" ko'rinishi olinadi.
  // rateInverted shu tanlovni eslab qoladi: true bo'lsa maydondagi son
  // "1 Kassa valyutasi = ? Qarz valyutasi" ma'nosini bildiradi.
  let rateInverted = false;

  // Summalarni o'girishda 1/x hisoblanmaydi, o'rniga ko'paytirish/bo'lish
  // yo'nalishi almashtiriladi: 1/(1/12000) aniq 12000 chiqmaydi va natijada
  // summalarda "1 200 000.0000000002" kabi dumlar paydo bo'lardi.
  function currentRate() {
    return Number(rateInput.value) || 0;
  }
  function cashToDebtAmount(cashAmount) {
    const rate = currentRate();
    if (!rate) return null;
    return rateInverted ? cashAmount * rate : cashAmount / rate;
  }
  function debtToCashAmount(debtAmount) {
    const rate = currentRate();
    if (!rate) return null;
    return rateInverted ? debtAmount / rate : debtAmount * rate;
  }

  function refreshAutoRate() {
    const cashCurrencyId = activeCashCurrency();
    if (!typeSelect.value || !cashCurrencyId || !currencySelect.value || String(cashCurrencyId) === String(currencySelect.value)) {
      rateRowEl.style.display = 'none';
      rateInput.value = '';
      rateInverted = false;
      return;
    }
    rateRowEl.style.display = '';
    const debtCurrencyName = currencies.find((c) => String(c.id) === String(currencySelect.value))?.name || '';
    const cashCurrencyName = currencies.find((c) => String(c.id) === String(cashCurrencyId))?.name || '';
    const rateDate = dateInput.value || today;
    // Ikkala yo'nalish ham saqlangan kursning O'ZIDAN olinadi (biri ikkinchisini
    // teskari qilib emas) - shuning uchun 12000 aynan 12000 bo'lib chiqadi.
    const debtToCash = convertWithRatesList(currencyRates, 1, currencySelect.value, cashCurrencyId, rateDate);
    const cashToDebt = convertWithRatesList(currencyRates, 1, cashCurrencyId, currencySelect.value, rateDate);
    rateInverted = debtToCash !== null && debtToCash < 1 && cashToDebt !== null;
    if (rateLabelEl) {
      rateLabelEl.textContent = rateInverted
        ? `Kurs (1 ${cashCurrencyName} = ? ${debtCurrencyName})`
        : `Kurs (1 ${debtCurrencyName} = ? ${cashCurrencyName})`;
    }
    const shownRate = rateInverted ? cashToDebt : debtToCash;
    rateInput.value = shownRate === null ? '' : String(shownRate);
  }

  // To'lov summa (Kassaga ta'sir qiladi) - Kassa balansiga shu summa
  // qo'shiladi/ayiriladi. Summa (Kontragent bilan hisob-kitobga ta'sir
  // qiladi) - qarz valyutasidagi haqiqiy summa, kurs orqali avtomatik
  // taklif qilinadi, lekin foydalanuvchi to'g'ridan-to'g'ri tahrirlashi
  // mumkin (keyin uning qiymati saqlanadi, qayta hisoblab ustidan
  // yozilmaydi).
  function refreshAutoDebtAmount() {
    const cashCurrencyId = activeCashCurrency();
    const amountValue = Number(parseAmountInputValue(amountInput.value));
    if (!typeSelect.value || !currencySelect.value || !amountValue) {
      debtAmountInput.value = '';
      return;
    }
    if (String(cashCurrencyId) === String(currencySelect.value)) {
      debtAmountInput.value = String(amountValue);
      return;
    }
    const debtValue = cashToDebtAmount(amountValue);
    debtAmountInput.value = debtValue === null ? '' : String(debtValue);
  }

  // Summa (qarz summasi) qo'lda yozilganda: agar To'lov summa hali 0/bo'sh
  // bo'lsa - o'sha To'lov summani shu Summadan (kurs orqali) hisoblab
  // to'ldiradi; aks holda To'lov summaga tegmaydi, o'rniga Kursni ikkalasi
  // (To'lov summa va Summa) mos kelishi uchun qayta hisoblaydi.
  function handleDebtAmountInput() {
    const cashCurrencyId = activeCashCurrency();
    const debtValue = Number(parseAmountInputValue(debtAmountInput.value));
    if (!debtValue) return;
    if (String(cashCurrencyId) === String(currencySelect.value)) {
      amountInput.value = formatAmountInputValue(String(debtValue));
      return;
    }
    const amountValue = Number(parseAmountInputValue(amountInput.value));
    if (!amountValue) {
      const cashValue = debtToCashAmount(debtValue);
      if (cashValue !== null) amountInput.value = formatAmountInputValue(String(cashValue));
    } else {
      // Kursni ikkala summadan qayta hisoblashda ham ko'rsatilayotgan
      // yo'nalish saqlanadi.
      rateInput.value = String(rateInverted ? debtValue / amountValue : amountValue / debtValue);
    }
  }

  cashSelect.addEventListener('change', () => {
    refreshAutoRate();
    refreshAutoDebtAmount();
  });
  currencySelect.addEventListener('change', () => {
    refreshAutoRate();
    refreshAutoDebtAmount();
  });
  dateInput.addEventListener('change', () => {
    refreshAutoRate();
    refreshAutoDebtAmount();
  });
  amountInput.addEventListener('input', refreshAutoDebtAmount);
  rateInput.addEventListener('input', refreshAutoDebtAmount);
  // Har bir harf/raqamda emas, faqat foydalanuvchi yozib bo'lgach (fokusdan
  // chiqqanda yoki Enter bosganda) hisoblanadi - shunda hali to'liq
  // kiritilmagan qiymat asosida chalkash natija chiqmaydi.
  debtAmountInput.addEventListener('blur', handleDebtAmountInput);
  debtAmountInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    handleDebtAmountInput();
    const focusable = Array.from(
      dataFormFieldsEl.querySelectorAll('input, select, textarea')
    ).filter((el) => !el.disabled && el.offsetParent !== null);
    const nextIndex = focusable.indexOf(debtAmountInput) + 1;
    focusable[nextIndex]?.focus();
  });

  setupAmountInput(amountInput, row ? row.amount : '');
  dataFormFieldsEl.querySelector('#doc-field-note').value = row ? row.note || '' : '';
  refreshAutoRate();
  if (row && row.debt_amount != null && Number(row.amount) > 0) {
    // Saqlangan hujjatda kurs ikki summadan tiklanadi - refreshAutoRate()
    // tanlagan yo'nalishda (rateInverted).
    const storedAmount = Number(row.amount);
    const storedDebt = Number(row.debt_amount);
    rateInput.value = String(rateInverted ? storedDebt / storedAmount : storedAmount / storedDebt);
    debtAmountInput.value = String(storedDebt);
  } else {
    refreshAutoDebtAmount();
  }
}

const DOC_TYPE_LABELS = {
  'capital-contribution': 'Kapital kirim',
  'cash-conversion': 'Konvertatsiya',
  'region-transfer': 'Ichki o‘tkazma',
  'profit-distribution': 'Foyda taqsimoti',
  'investor-offset': 'Investor o‘zaro hisobi',
  expense: 'Xarajat',
  'opening-balance': 'Kassa qoldig‘i',
  'opening-debt': 'Kontragent qarzi',
  'goods-receipt': 'Mahsulot kirimi',
  sale: 'Savdo',
  'payment-supplier': 'Ta‘minotchiga to\'lov',
  'payment-customer': 'Mijoz to\'lovi',
  'payment-individual': 'Jismoniy shaxs to\'lovi',
  'payment-investor': 'Investor to\'lovi',
  'investor-opening-balance': 'Investor boshlang\'ich qoldig\'i',
  'fixed-asset-purchase': 'Asosiy vosita sotib olish',
  'fixed-asset-opening-balance': 'Asosiy vosita boshlang\'ich qoldig\'i',
  'fixed-asset-depreciation': 'Amortizatsiya',
  'livestock-receipt': 'Hayvon kirimi',
  'livestock-expense': 'Partiya xarajati',
  'livestock-product-expense': 'Partiyaga mahsulot xarajati',
  'livestock-mating': 'Qochirish',
  'livestock-birth': "Tug'ish",
  'livestock-sale': 'Partiya sotuvi',
  'livestock-grazing': 'Kunlik boquv',
  'cargo-trip': 'Reys',
  'cargo-trip-expense': 'Reys rasxodi',
};

const PAYMENT_COUNTERPARTY_TYPE = {
  'payment-supplier': 'supplier',
  'payment-customer': 'customer',
  'payment-individual': 'individual',
  'payment-investor': 'investor',
};

// Hujjatlar filtr paneli: qaysi hujjat turida Kontragent maydoni bor va u
// qaysi ustunda ('field') hamda qaysi turdagi kontragentga ('kind') tegishli.
// kind === 'dynamic' bo'lsa, aniq turi qatorning o'zidagi counterparty_type
// ustunidan olinadi (masalan Savdo - Mijoz yoki Jismoniy shaxs bo'lishi mumkin;
// Kontragent qarzi - kind'lardan istalgani bo'lishi mumkin, shuning uchun
// 'kinds' ro'yxati beriladi - berilmasa standart ['customer', 'individual']).
const DOC_TYPE_COUNTERPARTY_FIELD = {
  'payment-supplier': { field: 'counterparty_id', kind: 'supplier' },
  'payment-customer': { field: 'counterparty_id', kind: 'customer' },
  'payment-individual': { field: 'counterparty_id', kind: 'individual' },
  'payment-investor': { field: 'counterparty_id', kind: 'investor' },
  'fixed-asset-purchase': { field: 'counterparty_id', kind: 'dynamic', kinds: ['supplier', 'customer', 'individual'] },
  'goods-receipt': { field: 'supplier_id', kind: 'supplier' },
  sale: { field: 'counterparty_id', kind: 'dynamic' },
  'livestock-receipt': { field: 'supplier_id', kind: 'supplier' },
  'livestock-sale': { field: 'counterparty_id', kind: 'dynamic' },
  'opening-debt': { field: 'counterparty_id', kind: 'dynamic', kinds: ['supplier', 'customer', 'individual', 'investor'] },
  'investor-opening-balance': { field: 'investor_id', kind: 'investor' },
  'investor-offset': { field: 'investor_id', kind: 'investor' },
};

// Qaysi hujjat turida Ombor maydoni bor - shundagina Ombor filtri faollashadi.
const DOC_TYPE_WAREHOUSE_FIELD = new Set(['goods-receipt', 'sale', 'livestock-receipt', 'livestock-product-expense', 'livestock-grazing']);

let docFiltersLoaded = false;
let docFilterCompaniesCache = [];
let docFilterBranchesCache = [];
let docFilterRegionsCache = [];
let docFilterWarehousesCache = [];
const docFilterCounterpartyCache = { suppliers: null, customers: null, individuals: null, investors: null };

// Filtr ro'yxatlari foydalanuvchining qamroviga bog'liq (Administrator barcha
// kompaniyalarni ko'radi, oddiy foydalanuvchi faqat o'zinikini). Sahifa
// yangilanmasdan boshqa hisobga kirilsa (chiqish -> kirish), eski kesh qolib
// ketardi va, masalan, Administrator o'zidan oldingi oddiy foydalanuvchining
// bitta kompaniyasini ko'rib turardi. Shuning uchun hisob almashganda kesh ham,
// select'lardagi variantlar ham tozalanadi (variantlar "beforeend" bilan
// qo'shilgani uchun tozalanmasa ikkilanib ketardi).
function resetDocFilterCaches() {
  docFiltersLoaded = false;
  docFilterCompaniesCache = [];
  docFilterBranchesCache = [];
  docFilterRegionsCache = [];
  docFilterWarehousesCache = [];
  Object.keys(docFilterCounterpartyCache).forEach((key) => {
    docFilterCounterpartyCache[key] = null;
  });
  [
    docFilterCompanyElMain,
    docFilterCompanyElSettings,
    docFilterBranchElMain,
    docFilterBranchElSettings,
    docFilterRegionElMain,
    docFilterRegionElSettings,
    docFilterWarehouseElMain,
    docFilterCounterpartyElMain,
    docFilterCounterpartyElSettings,
  ].forEach((el) => {
    if (!el) return;
    el.innerHTML = '<option value="">Barchasi</option>';
    el.value = '';
  });
}

// Kompaniya/Filial/Hudud/Ombor kaskadi - forma ichidagi majburiy
// (populateCascadingSelect) versiyasidan farqli o'laroq, bu yerda filtr
// ixtiyoriy: ota-select tanlanmagan bo'lsa ham, select bloklanmaydi va
// "Barchasi" ostida to'liq ro'yxat ko'rsatiladi.
function populateDocFilterSelect(selectEl, allRows, parentValue) {
  if (!selectEl) return;
  const filtered = parentValue ? allRows.filter((r) => String(r.parent_id) === String(parentValue)) : allRows;
  const currentValue = selectEl.value;
  selectEl.innerHTML =
    '<option value="">Barchasi</option>' + filtered.map((r) => html`<option value="${r.id}">${r.name}</option>`).join('');
  if (currentValue && filtered.some((r) => String(r.id) === currentValue)) selectEl.value = currentValue;
}

// Kompaniya/Filial/Hudud/Ombor ma'lumotlari umumiy (Hujjatlar va Sozlamalar
// panellari orasida bir xil) - shuning uchun bir marta yuklab, ikkala
// panelning select'lariga baravar to'ldiradi (foydalanuvchi qaysi birini
// birinchi ochishidan qat'i nazar).
async function ensureDocFiltersLoaded() {
  if (docFiltersLoaded) return;
  docFiltersLoaded = true;
  const [companies, branches, regions, warehouses] = await Promise.all([
    apiRequest('/api/companies'),
    apiRequest('/api/branches'),
    apiRequest('/api/regions'),
    apiRequest('/api/warehouses'),
  ]);
  docFilterCompaniesCache = companies;
  docFilterBranchesCache = branches;
  docFilterRegionsCache = regions;
  docFilterWarehousesCache = warehouses;
  const companyOptionsHtml = companies.map((c) => html`<option value="${c.id}">${c.name}</option>`).join('');
  [docFilterCompanyElMain, docFilterCompanyElSettings].forEach((el) => el?.insertAdjacentHTML('beforeend', companyOptionsHtml));
  [docFilterBranchElMain, docFilterBranchElSettings].forEach((el) => populateDocFilterSelect(el, branches, ''));
  [docFilterRegionElMain, docFilterRegionElSettings].forEach((el) => populateDocFilterSelect(el, regions, ''));
  populateDocFilterSelect(docFilterWarehouseElMain, warehouses, '');
}

async function ensureDocFilterCounterpartyCache(kind) {
  const cacheKey = `${kind}s`;
  if (docFilterCounterpartyCache[cacheKey]) return docFilterCounterpartyCache[cacheKey];
  const endpoint = { supplier: '/api/suppliers', customer: '/api/customers', individual: '/api/individuals', investor: '/api/investors' }[
    kind
  ];
  if (!endpoint) return [];
  docFilterCounterpartyCache[cacheKey] = await apiRequest(endpoint);
  return docFilterCounterpartyCache[cacheKey];
}

// Hujjat turi almashganda Kontragent filtrini shu turga mos ro'yxat bilan
// qayta to'ldiradi (yoki turda Kontragent umuman bo'lmasa maydonni yashiradi).
async function refreshDocFilterCounterpartyField() {
  if (!docFilterCounterpartyFieldEl || !docFilterCounterpartyEl) return;
  const cfg = DOC_TYPE_COUNTERPARTY_FIELD[activeDocType];
  if (!cfg) {
    docFilterCounterpartyFieldEl.classList.add('hidden');
    docFilterCounterpartyEl.value = '';
    return;
  }
  docFilterCounterpartyFieldEl.classList.remove('hidden');
  let options;
  if (cfg.kind === 'dynamic') {
    const kinds = cfg.kinds || ['customer', 'individual'];
    const lists = await Promise.all(kinds.map((k) => ensureDocFilterCounterpartyCache(k)));
    options = kinds.flatMap((k, i) => lists[i].map((c) => ({ type: k, id: c.id, name: c.name })));
  } else {
    const list = await ensureDocFilterCounterpartyCache(cfg.kind);
    options = list.map((c) => ({ type: cfg.kind, id: c.id, name: c.name }));
  }
  const currentValue = docFilterCounterpartyEl.value;
  docFilterCounterpartyEl.innerHTML =
    '<option value="">Barchasi</option>' + options.map((o) => html`<option value="${o.type}:${o.id}">${o.name}</option>`).join('');
  if (currentValue && options.some((o) => `${o.type}:${o.id}` === currentValue)) docFilterCounterpartyEl.value = currentValue;
}

// Hujjat turida Ombor maydoni bo'lmasa, filtr bloklanadi va tozalanadi -
// aks holda foydalanuvchi Ombor tanlaganda bunday hujjatlar "bekorga" bo'sh
// ko'rinib qoladi (masalan Xarajat hujjatida Ombor umuman yo'q).
function refreshDocFilterWarehouseAvailability() {
  if (!docFilterWarehouseEl) return;
  const supportsWarehouse = DOC_TYPE_WAREHOUSE_FIELD.has(activeDocType);
  docFilterWarehouseEl.disabled = !supportsWarehouse;
  if (!supportsWarehouse) docFilterWarehouseEl.value = '';
}

// Qatordagi Kompaniya/Filial/Hudud/Ombor id'larini aniqlaydi. Kompaniya
// serverdan to'g'ridan-to'g'ri keladi (har bir hujjat endpoint'i company_id
// qaytaradi - region_id bo'lmagan eski/backfill qilinmagan yozuvlar uchun
// ham standart kompaniyaga tegishli deb hisoblanadi, server tomonda
// getDefaultCompanyId orqali). Filial esa faqat region_id orqali (Hudud
// keshidan parent_id zanjiri bilan) hisoblanadi - shuning uchun region_id
// yo'q qatorlar Filial/Hudud filtriga hech qachon mos kelmaydi (to'g'ri:
// ular aslida hech qanday aniq Filial/Hududga tegishli emas), lekin
// Kompaniya filtriga mos keladi.
function docRowOrgIds(row) {
  const regionId = row.region_id != null ? String(row.region_id) : null;
  const warehouseId = row.warehouse_id != null ? String(row.warehouse_id) : null;
  let branchId = row.branch_id != null ? String(row.branch_id) : null;
  if (!branchId && regionId) {
    const region = docFilterRegionsCache.find((r) => String(r.id) === regionId);
    branchId = region ? String(region.parent_id) : null;
  }
  const companyId = row.company_id != null ? String(row.company_id) : null;
  return { companyId, branchId, regionId, warehouseId };
}

function docRowCounterpartyKey(row, docType) {
  const cfg = DOC_TYPE_COUNTERPARTY_FIELD[docType];
  if (!cfg) return null;
  const id = row[cfg.field];
  if (id == null) return null;
  const type = cfg.kind === 'dynamic' ? row.counterparty_type : cfg.kind;
  if (!type) return null;
  return `${type}:${id}`;
}

function filterDocRows(rows) {
  const companyVal = docFilterCompanyEl?.value || '';
  const branchVal = docFilterBranchEl?.value || '';
  const regionVal = docFilterRegionEl?.value || '';
  const warehouseVal = docFilterWarehouseEl?.value || '';
  const counterpartyVal = docFilterCounterpartyEl?.value || '';
  if (!companyVal && !branchVal && !regionVal && !warehouseVal && !counterpartyVal) return rows;

  return rows.filter((row) => {
    const { companyId, branchId, regionId, warehouseId } = docRowOrgIds(row);
    if (companyVal && companyVal !== companyId) return false;
    if (branchVal && branchVal !== branchId) return false;
    if (regionVal && regionVal !== regionId) return false;
    if (warehouseVal && warehouseVal !== warehouseId) return false;
    if (counterpartyVal && counterpartyVal !== docRowCounterpartyKey(row, activeDocType)) return false;
    return true;
  });
}

// Hujjatlar va Sozlamalar panellarining har biri o'z select to'plamiga ega
// bo'lgani uchun (Sozlamalarda Ombor yo'q - warehouseEl null bo'lishi mumkin),
// reset/wiring funksiyalari aniq elementlar to'plamini oladi, "joriy"
// ko'rsatkichga tayanmaydi - shu bilan ikkala panel ham mustaqil ishlaydi.
function resetDocFiltersFor({ companyEl, branchEl, regionEl, warehouseEl, counterpartyEl }) {
  if (companyEl) companyEl.value = '';
  populateDocFilterSelect(branchEl, docFilterBranchesCache, '');
  populateDocFilterSelect(regionEl, docFilterRegionsCache, '');
  // populateDocFilterSelect keeps the previous selection when it's still a
  // valid option in the (now unfiltered) list, which is the wrong behavior
  // for an explicit reset - force all of them back to "Barchasi" (empty).
  if (branchEl) branchEl.value = '';
  if (regionEl) regionEl.value = '';
  if (warehouseEl) {
    populateDocFilterSelect(warehouseEl, docFilterWarehousesCache, '');
    warehouseEl.value = '';
    warehouseEl.disabled = !DOC_TYPE_WAREHOUSE_FIELD.has(activeDocType);
  }
  if (counterpartyEl) counterpartyEl.value = '';
  loadDocList();
}

function wireDocFilterSet({ companyEl, branchEl, regionEl, warehouseEl, counterpartyEl, resetBtn }) {
  companyEl?.addEventListener('change', () => {
    populateDocFilterSelect(branchEl, docFilterBranchesCache, companyEl.value);
    populateDocFilterSelect(regionEl, docFilterRegionsCache, '');
    if (warehouseEl) populateDocFilterSelect(warehouseEl, docFilterWarehousesCache, '');
    loadDocList();
  });
  branchEl?.addEventListener('change', () => {
    populateDocFilterSelect(regionEl, docFilterRegionsCache, branchEl.value);
    if (warehouseEl) populateDocFilterSelect(warehouseEl, docFilterWarehousesCache, '');
    loadDocList();
  });
  regionEl?.addEventListener('change', () => {
    if (warehouseEl) populateDocFilterSelect(warehouseEl, docFilterWarehousesCache, regionEl.value);
    loadDocList();
  });
  warehouseEl?.addEventListener('change', () => loadDocList());
  counterpartyEl?.addEventListener('change', () => loadDocList());
  resetBtn?.addEventListener('click', () => resetDocFiltersFor({ companyEl, branchEl, regionEl, warehouseEl, counterpartyEl }));
}

// Filtr paneli joy egallamasligi uchun standart holatda yopiq (hidden) -
// tugma bosilganda ochiladi/yopiladi (aria-expanded va .active vizual holat
// bilan birga).
function wireDocFilterToggle(toggleBtn, filtersEl) {
  toggleBtn?.addEventListener('click', () => {
    const willShow = filtersEl?.classList.contains('hidden');
    filtersEl?.classList.toggle('hidden', !willShow);
    toggleBtn.classList.toggle('active', !!willShow);
    toggleBtn.setAttribute('aria-expanded', willShow ? 'true' : 'false');
  });
}

function wireDocFilters() {
  wireDocFilterSet({
    companyEl: docFilterCompanyElMain,
    branchEl: docFilterBranchElMain,
    regionEl: docFilterRegionElMain,
    warehouseEl: docFilterWarehouseElMain,
    counterpartyEl: docFilterCounterpartyElMain,
    resetBtn: docFilterResetBtnMain,
  });
  wireDocFilterSet({
    companyEl: docFilterCompanyElSettings,
    branchEl: docFilterBranchElSettings,
    regionEl: docFilterRegionElSettings,
    warehouseEl: null,
    counterpartyEl: docFilterCounterpartyElSettings,
    resetBtn: docFilterResetBtnSettings,
  });
  wireDocFilterToggle(docFilterToggleBtnMain, docFiltersElMain);
  wireDocFilterToggle(docFilterToggleBtnSettings, docFiltersElSettings);
}

async function renderExpenseFormFields(row) {
  if (!dataFormFieldsEl) return;

  const [cashRegisters, { expenseTypes, expenseNames }, regions, companies, branches] = await Promise.all([
    apiRequest('/api/my/cash-registers'),
    ensureExpenseLookups(),
    apiRequest('/api/regions'),
    apiRequest('/api/companies'),
    apiRequest('/api/branches'),
  ]);

  const today = todayDateInputValue();

  dataFormFieldsEl.innerHTML = html`
    <div class="form-row">
      ${
        currentDocInvoiceNumber(row)
          ? html`<div class="form-field">
              <label for="doc-field-invoice">Faktura raqami</label>
              <input type="text" id="doc-field-invoice" value="№${currentDocInvoiceNumber(row)}" disabled />
            </div>`
          : ''
      }
      <div class="form-field">
        <label for="doc-field-date">Sana</label>
        <input type="date" id="doc-field-date" required />
      </div>
      ${orgCascadeCompanyBranchHtml('doc-field')}
      <div class="form-field">
        <label for="doc-field-region">Hudud</label>
        <select id="doc-field-region" required disabled>
          <option value="">Avval filialni tanlang</option>
        </select>
      </div>
      <div class="form-field">
        <label for="doc-field-cash">Kassa</label>
        <select id="doc-field-cash" required>
          <option value="">Tanlang...</option>
          ${passiveOptions(cashRegisters, row?.cash_register_id).map((c) => html`<option value="${c.id}">${c.name}</option>`)}
        </select>
      </div>
    </div>
    <div class="form-row">
      <div class="form-field">
        <label for="doc-field-expense-type">Xarajat turi</label>
        <select id="doc-field-expense-type" required>
          <option value="">Tanlang...</option>
        </select>
      </div>
      <div class="form-field">
        <label for="doc-field-expense-name">Xarajat nomi</label>
        <select id="doc-field-expense-name">
          <option value="">Tanlanmagan</option>
        </select>
      </div>
    </div>
    <div class="form-row">
      <div class="form-field">
        <label for="doc-field-amount">Summa</label>
        <input type="text" inputmode="decimal" id="doc-field-amount" required />
      </div>
      <div class="form-field">
        <label for="doc-field-note">Izoh</label>
        <input type="text" id="doc-field-note" />
      </div>
    </div>
  `;

  dataFormFieldsEl.querySelector('#doc-field-date').value = row ? row.transaction_date.slice(0, 10) : today;
  if (row) dataFormFieldsEl.querySelector('#doc-field-cash').value = String(row.cash_register_id);
  wireOrgCascade({
    container: dataFormFieldsEl,
    idPrefix: 'doc-field',
    companies,
    branches,
    regions,
    selectedRegionId: row ? row.region_id : null,
  });

  const expenseTypeSelect = dataFormFieldsEl.querySelector('#doc-field-expense-type');
  const expenseNameSelect = dataFormFieldsEl.querySelector('#doc-field-expense-name');
  const branchSelect = dataFormFieldsEl.querySelector('#doc-field-branch');

  function renderExpenseTypeOptions(preserveId) {
    const branchRow = branchSelect.value ? branches.find((b) => String(b.id) === String(branchSelect.value)) : null;
    const directionId = branchRow?.direction_id || null;
    const filteredTypes = filterByDirection(expenseTypes, directionId);
    expenseTypeSelect.innerHTML =
      '<option value="">Tanlang...</option>' + filteredTypes.map((e) => html`<option value="${e.id}">${e.name}</option>`).join('');
    if (preserveId && filteredTypes.some((e) => String(e.id) === String(preserveId))) {
      expenseTypeSelect.value = String(preserveId);
    } else {
      expenseTypeSelect.value = '';
      populateExpenseNameSelect(expenseNameSelect, expenseNames, '', null);
    }
  }

  branchSelect.addEventListener('change', () => renderExpenseTypeOptions(null));
  expenseTypeSelect.addEventListener('change', () => {
    populateExpenseNameSelect(expenseNameSelect, expenseNames, expenseTypeSelect.value, null);
    if (expenseTypeSelect.value) expenseNameSelect.appendChild(buildInlineCreateOption());
  });
  renderExpenseTypeOptions(row ? row.expense_type_id : null);
  populateExpenseNameSelect(expenseNameSelect, expenseNames, row ? row.expense_type_id : '', row ? row.expense_name_id : null);
  attachCreateNewOption(expenseTypeSelect, 'expense-types', (created) => expenseTypes.push({ id: created.id, name: created.name }));
  attachCreateNewOption(
    expenseNameSelect,
    'expense-names',
    (created) => expenseNames.push({ id: created.id, name: created.name, parent_id: Number(expenseTypeSelect.value) || null }),
    () => (expenseTypeSelect.value ? { parent_id: Number(expenseTypeSelect.value) } : null)
  );

  setupAmountInput(dataFormFieldsEl.querySelector('#doc-field-amount'), row ? row.amount : '');
  dataFormFieldsEl.querySelector('#doc-field-note').value = row ? row.note || '' : '';
}

// "Kapital kirim" - Xarajatga o'xshab oddiy (kontragentsiz) hujjat, lekin
// aksincha kassaga pul kiradi (doc_type='kirim') va income_category='kapital'
// bilan belgilanadi - shu orqali savdo daromadidan (income_category='daromad'
// yoki bo'sh) alohida hisoblanadi.
async function renderCapitalContributionFormFields(row) {
  if (!dataFormFieldsEl) return;

  const [cashRegisters, regions, companies, branches, investors] = await Promise.all([
    apiRequest('/api/my/cash-registers'),
    apiRequest('/api/regions'),
    apiRequest('/api/companies'),
    apiRequest('/api/branches'),
    apiRequest('/api/investors'),
  ]);

  const today = todayDateInputValue();

  dataFormFieldsEl.innerHTML = html`
    <div class="form-row">
      ${
        currentDocInvoiceNumber(row)
          ? html`<div class="form-field">
              <label for="doc-field-invoice">Faktura raqami</label>
              <input type="text" id="doc-field-invoice" value="№${currentDocInvoiceNumber(row)}" disabled />
            </div>`
          : ''
      }
      <div class="form-field">
        <label for="doc-field-date">Sana</label>
        <input type="date" id="doc-field-date" required />
      </div>
      ${orgCascadeCompanyBranchHtml('doc-field')}
      <div class="form-field">
        <label for="doc-field-region">Hudud</label>
        <select id="doc-field-region" required disabled>
          <option value="">Avval filialni tanlang</option>
        </select>
      </div>
      <div class="form-field">
        <label for="doc-field-cash">Kassa</label>
        <select id="doc-field-cash" required>
          <option value="">Tanlang...</option>
          ${passiveOptions(cashRegisters, row?.cash_register_id).map((c) => html`<option value="${c.id}">${c.name}</option>`)}
        </select>
      </div>
    </div>
    <div class="form-row">
      <div class="form-field">
        <label for="doc-field-investor">Investor</label>
        <select id="doc-field-investor" required>
          <option value="">Tanlang...</option>
          ${passiveOptions(investors, row?.investor_id).map((i) => html`<option value="${i.id}">${i.name}</option>`)}
        </select>
      </div>
      <div class="form-field">
        <label for="doc-field-amount">Summa</label>
        <input type="text" inputmode="decimal" id="doc-field-amount" required />
      </div>
    </div>
    <div class="form-row">
      <div class="form-field form-field-full">
        <label for="doc-field-note">Izoh</label>
        <input type="text" id="doc-field-note" />
      </div>
    </div>
  `;

  dataFormFieldsEl.querySelector('#doc-field-date').value = row ? row.transaction_date.slice(0, 10) : today;
  if (row) dataFormFieldsEl.querySelector('#doc-field-cash').value = String(row.cash_register_id);
  if (row && row.investor_id) dataFormFieldsEl.querySelector('#doc-field-investor').value = String(row.investor_id);
  wireOrgCascade({
    container: dataFormFieldsEl,
    idPrefix: 'doc-field',
    companies,
    branches,
    regions,
    selectedRegionId: row ? row.region_id : null,
  });

  setupAmountInput(dataFormFieldsEl.querySelector('#doc-field-amount'), row ? row.amount : '');
  dataFormFieldsEl.querySelector('#doc-field-note').value = row ? row.note || '' : '';
}

function collectCapitalContributionPayload() {
  const cashRegisterId = dataFormFieldsEl.querySelector('#doc-field-cash').value;
  const investorId = dataFormFieldsEl.querySelector('#doc-field-investor').value;
  const regionId = dataFormFieldsEl.querySelector('#doc-field-region').value;
  const amount = parseAmountInputValue(dataFormFieldsEl.querySelector('#doc-field-amount').value);
  const note = dataFormFieldsEl.querySelector('#doc-field-note').value.trim();

  return {
    docType: 'kirim',
    transactionDate: dataFormFieldsEl.querySelector('#doc-field-date').value,
    cashRegisterId: cashRegisterId ? Number(cashRegisterId) : null,
    regionId: regionId ? Number(regionId) : null,
    counterpartyType: null,
    counterpartyId: null,
    expenseTypeId: null,
    expenseNameId: null,
    amount: amount ? Number(amount) : null,
    note: note || null,
    invoiceNumber: pendingInvoiceNumber,
    incomeCategory: 'kapital',
    investorId: investorId ? Number(investorId) : null,
  };
}

// Konvertatsiya - bitta kassadagi pulni ikkinchi kassaga o'tkazish. Ikkala
// kassa valyutasi bir xil bo'lsa, "Oluvchi summasi" avtomatik "Beruvchi
// summasi"ga tenglashtiriladi; valyutalar har xil bo'lsa, kurs orqali
// (server tomonda) avtomatik hisoblanadi, lekin foydalanuvchi qo'lda ham
// o'zgartirishi mumkin.
async function renderCashConversionFormFields(row) {
  if (!dataFormFieldsEl) return;

  const [cashRegisters, regions, currencies, companies, branches] = await Promise.all([
    apiRequest('/api/my/cash-registers'),
    apiRequest('/api/regions'),
    apiRequest('/api/currencies'),
    apiRequest('/api/companies'),
    apiRequest('/api/branches'),
  ]);
  const currencyNameById = new Map(currencies.map((c) => [String(c.id), c.name]));
  const cashRegisterById = new Map(cashRegisters.map((c) => [String(c.id), c]));

  const today = todayDateInputValue();

  dataFormFieldsEl.innerHTML = html`
    <div class="form-row">
      ${
        currentDocInvoiceNumber(row)
          ? html`<div class="form-field">
              <label for="doc-field-invoice">Faktura raqami</label>
              <input type="text" id="doc-field-invoice" value="№${currentDocInvoiceNumber(row)}" disabled />
            </div>`
          : ''
      }
      <div class="form-field">
        <label for="doc-field-date">Sana</label>
        <input type="date" id="doc-field-date" required />
      </div>
      ${orgCascadeCompanyBranchHtml('doc-field')}
      <div class="form-field">
        <label for="doc-field-region">Hudud</label>
        <select id="doc-field-region" required disabled>
          <option value="">Avval filialni tanlang</option>
        </select>
      </div>
    </div>
    <div class="form-row">
      <div class="form-field">
        <label for="doc-field-from-cash">Qaysi kassadan</label>
        <select id="doc-field-from-cash" required>
          <option value="">Tanlang...</option>
          ${passiveOptions(cashRegisters, row?.from_cash_register_id).map((c) => html`<option value="${c.id}">${c.name}</option>`)}
        </select>
      </div>
      <div class="form-field">
        <label for="doc-field-from-amount">Beruvchi summasi (<span id="doc-field-from-currency">-</span>)</label>
        <input type="text" inputmode="decimal" id="doc-field-from-amount" required />
      </div>
    </div>
    <div class="form-row">
      <div class="form-field">
        <label for="doc-field-to-cash">Qaysi kassaga</label>
        <select id="doc-field-to-cash" required>
          <option value="">Tanlang...</option>
          ${passiveOptions(cashRegisters, row?.to_cash_register_id).map((c) => html`<option value="${c.id}">${c.name}</option>`)}
        </select>
      </div>
      <div class="form-field">
        <label for="doc-field-to-amount">Oluvchi summasi (<span id="doc-field-to-currency">-</span>)</label>
        <input type="text" inputmode="decimal" id="doc-field-to-amount" placeholder="Bo'sh qoldirilsa - kurs bo'yicha" />
      </div>
    </div>
    <div class="form-field">
      <label for="doc-field-note">Izoh</label>
      <input type="text" id="doc-field-note" />
    </div>
  `;

  dataFormFieldsEl.querySelector('#doc-field-date').value = row ? row.transaction_date.slice(0, 10) : today;
  wireOrgCascade({
    container: dataFormFieldsEl,
    idPrefix: 'doc-field',
    companies,
    branches,
    regions,
    selectedRegionId: row ? row.region_id : null,
  });

  const fromCashSelect = dataFormFieldsEl.querySelector('#doc-field-from-cash');
  const toCashSelect = dataFormFieldsEl.querySelector('#doc-field-to-cash');
  const fromCurrencyLabel = dataFormFieldsEl.querySelector('#doc-field-from-currency');
  const toCurrencyLabel = dataFormFieldsEl.querySelector('#doc-field-to-currency');
  const fromAmountInput = dataFormFieldsEl.querySelector('#doc-field-from-amount');
  const toAmountInput = dataFormFieldsEl.querySelector('#doc-field-to-amount');

  const refreshCurrencyLabels = () => {
    const fromCurrency = cashRegisterById.get(fromCashSelect.value)?.currency_id;
    const toCurrency = cashRegisterById.get(toCashSelect.value)?.currency_id;
    fromCurrencyLabel.textContent = fromCurrency ? currencyNameById.get(String(fromCurrency)) || '-' : '-';
    toCurrencyLabel.textContent = toCurrency ? currencyNameById.get(String(toCurrency)) || '-' : '-';
  };
  fromCashSelect.addEventListener('change', refreshCurrencyLabels);
  toCashSelect.addEventListener('change', () => {
    refreshCurrencyLabels();
    if (
      !toAmountInput.dataset.userEdited &&
      cashRegisterById.get(fromCashSelect.value)?.currency_id &&
      cashRegisterById.get(fromCashSelect.value)?.currency_id === cashRegisterById.get(toCashSelect.value)?.currency_id
    ) {
      toAmountInput.value = fromAmountInput.value;
    }
  });
  toAmountInput.addEventListener('input', () => {
    toAmountInput.dataset.userEdited = 'true';
  });

  if (row) {
    fromCashSelect.value = String(row.from_cash_register_id);
    toCashSelect.value = String(row.to_cash_register_id);
  }
  refreshCurrencyLabels();

  setupAmountInput(fromAmountInput, row ? row.from_amount : '');
  setupAmountInput(toAmountInput, row ? row.to_amount : '');
  dataFormFieldsEl.querySelector('#doc-field-note').value = row ? row.note || '' : '';
}

function collectCashConversionPayload() {
  const fromCashRegisterId = dataFormFieldsEl.querySelector('#doc-field-from-cash').value;
  const toCashRegisterId = dataFormFieldsEl.querySelector('#doc-field-to-cash').value;
  const regionId = dataFormFieldsEl.querySelector('#doc-field-region').value;
  const fromAmount = parseAmountInputValue(dataFormFieldsEl.querySelector('#doc-field-from-amount').value);
  const toAmount = parseAmountInputValue(dataFormFieldsEl.querySelector('#doc-field-to-amount').value);
  const note = dataFormFieldsEl.querySelector('#doc-field-note').value.trim();

  return {
    transactionDate: dataFormFieldsEl.querySelector('#doc-field-date').value,
    regionId: regionId ? Number(regionId) : null,
    fromCashRegisterId: fromCashRegisterId ? Number(fromCashRegisterId) : null,
    toCashRegisterId: toCashRegisterId ? Number(toCashRegisterId) : null,
    fromAmount: fromAmount ? Number(fromAmount) : null,
    toAmount: toAmount ? Number(toAmount) : null,
    note: note || null,
    invoiceNumber: pendingInvoiceNumber,
  };
}

// Ichki o'tkazma - bitta hududning kassasidagi pulni boshqa hudud ehtiyoji
// uchun rasman o'tkazish. Konvertatsiyadan farqi: valyuta emas, HUDUD
// o'zgaradi, shuning uchun summa bitta va Kompaniya/Filial/Hudud kaskadi
// ikkita (manba va maqsad har xil filialda bo'lishi mumkin - masalan
// "Asosiy filiali/Asosiy" dan "Chorvachilik/Qo'ychilik" ga).
async function renderRegionTransferFormFields(row) {
  if (!dataFormFieldsEl) return;

  const [cashRegisters, regions, currencies, companies, branches, investors] = await Promise.all([
    apiRequest('/api/my/cash-registers'),
    apiRequest('/api/regions'),
    apiRequest('/api/currencies'),
    apiRequest('/api/companies'),
    apiRequest('/api/branches'),
    apiRequest('/api/investors'),
  ]);
  const currencyNameById = new Map(currencies.map((c) => [String(c.id), c.name]));
  const cashRegisterById = new Map(cashRegisters.map((c) => [String(c.id), c]));

  const today = todayDateInputValue();
  // Bitta option ro'yxati ikkala ("qayerdan" va "qayerga") select uchun ham
  // ishlatiladi - shuning uchun ikkalasining hozirgi (edit'dagi) qiymati ham
  // saqlab qolinadi, aks holda ikkinchisi bo'sh ko'rinib qolishi mumkin edi.
  const selectedCashIds = new Set([row?.from_cash_register_id, row?.to_cash_register_id].filter((v) => v != null).map(String));
  const cashOptions = cashRegisters
    .filter((c) => !c.is_passive || selectedCashIds.has(String(c.id)))
    .map((c) => html`<option value="${c.id}">${c.name}</option>`);

  dataFormFieldsEl.innerHTML = html`
    <div class="form-section">
      <div class="form-row">
        ${
          currentDocInvoiceNumber(row)
            ? html`<div class="form-field">
                <label for="doc-field-invoice">Faktura raqami</label>
                <input type="text" id="doc-field-invoice" value="№${currentDocInvoiceNumber(row)}" disabled />
              </div>`
            : ''
        }
        <div class="form-field">
          <label for="doc-field-date">Sana</label>
          <input type="date" id="doc-field-date" required />
        </div>
      </div>
    </div>
    <div class="form-section">
      <p class="form-section-title">Qayerdan (pul chiqadi)</p>
      <div class="form-row">
        ${orgCascadeCompanyBranchHtml('doc-field-from')}
        <div class="form-field">
          <label for="doc-field-from-region">Hudud</label>
          <select id="doc-field-from-region" required disabled>
            <option value="">Avval filialni tanlang</option>
          </select>
        </div>
        <div class="form-field">
          <label for="doc-field-from-cash">Kassa</label>
          <select id="doc-field-from-cash" required>
            <option value="">Tanlang...</option>
            ${cashOptions}
          </select>
        </div>
      </div>
    </div>
    <div class="form-section">
      <p class="form-section-title">Qayerga (pul tushadi)</p>
      <div class="form-row">
        ${orgCascadeCompanyBranchHtml('doc-field-to')}
        <div class="form-field">
          <label for="doc-field-to-region">Hudud</label>
          <select id="doc-field-to-region" required disabled>
            <option value="">Avval filialni tanlang</option>
          </select>
        </div>
        <div class="form-field">
          <label for="doc-field-to-cash">Kassa</label>
          <select id="doc-field-to-cash" required>
            <option value="">Tanlang...</option>
            ${cashOptions}
          </select>
        </div>
      </div>
    </div>
    <div class="form-section">
      <div class="form-row">
        <div class="form-field">
          <label for="doc-field-investor">Investor</label>
          <select id="doc-field-investor" required>
            <option value="">Tanlang...</option>
            ${passiveOptions(investors, row?.investor_id).map((i) => html`<option value="${i.id}">${i.name}</option>`)}
          </select>
        </div>
        <div class="form-field">
          <label for="doc-field-amount">Summa (<span id="doc-field-currency">-</span>)</label>
          <input type="text" inputmode="decimal" id="doc-field-amount" required />
        </div>
      </div>
      <p class="form-hint" id="doc-field-capital-hint"></p>
      <p class="form-hint" id="doc-field-currency-hint" hidden>
        Ikkala kassaning valyutasi bir xil bo'lishi kerak — valyuta ham o'zgarsa Konvertatsiya hujjatidan foydalaning.
      </p>
      <div class="form-field">
        <label for="doc-field-note">Izoh</label>
        <input type="text" id="doc-field-note" />
      </div>
    </div>
  `;

  dataFormFieldsEl.querySelector('#doc-field-date').value = row ? row.transaction_date.slice(0, 10) : today;
  wireOrgCascade({
    container: dataFormFieldsEl,
    idPrefix: 'doc-field-from',
    companies,
    branches,
    regions,
    selectedRegionId: row ? row.from_region_id : null,
  });
  wireOrgCascade({
    container: dataFormFieldsEl,
    idPrefix: 'doc-field-to',
    companies,
    branches,
    regions,
    selectedRegionId: row ? row.to_region_id : null,
  });

  const fromCashSelect = dataFormFieldsEl.querySelector('#doc-field-from-cash');
  const toCashSelect = dataFormFieldsEl.querySelector('#doc-field-to-cash');
  const currencyLabel = dataFormFieldsEl.querySelector('#doc-field-currency');
  const currencyHint = dataFormFieldsEl.querySelector('#doc-field-currency-hint');
  const investorSelect = dataFormFieldsEl.querySelector('#doc-field-investor');
  const fromRegionSelect = dataFormFieldsEl.querySelector('#doc-field-from-region');
  const capitalHint = dataFormFieldsEl.querySelector('#doc-field-capital-hint');

  // Investorning aynan PUL CHIQAYOTGAN hududdagi kapitali - o'sha hududdan
  // qancha ko'chirish mumkinligi shundan bilinadi. Summa undan oshib ketsa
  // saqlashga to'sqinlik qilinmaydi (bu haqiqiy holat bo'lishi mumkin), lekin
  // kapital minusga tushishi oldindan aytiladi.
  let capitalRequestToken = 0;
  async function refreshCapitalHint() {
    const investorId = investorSelect.value;
    const regionId = fromRegionSelect.value;
    const currencyId = cashRegisterById.get(fromCashSelect.value)?.currency_id;
    if (!investorId || !regionId || !currencyId) {
      capitalHint.textContent = '';
      capitalHint.classList.remove('form-hint-warning');
      return;
    }
    const token = ++capitalRequestToken;
    try {
      const body = await apiRequest(`/api/counterparty-balance?type=investor&id=${investorId}&regionId=${regionId}`);
      if (token !== capitalRequestToken) return;
      const row = (body.capital || []).find((r) => String(r.currency_id) === String(currencyId));
      const capital = Number(row?.balance) || 0;
      const currencyName = currencyNameById.get(String(currencyId)) || '';
      const amount = parseAmountInputValue(dataFormFieldsEl.querySelector('#doc-field-amount').value);
      const short = Number(amount) > capital;
      capitalHint.textContent = short
        ? `Bu investorning shu hududdagi kapitali: ${amountFormatter.format(capital)} ${currencyName} — summa undan ko'p, kapital minusga tushadi.`
        : `Bu investorning shu hududdagi kapitali: ${amountFormatter.format(capital)} ${currencyName}`;
      capitalHint.classList.toggle('form-hint-warning', short);
    } catch {
      if (token !== capitalRequestToken) return;
      capitalHint.textContent = '';
      capitalHint.classList.remove('form-hint-warning');
    }
  }
  investorSelect.addEventListener('change', refreshCapitalHint);
  fromRegionSelect.addEventListener('change', refreshCapitalHint);
  dataFormFieldsEl.querySelector('#doc-field-amount').addEventListener('input', refreshCapitalHint);

  // Summa bitta bo'lgani uchun ikkala kassa ham bir xil valyutada bo'lishi
  // shart. Server buni baribir rad etadi, lekin xatoni saqlashdan oldin,
  // to'g'ridan-to'g'ri forma ichida ko'rsatgan ma'qul.
  const refreshCurrency = () => {
    const fromCurrency = cashRegisterById.get(fromCashSelect.value)?.currency_id;
    const toCurrency = cashRegisterById.get(toCashSelect.value)?.currency_id;
    currencyLabel.textContent = fromCurrency ? currencyNameById.get(String(fromCurrency)) || '-' : '-';
    const mismatch = !!fromCurrency && !!toCurrency && String(fromCurrency) !== String(toCurrency);
    currencyHint.hidden = !mismatch;
  };
  fromCashSelect.addEventListener('change', () => {
    refreshCurrency();
    refreshCapitalHint();
  });
  toCashSelect.addEventListener('change', refreshCurrency);

  if (row) {
    fromCashSelect.value = String(row.from_cash_register_id);
    toCashSelect.value = String(row.to_cash_register_id);
    if (row.investor_id != null) investorSelect.value = String(row.investor_id);
  }
  refreshCurrency();

  setupAmountInput(dataFormFieldsEl.querySelector('#doc-field-amount'), row ? row.amount : '');
  dataFormFieldsEl.querySelector('#doc-field-note').value = row ? row.note || '' : '';
  refreshCapitalHint();
}

function collectRegionTransferPayload() {
  const fromRegionId = dataFormFieldsEl.querySelector('#doc-field-from-region').value;
  const toRegionId = dataFormFieldsEl.querySelector('#doc-field-to-region').value;
  const fromCashRegisterId = dataFormFieldsEl.querySelector('#doc-field-from-cash').value;
  const toCashRegisterId = dataFormFieldsEl.querySelector('#doc-field-to-cash').value;
  const investorId = dataFormFieldsEl.querySelector('#doc-field-investor').value;
  const amount = parseAmountInputValue(dataFormFieldsEl.querySelector('#doc-field-amount').value);
  const note = dataFormFieldsEl.querySelector('#doc-field-note').value.trim();

  return {
    transactionDate: dataFormFieldsEl.querySelector('#doc-field-date').value,
    fromRegionId: fromRegionId ? Number(fromRegionId) : null,
    toRegionId: toRegionId ? Number(toRegionId) : null,
    fromCashRegisterId: fromCashRegisterId ? Number(fromCashRegisterId) : null,
    toCashRegisterId: toCashRegisterId ? Number(toCashRegisterId) : null,
    investorId: investorId ? Number(investorId) : null,
    amount: amount ? Number(amount) : null,
    note: note || null,
    invoiceNumber: pendingInvoiceNumber,
  };
}

// Foyda taqsimoti - Ustavda to'planib qolgan IKKITA summani investorlarga
// chiqarish: "Kapital kirim" (investor kiritgan pul) va "Taqsimlanmagan
// foyda" (faoliyatning haqiqiy sof natijasi - xarajatlar ayirilgan). Ular
// ATAYIN alohida ustunda - kapital foyda emas.
//
// Valyuta tanlanganda /api/profit-distributions/pending taqsimlanmagan
// summalarni beradi, ular investorlarning ulush foizi bo'yicha qatorlarga
// bo'linadi (har bir katakni qo'lda tuzatish mumkin). Foyda manfiy bo'lsa -
// bu zarar, investor kompaniyaga qarzdor bo'ladi.
async function renderProfitDistributionFormFields(row) {
  if (!dataFormFieldsEl) return;

  const [regions, currencies, investors, companies, branches, existingItems] = await Promise.all([
    apiRequest('/api/regions'),
    apiRequest('/api/currencies'),
    apiRequest('/api/investors'),
    apiRequest('/api/companies'),
    apiRequest('/api/branches'),
    row ? apiRequest(`/api/profit-distributions/${row.id}/items`) : Promise.resolve([]),
  ]);
  // Yangi hujjatda foyda/zarar avtomatik yuklanmaydi - Sana va Hudud
  // tanlangandan keyin "Yuklash" tugmasi orqali, FAQAT shu Hudud va FAQAT
  // oxirgi taqsimotdan shu sanagacha bo'lgan davr uchun hisoblanadi
  // (server.js'dagi /api/profit-distributions/pending, regionId+asOfDate).
  let pendingByCurrency = new Map();
  const existingByInvestor = new Map(existingItems.map((item) => [String(item.investor_id), item]));

  const today = todayDateInputValue();

  dataFormFieldsEl.innerHTML = html`
    <div class="form-row">
      ${
        currentDocInvoiceNumber(row)
          ? html`<div class="form-field">
              <label for="doc-field-invoice">Faktura raqami</label>
              <input type="text" id="doc-field-invoice" value="№${currentDocInvoiceNumber(row)}" disabled />
            </div>`
          : ''
      }
      <div class="form-field">
        <label for="doc-field-date">Sana</label>
        <input type="date" id="doc-field-date" required />
      </div>
      ${orgCascadeCompanyBranchHtml('doc-field')}
      <div class="form-field">
        <label for="doc-field-region">Hudud</label>
        <select id="doc-field-region" required disabled>
          <option value="">Avval filialni tanlang</option>
        </select>
      </div>
      <div class="form-field">
        <label for="doc-field-currency">Valyuta</label>
        <select id="doc-field-currency" required>
          <option value="">Tanlang...</option>
          ${currencies.map((c) => html`<option value="${c.id}">${c.name}</option>`)}
        </select>
      </div>
    </div>

    ${
      row
        ? ''
        : html`
            <div class="pd-load-row">
              <button type="button" class="secondary-btn" id="doc-field-load-pending-btn">Foyda/zararni yuklash</button>
              <span class="pd-load-period" id="doc-field-load-period"></span>
            </div>
          `
    }

    <div class="pd-summary" id="doc-field-summary"></div>

    <label>Investorlar</label>
    <div class="pd-investor-list" id="doc-field-investors-body">
      ${investors
        .filter((investor) => !investor.is_passive || existingByInvestor.has(String(investor.id)))
        .map(
        (investor) => html`
          <div class="pd-investor-card" data-investor-id="${investor.id}">
            <div class="pd-investor-header">
              <span class="pd-investor-name">${investor.name}</span>
              <label class="pd-investor-share"
                >Ulush <input type="text" inputmode="decimal" class="pd-share" value="${investor.share_percent ?? 0}" />%</label
              >
            </div>
            <div class="pd-investor-fields">
              <div class="pd-field">
                <label>Foyda / Zarar</label>
                <input type="text" inputmode="decimal" class="pd-profit" />
              </div>
            </div>
          </div>
        `
      )}
    </div>
    ${
      investors.length
        ? html`
            <div class="pd-investor-total">
              <span>Jami</span>
              <span>Foyda / Zarar: <b id="doc-field-total-profit">0</b></span>
            </div>
          `
        : html`<p class="form-hint">Investor yo‘q. Avval Ma'lumotlar → Investorlar bo‘limida investor qo‘shing.</p>`
    }

    <div class="form-field">
      <label for="doc-field-note">Izoh</label>
      <input type="text" id="doc-field-note" />
    </div>
  `;

  dataFormFieldsEl.querySelector('#doc-field-date').value = row ? row.transaction_date.slice(0, 10) : today;
  wireOrgCascade({
    container: dataFormFieldsEl,
    idPrefix: 'doc-field',
    companies,
    branches,
    regions,
    selectedRegionId: row ? row.region_id : null,
  });

  const currencySelect = dataFormFieldsEl.querySelector('#doc-field-currency');
  const summaryEl = dataFormFieldsEl.querySelector('#doc-field-summary');
  const totalProfitEl = dataFormFieldsEl.querySelector('#doc-field-total-profit');
  const investorRows = [...dataFormFieldsEl.querySelectorAll('#doc-field-investors-body .pd-investor-card')];

  const parseSigned = parseSignedAmountInput;
  const formatSigned = formatSignedAmountInput;

  function refreshTotals() {
    let profit = 0;
    investorRows.forEach((tr) => {
      profit += parseSigned(tr.querySelector('.pd-profit').value);
    });
    totalProfitEl.textContent = formatSigned(profit) || '0';
  }

  // Taqsimlanmagan foyda/zararni ulush foizi bo'yicha qatorlarga bo'ladi.
  // Yaxlitlash yo'qolmasligi uchun oxirgi investorga qoldiq beriladi.
  // Har bir investorga uning E'LON QILINGAN ulush foizi (Investorlar
  // bo'limidagi "Ulush %") bo'yicha, MUTLAQ foiz sifatida beriladi - mavjud
  // investorlar orasidagi ulushlar yig'indisiga (100%) normallashtirilmaydi.
  // Masalan bitta investor 10% bo'lsa, unga faqat 10% beriladi - qolgan 90%
  // hech kimga "majburan" yozilmaydi (kompaniyaning o'zi/hali ro'yxatga
  // olinmagan investorlarga tegishli bo'lib, taqsimlanmagan holda qoladi).
  function distributeByShare(pendingEntry) {
    // 2026-10-20: avval HAR BIR qator mustaqil Math.round() qilinardi (hatto
    // bitta investor 100% ulushda bo'lsa ham) - bu (a) kasr qismini (sentlarni)
    // butunlay yo'qotardi (USD'da 1.67 -> 2 bo'lib ko'rinardi, yuqoridagi
    // izoh va'da qilgan "oxirgi investorga qoldiq" aslida hech qachon
    // yozilmagan edi) va (b) bir nechta investorda yig'indi "Sof foyda"dan
    // farq qilib qolardi. Endi oxirgi qatorga ANIQ qoldiq beriladi - boshqa
    // qatorlarning 2 xonali yaxlitlangan yig'indisi ulush qamrab olgan xom
    // summadan (sumRaw) qancha farq qilsa, farq shu yerga qo'shiladi.
    const round2 = (n) => Math.round(n * 100) / 100;
    const raws = investorRows.map((tr) => pendingEntry.profitPending * (parseSigned(tr.querySelector('.pd-share').value) / 100));
    const sumRaw = raws.reduce((a, b) => a + b, 0);
    let roundedExceptLast = 0;
    investorRows.forEach((tr, idx) => {
      const isLast = idx === investorRows.length - 1;
      const amount = isLast ? round2(sumRaw) - roundedExceptLast : round2(raws[idx]);
      if (!isLast) roundedExceptLast += amount;
      tr.querySelector('.pd-profit').value = formatSigned(amount);
    });
    refreshTotals();
  }

  function refreshSummary() {
    const p = pendingByCurrency.get(currencySelect.value);
    if (!p) {
      summaryEl.innerHTML = '';
      return;
    }
    const cur = p.currency_name;
    const line = (label, value, opts = {}) => html`
      <div class="pd-summary-line ${opts.strong ? 'strong' : ''} ${Number(value) < 0 ? 'negative' : ''}">
        <span>${label}</span>
        <span>${formatSigned(Number(value)) || 0} ${cur}</span>
      </div>
    `;
    summaryEl.innerHTML = html`
      <div class="pd-summary-block">
        <div class="pd-summary-title">Taqsimlanmagan foyda / zarar</div>
        ${Number(p.salesProfit) ? line('Savdo foydasi', p.salesProfit) : ''}
        ${Number(p.livestockProfit) ? line('Chorva sotuvi foydasi', p.livestockProfit) : ''}
        ${Number(p.cargoProfit) ? line('Yuk tashish foydasi', p.cargoProfit) : ''}
        ${Number(p.otherIncome) ? line('Boshqa daromadlar', p.otherIncome) : ''}
        ${Number(p.fxGain) ? line('Valyuta ayirboshlash foydasi/zarari', p.fxGain) : ''}
        ${Number(p.expenses) ? line('Xarajatlar', -p.expenses) : ''}
        ${Number(p.depreciation) ? line('Amortizatsiya', -p.depreciation) : ''}
        ${line(Number(p.profitPending) < 0 ? 'Sof zarar' : 'Sof foyda', p.profitPending, { strong: true })}
      </div>
    `;
  }

  investorRows.forEach((tr) => {
    tr.querySelectorAll('input').forEach((input) => input.addEventListener('input', refreshTotals));
  });

  if (row) {
    currencySelect.value = String(row.currency_id);
    investorRows.forEach((tr) => {
      const item = existingByInvestor.get(tr.dataset.investorId);
      if (!item) return;
      tr.querySelector('.pd-share').value = item.share_percent ?? 0;
      tr.querySelector('.pd-profit').value = formatSigned(Number(item.profit_amount));
    });
  } else {
    const loadBtn = dataFormFieldsEl.querySelector('#doc-field-load-pending-btn');
    const loadPeriodEl = dataFormFieldsEl.querySelector('#doc-field-load-period');
    const regionSelect = dataFormFieldsEl.querySelector('#doc-field-region');
    let lastAsOfDate = null;

    // Har bir valyutaning taqsimlanmagan davri BOSHQA-BOSHQA bo'lishi mumkin
    // (masalan USD oxirgi marta 01.09 da, UZS esa hali umuman taqsimlanmagan) -
    // shuning uchun davr matni ENDI tanlangan valyutaning o'ziga tegishli
    // sinceDate'idan olinadi, "birinchi valyuta"nikidan emas.
    function refreshPeriodText() {
      if (!lastAsOfDate) return;
      const p = pendingByCurrency.get(currencySelect.value);
      if (!currencySelect.value) {
        loadPeriodEl.textContent = 'Yuqoridan Valyuta tanlang.';
        return;
      }
      const since = p?.sinceDate ? p.sinceDate.slice(0, 10) : null;
      loadPeriodEl.textContent = since
        ? `Davr: ${dateFormatter.format(new Date(since))} dan ${dateFormatter.format(new Date(lastAsOfDate))} gacha`
        : `Davr: boshidan ${dateFormatter.format(new Date(lastAsOfDate))} gacha (bu Hudud/valyuta uchun birinchi taqsimot)`;
    }

    currencySelect.addEventListener('change', () => {
      const p = pendingByCurrency.get(currencySelect.value);
      if (p) distributeByShare(p);
      refreshSummary();
      refreshPeriodText();
    });

    loadBtn?.addEventListener('click', async () => {
      const regionId = regionSelect.value;
      const asOfDate = dataFormFieldsEl.querySelector('#doc-field-date').value;
      if (!regionId) {
        loadPeriodEl.textContent = 'Avval Hudud tanlang.';
        return;
      }
      if (!asOfDate) {
        loadPeriodEl.textContent = 'Avval Sana kiriting.';
        return;
      }
      loadBtn.disabled = true;
      loadPeriodEl.textContent = 'Yuklanmoqda...';
      try {
        const pending = await apiRequest(
          `/api/profit-distributions/pending?regionId=${encodeURIComponent(regionId)}&asOfDate=${encodeURIComponent(asOfDate)}`
        );
        pendingByCurrency = new Map(pending.map((p) => [String(p.currency_id), p]));
        lastAsOfDate = asOfDate;

        if (pending.length === 1) {
          currencySelect.value = String(pending[0].currency_id);
          distributeByShare(pending[0]);
        } else {
          currencySelect.value = '';
        }
        refreshPeriodText();
        refreshSummary();
      } catch (error) {
        loadPeriodEl.textContent = error.message || 'Yuklashda xatolik.';
      } finally {
        loadBtn.disabled = false;
      }
    });
  }
  refreshSummary();
  refreshTotals();
  dataFormFieldsEl.querySelector('#doc-field-note').value = row ? row.note || '' : '';
}

function collectProfitDistributionPayload() {
  const regionId = dataFormFieldsEl.querySelector('#doc-field-region').value;
  const currencyId = dataFormFieldsEl.querySelector('#doc-field-currency').value;
  const note = dataFormFieldsEl.querySelector('#doc-field-note').value.trim();

  const parseSigned = parseSignedAmountInput;

  // Faqat summasi bor qatorlar yuboriladi - nol qatorlar hujjatni
  // to'ldirib yubormasligi uchun.
  const items = [...dataFormFieldsEl.querySelectorAll('#doc-field-investors-body .pd-investor-card')]
    .map((tr) => ({
      investorId: Number(tr.dataset.investorId),
      sharePercent: parseSigned(tr.querySelector('.pd-share').value),
      profitAmount: parseSigned(tr.querySelector('.pd-profit').value),
    }))
    .filter((item) => item.profitAmount !== 0);

  return {
    transactionDate: dataFormFieldsEl.querySelector('#doc-field-date').value,
    regionId: regionId ? Number(regionId) : null,
    currencyId: currencyId ? Number(currencyId) : null,
    items,
    note: note || null,
    invoiceNumber: pendingInvoiceNumber,
  };
}

function renderProfitDistributionRow(row) {
  const metaParts = [
    row.invoice_number ? `№${row.invoice_number}` : null,
    row.investor_names || null,
    row.region_name,
    dateFormatter.format(new Date(row.transaction_date)),
  ].filter(Boolean);
  const profit = Number(row.profit_amount) || 0;
  const isProfit = profit >= 0;
  const typeClass = isProfit ? 'kirim' : 'chiqim';
  const signed = (value) => (value < 0 ? '−' : '+') + amountFormatter.format(Math.abs(value));

  const parts = [profit ? `${profit < 0 ? 'Zarar' : 'Foyda'} ${signed(profit)}` : null].filter(Boolean);

  const li = document.createElement('li');
  li.innerHTML = html`
    <div class="item-main">
      <span class="item-lead-icon ${typeClass}" aria-hidden="true">${isProfit ? ICONS.kirim : ICONS.chiqim}</span>
      <div class="item-info">
        <span class="item-title">
          ${parts.join(' · ')} ${row.currency_name} ${row.note ? '· ' + row.note : ''}
        </span>
        <span class="item-meta">${metaParts.join(' · ')}</span>
      </div>
    </div>
    ${docRowActionsHtml(row._key)}
  `;
  return li;
}

// Investor o'zaro hisobi - investorning KAPITALI va unga bo'lgan QARZIMIZ
// bir-birini yeydi, naqd pul esa umuman harakat qilmaydi (shuning uchun
// formada Kassa maydoni ham yo'q).
//
// Serverga summa ISHORALI ketadi (musbat - kapital ortadi), lekin
// foydalanuvchidan minus kiritishni talab qilmaslik uchun formada yo'nalish
// alohida select bilan tanlanadi va summa doim musbat kiritiladi -
// "Kontragent qarzi" hujjatidagi kabi.
const INVESTOR_OFFSET_DIRECTION_LABELS = {
  debt_to_capital: 'Qarzimiz kapitalga o‘tadi',
  capital_to_debt: 'Kapitaldan qarz yopiladi',
};

// Yo'nalish tanlangach, kapital qaysi tomonga siljishini bir qatorda aytadi -
// nomning o'zi ikki xil o'qilishi mumkin, bu esa shubha qoldirmaydi.
const INVESTOR_OFFSET_DIRECTION_HINTS = {
  debt_to_capital: 'Kapital ortadi, unga qarzimiz shuncha kamayadi.',
  capital_to_debt: 'Kapital kamayadi, uning bizga qarzi shuncha kamayadi.',
};

async function renderInvestorOffsetFormFields(row) {
  if (!dataFormFieldsEl) return;

  const [regions, currencies, investors, companies, branches] = await Promise.all([
    apiRequest('/api/regions'),
    apiRequest('/api/currencies'),
    apiRequest('/api/investors'),
    apiRequest('/api/companies'),
    apiRequest('/api/branches'),
  ]);
  const currencyNameById = new Map(currencies.map((c) => [String(c.id), c.name]));
  const today = todayDateInputValue();

  dataFormFieldsEl.innerHTML = html`
    <div class="form-row">
      ${
        currentDocInvoiceNumber(row)
          ? html`<div class="form-field">
              <label for="doc-field-invoice">Faktura raqami</label>
              <input type="text" id="doc-field-invoice" value="№${currentDocInvoiceNumber(row)}" disabled />
            </div>`
          : ''
      }
      <div class="form-field">
        <label for="doc-field-date">Sana</label>
        <input type="date" id="doc-field-date" required />
      </div>
      ${orgCascadeCompanyBranchHtml('doc-field')}
      <div class="form-field">
        <label for="doc-field-region">Hudud</label>
        <select id="doc-field-region" required disabled>
          <option value="">Avval filialni tanlang</option>
        </select>
      </div>
    </div>
    <div class="form-row">
      <div class="form-field">
        <label for="doc-field-investor">Investor</label>
        <select id="doc-field-investor" required>
          <option value="">Tanlang...</option>
          ${passiveOptions(investors, row?.investor_id).map((i) => html`<option value="${i.id}">${i.name}</option>`)}
        </select>
      </div>
      <div class="form-field">
        <label for="doc-field-currency">Valyuta</label>
        <select id="doc-field-currency" required>
          <option value="">Tanlang...</option>
          ${currencies.map((c) => html`<option value="${c.id}">${c.name}</option>`)}
        </select>
      </div>
    </div>
    <div class="form-row">
      <div class="form-field">
        <label for="doc-field-offset-direction">Yo‘nalish</label>
        <select id="doc-field-offset-direction" required>
          <option value="debt_to_capital">${INVESTOR_OFFSET_DIRECTION_LABELS.debt_to_capital}</option>
          <option value="capital_to_debt">${INVESTOR_OFFSET_DIRECTION_LABELS.capital_to_debt}</option>
        </select>
      </div>
      <div class="form-field">
        <label for="doc-field-amount">Summa</label>
        <input type="text" inputmode="decimal" id="doc-field-amount" required />
      </div>
    </div>
    <div class="offset-info hidden" id="doc-field-offset-info">
      <p class="form-hint" id="doc-field-balance-hint"></p>
      <button type="button" class="secondary-btn hidden" id="doc-field-fill-btn">Qarzni to‘liq yopish</button>
    </div>
    <div class="form-field">
      <label for="doc-field-note">Izoh</label>
      <input type="text" id="doc-field-note" />
    </div>
  `;

  dataFormFieldsEl.querySelector('#doc-field-date').value = row ? row.transaction_date.slice(0, 10) : today;
  wireOrgCascade({
    container: dataFormFieldsEl,
    idPrefix: 'doc-field',
    companies,
    branches,
    regions,
    selectedRegionId: row ? row.region_id : null,
  });

  const investorSelect = dataFormFieldsEl.querySelector('#doc-field-investor');
  const currencySelect = dataFormFieldsEl.querySelector('#doc-field-currency');
  const regionSelect = dataFormFieldsEl.querySelector('#doc-field-region');
  const directionSelect = dataFormFieldsEl.querySelector('#doc-field-offset-direction');
  const amountInput = dataFormFieldsEl.querySelector('#doc-field-amount');
  const hintEl = dataFormFieldsEl.querySelector('#doc-field-balance-hint');
  const fillBtn = dataFormFieldsEl.querySelector('#doc-field-fill-btn');
  const infoEl = dataFormFieldsEl.querySelector('#doc-field-offset-info');

  // Investor + Hudud + Valyuta tanlangach shu kesimdagi ikkala qoldiq ham
  // ko'rsatiladi (server /api/counterparty-balance'ni regionId bilan aynan
  // shu hudud bo'yicha hisoblab beradi) va "yeyish" mumkin bo'lgan summa
  // taklif qilinadi. Taklif qarzni TO'LIQ yopadi; kapital yetmasa saqlashga
  // to'sqinlik qilinmaydi (bu haqiqiy holat bo'lishi mumkin), lekin kapital
  // minusga tushishi oldindan aytiladi - "Ichki o'tkazma"dagi kabi.
  let suggestion = null;
  let balanceRequestToken = 0;
  async function refreshBalanceHint() {
    const investorId = investorSelect.value;
    const regionId = regionSelect.value;
    const currencyId = currencySelect.value;
    suggestion = null;
    fillBtn.classList.add('hidden');
    // Bo'sh matn ham .form-grid oralig'ini egallab qolmasligi uchun butun blok
    // yashiriladi (faqat matnni tozalash yetarli emas).
    const clearHint = () => {
      hintEl.textContent = '';
      hintEl.classList.remove('form-hint-warning');
      infoEl.classList.add('hidden');
    };
    if (!investorId || !regionId || !currencyId) {
      clearHint();
      return;
    }
    const token = ++balanceRequestToken;
    let body;
    try {
      body = await apiRequest(`/api/counterparty-balance?type=investor&id=${investorId}&regionId=${regionId}`);
    } catch {
      if (token !== balanceRequestToken) return;
      clearHint();
      return;
    }
    if (token !== balanceRequestToken) return;

    const sameCurrency = (r) => String(r.currency_id) === String(currencyId);
    const capital = Number((body.capital || []).find(sameCurrency)?.balance) || 0;
    const debtBalance = Number((body.debts || []).find(sameCurrency)?.balance) || 0;
    const currencyName = currencyNameById.get(String(currencyId)) || '';
    const money = (value) => `${amountFormatter.format(value)} ${currencyName}`;

    const parts = [`Kapitali (shu hududda): ${money(capital)}`];
    if (debtBalance < 0) {
      parts.push(`Unga qarzimiz: ${money(-debtBalance)}`);
      suggestion = { direction: 'debt_to_capital', amount: -debtBalance };
    } else if (debtBalance > 0) {
      parts.push(`U bizga qarzdor: ${money(debtBalance)}`);
      suggestion = { direction: 'capital_to_debt', amount: debtBalance };
    } else {
      parts.push('Qarz yo‘q');
    }

    // Kapitaldan yopilayotgan summa kapitaldan oshib ketsa - ogohlantiriladi.
    const entered = Number(parseAmountInputValue(amountInput.value)) || 0;
    const overdraft = directionSelect.value === 'capital_to_debt' && entered > capital;
    if (overdraft) parts.push('summa kapitaldan ko‘p — kapital minusga tushadi');
    hintEl.textContent = `${INVESTOR_OFFSET_DIRECTION_HINTS[directionSelect.value]} ${parts.join(' · ')}`;
    hintEl.classList.toggle('form-hint-warning', overdraft);
    fillBtn.classList.toggle('hidden', !suggestion);
    infoEl.classList.remove('hidden');
  }

  fillBtn.addEventListener('click', () => {
    if (!suggestion) return;
    directionSelect.value = suggestion.direction;
    amountInput.value = formatAmountInputValue(String(suggestion.amount));
    refreshBalanceHint();
  });
  investorSelect.addEventListener('change', refreshBalanceHint);
  regionSelect.addEventListener('change', refreshBalanceHint);
  currencySelect.addEventListener('change', refreshBalanceHint);
  directionSelect.addEventListener('change', refreshBalanceHint);
  amountInput.addEventListener('input', refreshBalanceHint);

  if (row) {
    investorSelect.value = String(row.investor_id);
    currencySelect.value = String(row.currency_id);
    directionSelect.value = Number(row.amount) < 0 ? 'capital_to_debt' : 'debt_to_capital';
  }
  setupAmountInput(amountInput, row ? Math.abs(Number(row.amount)) : '');
  dataFormFieldsEl.querySelector('#doc-field-note').value = row ? row.note || '' : '';
  refreshBalanceHint();
}

function collectInvestorOffsetPayload() {
  const regionId = dataFormFieldsEl.querySelector('#doc-field-region').value;
  const investorId = dataFormFieldsEl.querySelector('#doc-field-investor').value;
  const currencyId = dataFormFieldsEl.querySelector('#doc-field-currency').value;
  const direction = dataFormFieldsEl.querySelector('#doc-field-offset-direction').value;
  const amount = Math.abs(Number(parseAmountInputValue(dataFormFieldsEl.querySelector('#doc-field-amount').value)) || 0);
  const note = dataFormFieldsEl.querySelector('#doc-field-note').value.trim();

  return {
    transactionDate: dataFormFieldsEl.querySelector('#doc-field-date').value,
    regionId: regionId ? Number(regionId) : null,
    investorId: investorId ? Number(investorId) : null,
    currencyId: currencyId ? Number(currencyId) : null,
    // Server ishorali summani kutadi: musbat - kapital ortadi.
    amount: amount ? (direction === 'capital_to_debt' ? -amount : amount) : null,
    note: note || null,
    invoiceNumber: pendingInvoiceNumber,
  };
}

function renderInvestorOffsetRow(row) {
  const amount = Number(row.amount) || 0;
  const toCapital = amount > 0;
  const metaParts = [
    row.invoice_number ? `№${row.invoice_number}` : null,
    row.investor_name,
    row.region_name,
    dateFormatter.format(new Date(row.transaction_date)),
  ].filter(Boolean);

  const li = document.createElement('li');
  li.innerHTML = html`
    <div class="item-main">
      <span class="item-lead-icon ${toCapital ? 'kirim' : 'chiqim'}" aria-hidden="true">
        ${toCapital ? ICONS.kirim : ICONS.chiqim}
      </span>
      <div class="item-info">
        <span class="item-title">
          ${toCapital ? 'Qarz → Kapital' : 'Kapital → Qarz'} ·
          ${amountFormatter.format(Math.abs(amount))} ${row.currency_name}
          ${row.note ? '· ' + row.note : ''}
        </span>
        <span class="item-meta">${metaParts.join(' · ')}</span>
      </div>
    </div>
    ${docRowActionsHtml(row._key)}
  `;
  return li;
}

function renderCashConversionRow(row) {
  const metaParts = [
    row.invoice_number ? `№${row.invoice_number}` : null,
    row.region_name,
    dateFormatter.format(new Date(row.transaction_date)),
  ].filter(Boolean);

  const li = document.createElement('li');
  li.innerHTML = html`
    <div class="item-main">
      <span class="item-lead-icon chiqim" aria-hidden="true">${ICONS.chiqim}</span>
      <div class="item-info">
        <span class="item-title">
          ${row.from_cash_register_name} (${amountFormatter.format(row.from_amount)} ${row.from_currency_name}) →
          ${row.to_cash_register_name} (${amountFormatter.format(row.to_amount)} ${row.to_currency_name})
          ${row.note ? '· ' + row.note : ''}
        </span>
        <span class="item-meta">${metaParts.join(' · ')}</span>
      </div>
    </div>
    ${docRowActionsHtml(row._key)}
  `;
  return li;
}

// Ichki o'tkazma satrida asosiy ma'lumot - qaysi HUDUDdan qaysi hududga
// (kassa ikkinchi darajali: ko'p hollarda u o'sha-o'sha kassa bo'ladi va
// faqat hudud o'zgaradi).
function renderRegionTransferRow(row) {
  const sameCashRegister = String(row.from_cash_register_id) === String(row.to_cash_register_id);
  const metaParts = [
    row.invoice_number ? `№${row.invoice_number}` : null,
    // Investor - pul bilan birga kimning kapitali ko'chgani; investorsiz eski
    // yozuvlarda (ustun paydo bo'lishidan oldingi) bu joy bo'sh qoladi.
    row.investor_name ? `Kapital: ${row.investor_name}` : null,
    sameCashRegister ? row.from_cash_register_name : `${row.from_cash_register_name} → ${row.to_cash_register_name}`,
    dateFormatter.format(new Date(row.transaction_date)),
  ].filter(Boolean);

  const li = document.createElement('li');
  li.innerHTML = html`
    <div class="item-main">
      <span class="item-lead-icon chiqim" aria-hidden="true">${ICONS.chiqim}</span>
      <div class="item-info">
        <span class="item-title">
          ${row.from_region_name} → ${row.to_region_name}
          (${amountFormatter.format(row.amount)} ${row.currency_name})
          ${row.note ? '· ' + row.note : ''}
        </span>
        <span class="item-meta">${metaParts.join(' · ')}</span>
      </div>
    </div>
    ${docRowActionsHtml(row._key)}
  `;
  return li;
}

function collectExpensePayload() {
  const cashRegisterId = dataFormFieldsEl.querySelector('#doc-field-cash').value;
  const regionId = dataFormFieldsEl.querySelector('#doc-field-region').value;
  const expenseTypeId = dataFormFieldsEl.querySelector('#doc-field-expense-type').value;
  const expenseNameId = dataFormFieldsEl.querySelector('#doc-field-expense-name').value;
  const amount = parseAmountInputValue(dataFormFieldsEl.querySelector('#doc-field-amount').value);
  const note = dataFormFieldsEl.querySelector('#doc-field-note').value.trim();

  return {
    docType: 'chiqim',
    transactionDate: dataFormFieldsEl.querySelector('#doc-field-date').value,
    cashRegisterId: cashRegisterId ? Number(cashRegisterId) : null,
    regionId: regionId ? Number(regionId) : null,
    counterpartyType: null,
    counterpartyId: null,
    expenseTypeId: expenseTypeId ? Number(expenseTypeId) : null,
    expenseNameId: expenseNameId ? Number(expenseNameId) : null,
    amount: amount ? Number(amount) : null,
    note: note || null,
    invoiceNumber: pendingInvoiceNumber,
  };
}

// "Asosiy vosita sotib olish" - Xarajat kabi cash_transactions'ga chiqim
// sifatida yoziladi (kassadan pul chiqadi), lekin expense_type/name o'rniga
// fixed_asset_id + useful_life_months saqlaydi - eskirish shulardan avtomatik
// hisoblanadi.
async function renderFixedAssetPurchaseFormFields(row) {
  if (!dataFormFieldsEl) return;

  const [regions, fixedAssets, currencies, companies, branches] = await Promise.all([
    apiRequest('/api/regions'),
    apiRequest('/api/fixed-assets'),
    apiRequest('/api/currencies'),
    apiRequest('/api/companies'),
    apiRequest('/api/branches'),
  ]);

  const today = todayDateInputValue();

  dataFormFieldsEl.innerHTML = html`
    <div class="form-row">
      ${
        currentDocInvoiceNumber(row)
          ? html`<div class="form-field">
              <label for="doc-field-invoice">Faktura raqami</label>
              <input type="text" id="doc-field-invoice" value="№${currentDocInvoiceNumber(row)}" disabled />
            </div>`
          : ''
      }
      <div class="form-field">
        <label for="doc-field-date">Sana</label>
        <input type="date" id="doc-field-date" required />
      </div>
      ${orgCascadeCompanyBranchHtml('doc-field')}
      <div class="form-field">
        <label for="doc-field-region">Hudud</label>
        <select id="doc-field-region" required disabled>
          <option value="">Avval filialni tanlang</option>
        </select>
      </div>
    </div>
    <div class="form-row">
      <div class="form-field">
        <label for="doc-field-counterparty-type">Kontragent turi</label>
        <select id="doc-field-counterparty-type" required>
          <option value="">Tanlang...</option>
          <option value="supplier">Ta‘minotchi</option>
          <option value="customer">Mijoz</option>
          <option value="individual">Jismoniy shaxs</option>
        </select>
      </div>
      <div class="form-field">
        <label for="doc-field-counterparty">Kimdan</label>
        <select id="doc-field-counterparty" required disabled>
          <option value="">Avval turini tanlang</option>
        </select>
      </div>
    </div>
    <div class="form-row">
      <div class="form-field">
        <label for="doc-field-currency">Valyuta</label>
        <select id="doc-field-currency" required>
          <option value="">Tanlang...</option>
          ${currencies.map((c) => html`<option value="${c.id}">${c.name}</option>`)}
        </select>
      </div>
      <div class="form-field">
        <label for="doc-field-fixed-asset">Asosiy vosita</label>
        <select id="doc-field-fixed-asset" required>
          <option value="">Tanlang...</option>
          ${passiveOptions(fixedAssets, row?.fixed_asset_id).map((f) => html`<option value="${f.id}">${f.name}</option>`)}
        </select>
      </div>
    </div>
    <div class="form-row">
      <div class="form-field">
        <label for="doc-field-useful-life">Foydalanish muddati (oy)</label>
        <input type="number" min="1" step="1" id="doc-field-useful-life" required />
      </div>
      <div class="form-field">
        <label for="doc-field-amount">Summa</label>
        <input type="text" inputmode="decimal" id="doc-field-amount" required />
      </div>
    </div>
    <div class="form-row">
      <div class="form-field">
        <label for="doc-field-note">Izoh</label>
        <input type="text" id="doc-field-note" />
      </div>
    </div>
  `;

  dataFormFieldsEl.querySelector('#doc-field-date').value = row ? row.transaction_date.slice(0, 10) : today;
  wireOrgCascade({
    container: dataFormFieldsEl,
    idPrefix: 'doc-field',
    companies,
    branches,
    regions,
    selectedRegionId: row ? row.region_id : null,
  });
  if (row && row.currency_id) dataFormFieldsEl.querySelector('#doc-field-currency').value = String(row.currency_id);
  if (row && row.fixed_asset_id) dataFormFieldsEl.querySelector('#doc-field-fixed-asset').value = String(row.fixed_asset_id);
  dataFormFieldsEl.querySelector('#doc-field-useful-life').value = row ? row.useful_life_months || '' : '';
  attachCreateNewOption(dataFormFieldsEl.querySelector('#doc-field-fixed-asset'), 'fixed-assets');

  const typeSelect = dataFormFieldsEl.querySelector('#doc-field-counterparty-type');
  const counterpartySelect = dataFormFieldsEl.querySelector('#doc-field-counterparty');
  typeSelect.addEventListener('change', () => {
    populateCounterpartySelect(counterpartySelect, typeSelect.value, null);
  });
  if (row && row.counterparty_type) {
    typeSelect.value = row.counterparty_type;
    await populateCounterpartySelect(counterpartySelect, row.counterparty_type, row.counterparty_id);
  }

  setupAmountInput(dataFormFieldsEl.querySelector('#doc-field-amount'), row ? row.amount : '');
  dataFormFieldsEl.querySelector('#doc-field-note').value = row ? row.note || '' : '';
}

function collectFixedAssetPurchasePayload() {
  const regionId = dataFormFieldsEl.querySelector('#doc-field-region').value;
  const currencyId = dataFormFieldsEl.querySelector('#doc-field-currency').value;
  const counterpartyType = dataFormFieldsEl.querySelector('#doc-field-counterparty-type').value || null;
  const counterpartyId = dataFormFieldsEl.querySelector('#doc-field-counterparty').value;
  const fixedAssetId = dataFormFieldsEl.querySelector('#doc-field-fixed-asset').value;
  const usefulLifeMonths = dataFormFieldsEl.querySelector('#doc-field-useful-life').value;
  const amount = parseAmountInputValue(dataFormFieldsEl.querySelector('#doc-field-amount').value);
  const note = dataFormFieldsEl.querySelector('#doc-field-note').value.trim();

  return {
    transactionDate: dataFormFieldsEl.querySelector('#doc-field-date').value,
    regionId: regionId ? Number(regionId) : null,
    currencyId: currencyId ? Number(currencyId) : null,
    counterpartyType,
    counterpartyId: counterpartyId ? Number(counterpartyId) : null,
    fixedAssetId: fixedAssetId ? Number(fixedAssetId) : null,
    usefulLifeMonths: usefulLifeMonths ? Number(usefulLifeMonths) : null,
    amount: amount ? Number(amount) : null,
    note: note || null,
    invoiceNumber: pendingInvoiceNumber,
  };
}

// "Amortizatsiya" hujjati - avtomatik (to'g'ri chiziqli) formula ustiga
// qo'shiladigan QO'LDA TUZATISH. Summa ISHORALI (setupAmountInput emas,
// parseSignedAmountInput/formatSignedAmountInput - xuddi "Foyda taqsimoti"da
// bo'lgani kabi, chunki manfiy qiymat ham kerak bo'lishi mumkin).
async function renderFixedAssetDepreciationFormFields(row) {
  if (!dataFormFieldsEl) return;

  const [regions, fixedAssets, currencies, companies, branches] = await Promise.all([
    apiRequest('/api/regions'),
    apiRequest('/api/fixed-assets'),
    apiRequest('/api/currencies'),
    apiRequest('/api/companies'),
    apiRequest('/api/branches'),
  ]);

  const today = todayDateInputValue();

  dataFormFieldsEl.innerHTML = html`
    <div class="form-row">
      ${
        currentDocInvoiceNumber(row)
          ? html`<div class="form-field">
              <label for="doc-field-invoice">Faktura raqami</label>
              <input type="text" id="doc-field-invoice" value="№${currentDocInvoiceNumber(row)}" disabled />
            </div>`
          : ''
      }
      <div class="form-field">
        <label for="doc-field-date">Sana</label>
        <input type="date" id="doc-field-date" required />
      </div>
      ${orgCascadeCompanyBranchHtml('doc-field')}
      <div class="form-field">
        <label for="doc-field-region">Hudud</label>
        <select id="doc-field-region" required disabled>
          <option value="">Avval filialni tanlang</option>
        </select>
      </div>
    </div>
    <div class="form-row">
      <div class="form-field">
        <label for="doc-field-fixed-asset">Asosiy vosita</label>
        <select id="doc-field-fixed-asset" required>
          <option value="">Tanlang...</option>
          ${passiveOptions(fixedAssets, row?.fixed_asset_id).map((f) => html`<option value="${f.id}">${f.name}</option>`)}
        </select>
      </div>
      <div class="form-field">
        <label for="doc-field-currency">Valyuta</label>
        <select id="doc-field-currency" required>
          <option value="">Tanlang...</option>
          ${currencies.map((c) => html`<option value="${c.id}">${c.name}</option>`)}
        </select>
      </div>
    </div>
    <div class="form-row">
      <div class="form-field">
        <label for="doc-field-amount">Summa (tuzatish - manfiy ham bo'lishi mumkin)</label>
        <input type="text" inputmode="decimal" id="doc-field-amount" required />
      </div>
      <div class="form-field">
        <label for="doc-field-note">Izoh</label>
        <input type="text" id="doc-field-note" />
      </div>
    </div>
  `;

  dataFormFieldsEl.querySelector('#doc-field-date').value = row ? row.transaction_date.slice(0, 10) : today;
  wireOrgCascade({
    container: dataFormFieldsEl,
    idPrefix: 'doc-field',
    companies,
    branches,
    regions,
    selectedRegionId: row ? row.region_id : null,
  });
  if (row && row.currency_id) dataFormFieldsEl.querySelector('#doc-field-currency').value = String(row.currency_id);
  if (row && row.fixed_asset_id) dataFormFieldsEl.querySelector('#doc-field-fixed-asset').value = String(row.fixed_asset_id);
  attachCreateNewOption(dataFormFieldsEl.querySelector('#doc-field-fixed-asset'), 'fixed-assets');

  dataFormFieldsEl.querySelector('#doc-field-amount').value = row ? formatSignedAmountInput(Number(row.amount)) : '';
  dataFormFieldsEl.querySelector('#doc-field-note').value = row ? row.note || '' : '';
}

function collectFixedAssetDepreciationPayload() {
  const regionId = dataFormFieldsEl.querySelector('#doc-field-region').value;
  const currencyId = dataFormFieldsEl.querySelector('#doc-field-currency').value;
  const fixedAssetId = dataFormFieldsEl.querySelector('#doc-field-fixed-asset').value;
  const amount = parseSignedAmountInput(dataFormFieldsEl.querySelector('#doc-field-amount').value);
  const note = dataFormFieldsEl.querySelector('#doc-field-note').value.trim();

  return {
    transactionDate: dataFormFieldsEl.querySelector('#doc-field-date').value,
    regionId: regionId ? Number(regionId) : null,
    currencyId: currencyId ? Number(currencyId) : null,
    fixedAssetId: fixedAssetId ? Number(fixedAssetId) : null,
    amount,
    note: note || null,
    invoiceNumber: pendingInvoiceNumber,
  };
}

function renderFixedAssetDepreciationRow(row) {
  const metaParts = [
    row.invoice_number ? `№${row.invoice_number}` : null,
    row.fixed_asset_name,
    row.region_name,
    dateFormatter.format(new Date(row.transaction_date)),
  ].filter(Boolean);
  const li = document.createElement('li');
  li.innerHTML = html`
    <div class="item-main">
      <span class="item-lead-icon" aria-hidden="true">${ICONS.wallet}</span>
      <div class="item-info">
        <span class="item-title">${formatSignedAmountInput(Number(row.amount)) || 0} ${row.currency_name} ${row.note ? '· ' + row.note : ''}</span>
        <span class="item-meta">${metaParts.join(' · ')}</span>
      </div>
    </div>
    ${docRowActionsHtml(row._key)}
  `;
  return li;
}

// "Boshlang'ich holat" ostidagi Kassa qoldig'i (cash_opening_balances) va
// Kontragent qarzi (counterparty_debts) alohida hujjat turlari - tur
// activeDocType ('opening-balance'/'opening-debt') orqali aniqlanadi.
async function renderOpeningFormFields(row) {
  if (!dataFormFieldsEl) return;

  const kind = row
    ? row._kind
    : activeDocType === 'opening-debt'
    ? 'debt'
    : activeDocType === 'investor-opening-balance'
    ? 'investor-balance'
    : activeDocType === 'fixed-asset-opening-balance'
    ? 'fixed-asset-balance'
    : 'balance';
  const [cashRegisters, regions, currencies, investors, fixedAssets, companies, branches] = await Promise.all([
    apiRequest('/api/cash-registers'),
    apiRequest('/api/regions'),
    apiRequest('/api/currencies'),
    apiRequest('/api/investors'),
    apiRequest('/api/fixed-assets'),
    apiRequest('/api/companies'),
    apiRequest('/api/branches'),
  ]);

  const today = todayDateInputValue();

  dataFormFieldsEl.innerHTML = html`
    <div class="form-row">
      ${
        currentDocInvoiceNumber(row)
          ? html`<div class="form-field">
              <label for="doc-field-invoice">Faktura raqami</label>
              <input type="text" id="doc-field-invoice" value="№${currentDocInvoiceNumber(row)}" disabled />
            </div>`
          : ''
      }
      <div class="form-field">
        <label for="doc-field-date">Sana</label>
        <input type="date" id="doc-field-date" required />
      </div>
      ${orgCascadeCompanyBranchHtml('doc-field')}
      <div class="form-field">
        <label for="doc-field-region">Hudud</label>
        <select id="doc-field-region" required disabled>
          <option value="">Avval filialni tanlang</option>
        </select>
      </div>
    </div>
    <div id="opening-fields-balance" class="form-field">
      <label for="doc-field-cash">Kassa</label>
      <select id="doc-field-cash">
        <option value="">Tanlang...</option>
        ${passiveOptions(cashRegisters, row?.cash_register_id).map((c) => html`<option value="${c.id}">${c.name}</option>`)}
      </select>
    </div>
    <div id="opening-fields-investor-balance" class="form-row">
      <div class="form-field">
        <label for="doc-field-investor">Investor</label>
        <select id="doc-field-investor">
          <option value="">Tanlang...</option>
          ${passiveOptions(investors, row?.investor_id).map((i) => html`<option value="${i.id}">${i.name}</option>`)}
        </select>
      </div>
      <div class="form-field">
        <label for="doc-field-investor-currency">Valyuta</label>
        <select id="doc-field-investor-currency">
          <option value="">Tanlang...</option>
          ${currencies.map((c) => html`<option value="${c.id}">${c.name}</option>`)}
        </select>
      </div>
    </div>
    <div id="opening-fields-fixed-asset-balance">
      <div class="form-row">
        <div class="form-field">
          <label for="doc-field-fixed-asset">Asosiy vosita</label>
          <select id="doc-field-fixed-asset">
            <option value="">Tanlang...</option>
            ${passiveOptions(fixedAssets, row?.fixed_asset_id).map((f) => html`<option value="${f.id}">${f.name}</option>`)}
          </select>
        </div>
        <div class="form-field">
          <label for="doc-field-useful-life">Foydalanish muddati (oy)</label>
          <input type="number" min="1" step="1" id="doc-field-useful-life" />
        </div>
      </div>
    </div>
    <div id="opening-fields-debt">
      <div class="form-row">
        <div class="form-field">
          <label for="doc-field-counterparty-type">Kontragent turi</label>
          <select id="doc-field-counterparty-type">
            <option value="">Tanlang...</option>
            <option value="supplier">Ta‘minotchi</option>
            <option value="customer">Mijoz</option>
            <option value="individual">Jismoniy shaxs</option>
            <option value="investor">Investor</option>
          </select>
        </div>
        <div class="form-field">
          <label for="doc-field-counterparty">Kontragent</label>
          <select id="doc-field-counterparty" disabled>
            <option value="">Avval turini tanlang</option>
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-field">
          <label for="doc-field-currency">Valyuta</label>
          <select id="doc-field-currency">
            <option value="">Tanlang...</option>
            ${currencies.map((c) => html`<option value="${c.id}">${c.name}</option>`)}
          </select>
        </div>
        <div class="form-field">
          <label for="doc-field-direction">Qarz yo‘nalishi</label>
          <select id="doc-field-direction">
            <option value="">Tanlang...</option>
            <option value="they_owe_us">Kontragent bizga qarzdor</option>
            <option value="we_owe_them">Biz kontragentga qarzdor</option>
          </select>
        </div>
      </div>
    </div>
    <div class="form-row">
      <div class="form-field">
        <label for="doc-field-amount">Summa</label>
        <input type="text" inputmode="decimal" id="doc-field-amount" required />
      </div>
      <div class="form-field">
        <label for="doc-field-note">Izoh</label>
        <input type="text" id="doc-field-note" />
      </div>
    </div>
  `;

  const balanceFieldsWrap = dataFormFieldsEl.querySelector('#opening-fields-balance');
  const investorBalanceFieldsWrap = dataFormFieldsEl.querySelector('#opening-fields-investor-balance');
  const fixedAssetBalanceFieldsWrap = dataFormFieldsEl.querySelector('#opening-fields-fixed-asset-balance');
  const debtFieldsWrap = dataFormFieldsEl.querySelector('#opening-fields-debt');
  const cashSelect = dataFormFieldsEl.querySelector('#doc-field-cash');
  const investorSelect = dataFormFieldsEl.querySelector('#doc-field-investor');
  const investorCurrencySelect = dataFormFieldsEl.querySelector('#doc-field-investor-currency');
  const fixedAssetSelect = dataFormFieldsEl.querySelector('#doc-field-fixed-asset');
  const usefulLifeInput = dataFormFieldsEl.querySelector('#doc-field-useful-life');
  const typeSelect = dataFormFieldsEl.querySelector('#doc-field-counterparty-type');
  const counterpartySelect = dataFormFieldsEl.querySelector('#doc-field-counterparty');
  const currencySelect = dataFormFieldsEl.querySelector('#doc-field-currency');
  const directionSelect = dataFormFieldsEl.querySelector('#doc-field-direction');

  function syncOpeningKindVisibility(k) {
    balanceFieldsWrap.classList.toggle('hidden', k !== 'balance');
    investorBalanceFieldsWrap.classList.toggle('hidden', k !== 'investor-balance');
    fixedAssetBalanceFieldsWrap.classList.toggle('hidden', k !== 'fixed-asset-balance');
    debtFieldsWrap.classList.toggle('hidden', k !== 'debt');
    cashSelect.required = k === 'balance';
    investorSelect.required = k === 'investor-balance';
    investorCurrencySelect.required = k === 'investor-balance';
    fixedAssetSelect.required = k === 'fixed-asset-balance';
    usefulLifeInput.required = k === 'fixed-asset-balance';
    typeSelect.required = k === 'debt';
    counterpartySelect.required = k === 'debt';
    currencySelect.required = k === 'debt';
    directionSelect.required = k === 'debt';
  }

  syncOpeningKindVisibility(kind);

  typeSelect.addEventListener('change', () => populateCounterpartySelect(counterpartySelect, typeSelect.value, null));
  attachCreateNewOption(investorSelect, 'investors');
  attachCreateNewOption(fixedAssetSelect, 'fixed-assets');

  wireOrgCascade({
    container: dataFormFieldsEl,
    idPrefix: 'doc-field',
    companies,
    branches,
    regions,
    selectedRegionId: row ? row.region_id : null,
  });
  if (row) {
    dataFormFieldsEl.querySelector('#doc-field-date').value = row.transaction_date.slice(0, 10);
    if (kind === 'balance') {
      cashSelect.value = String(row.cash_register_id);
    } else if (kind === 'investor-balance') {
      investorSelect.value = String(row.investor_id);
      if (row.currency_id) investorCurrencySelect.value = String(row.currency_id);
    } else if (kind === 'fixed-asset-balance') {
      fixedAssetSelect.value = String(row.fixed_asset_id);
      usefulLifeInput.value = row.useful_life_months || '';
    } else {
      typeSelect.value = row.counterparty_type;
      await populateCounterpartySelect(counterpartySelect, row.counterparty_type, row.counterparty_id);
      currencySelect.value = String(row.currency_id);
      directionSelect.value = row.direction;
    }
  } else {
    dataFormFieldsEl.querySelector('#doc-field-date').value = today;
  }

  setupAmountInput(dataFormFieldsEl.querySelector('#doc-field-amount'), row ? row.amount : '');
  dataFormFieldsEl.querySelector('#doc-field-note').value = row ? row.note || '' : '';
}

function collectOpeningBalancePayload() {
  const cashRegisterId = dataFormFieldsEl.querySelector('#doc-field-cash').value;
  const regionId = dataFormFieldsEl.querySelector('#doc-field-region').value;
  const transactionDate = dataFormFieldsEl.querySelector('#doc-field-date').value;
  const amount = parseAmountInputValue(dataFormFieldsEl.querySelector('#doc-field-amount').value);
  const note = dataFormFieldsEl.querySelector('#doc-field-note').value.trim();

  return {
    cashRegisterId: cashRegisterId ? Number(cashRegisterId) : null,
    regionId: regionId ? Number(regionId) : null,
    transactionDate,
    amount: amount ? Number(amount) : null,
    note: note || null,
    invoiceNumber: pendingInvoiceNumber,
  };
}

function collectInvestorOpeningBalancePayload() {
  const investorId = dataFormFieldsEl.querySelector('#doc-field-investor').value;
  const regionId = dataFormFieldsEl.querySelector('#doc-field-region').value;
  const currencyId = dataFormFieldsEl.querySelector('#doc-field-investor-currency').value;
  const transactionDate = dataFormFieldsEl.querySelector('#doc-field-date').value;
  const amount = parseAmountInputValue(dataFormFieldsEl.querySelector('#doc-field-amount').value);
  const note = dataFormFieldsEl.querySelector('#doc-field-note').value.trim();

  return {
    investorId: investorId ? Number(investorId) : null,
    regionId: regionId ? Number(regionId) : null,
    currencyId: currencyId ? Number(currencyId) : null,
    transactionDate,
    amount: amount ? Number(amount) : null,
    note: note || null,
    invoiceNumber: pendingInvoiceNumber,
  };
}

function collectFixedAssetOpeningBalancePayload() {
  const fixedAssetId = dataFormFieldsEl.querySelector('#doc-field-fixed-asset').value;
  const usefulLifeMonths = dataFormFieldsEl.querySelector('#doc-field-useful-life').value;
  const regionId = dataFormFieldsEl.querySelector('#doc-field-region').value;
  const transactionDate = dataFormFieldsEl.querySelector('#doc-field-date').value;
  const amount = parseAmountInputValue(dataFormFieldsEl.querySelector('#doc-field-amount').value);
  const note = dataFormFieldsEl.querySelector('#doc-field-note').value.trim();

  return {
    fixedAssetId: fixedAssetId ? Number(fixedAssetId) : null,
    usefulLifeMonths: usefulLifeMonths ? Number(usefulLifeMonths) : null,
    regionId: regionId ? Number(regionId) : null,
    transactionDate,
    amount: amount ? Number(amount) : null,
    note: note || null,
    invoiceNumber: pendingInvoiceNumber,
  };
}

// ---------- Hujjatlar: Mahsulot kirimi (goods receipt from a supplier) ----------

const GOODS_RECEIPT_DEFAULT_MARKUP_PERCENT = 0;

// Mahsulot kirimi narxlari IKKI valyutada yuritiladi: hujjatning o'z
// valyutasida (foydalanuvchi kiritadi) va kompaniya valyutasida (kurs bo'yicha
// hisoblanadi va serverda muzlatib saqlanadi). Kurs formadagi "Kurs"
// maydonidan olinadi va u o'zgarganda barcha qatorlar qayta hisoblanadi -
// shuning uchun joriy qiymati shu yerda saqlanadi.
let grBaseRate = 1;

function recomputeGoodsReceiptTotal() {
  const totalInput = dataFormFieldsEl?.querySelector('#doc-field-total');
  const totalBaseInput = dataFormFieldsEl?.querySelector('#doc-field-total-base');
  const itemsBody = dataFormFieldsEl?.querySelector('#gr-items-body');
  if (!totalInput || !itemsBody) return;
  let total = 0;
  itemsBody.querySelectorAll('tr').forEach((tr) => {
    const quantity = Number(tr.querySelector('.gr-item-qty').value) || 0;
    const purchasePrice = Number(parseAmountInputValue(tr.querySelector('.gr-item-purchase-price').value)) || 0;
    total += quantity * purchasePrice;
  });
  totalInput.value = amountFormatter.format(total);
  if (totalBaseInput) totalBaseInput.value = amountFormatter.format(total * grBaseRate);
}

// Kurs o'zgarganda barcha qatorlarning kompaniya valyutasidagi ustunlari
// yangilanadi (hujjat valyutasidagi qiymatlarga tegilmaydi).
function recomputeGoodsReceiptBaseColumns() {
  const itemsBody = dataFormFieldsEl?.querySelector('#gr-items-body');
  if (!itemsBody) return;
  itemsBody.querySelectorAll('tr').forEach((tr) => recomputeGoodsReceiptItemRow(tr));
}

function renumberGoodsReceiptItems() {
  const itemsBody = dataFormFieldsEl?.querySelector('#gr-items-body');
  if (!itemsBody) return;
  itemsBody.querySelectorAll('tr').forEach((tr, index) => {
    const indexCell = tr.querySelector('.gr-item-index');
    if (indexCell) indexCell.textContent = String(index + 1);
  });
}

function recomputeGoodsReceiptItemRow(tr) {
  const quantity = Number(tr.querySelector('.gr-item-qty').value) || 0;
  const purchasePrice = Number(parseAmountInputValue(tr.querySelector('.gr-item-purchase-price').value)) || 0;
  const markupPercent = Number(tr.querySelector('.gr-item-markup').value) || 0;

  const purchaseAmount = quantity * purchasePrice;
  const salePrice = purchasePrice + (purchasePrice * markupPercent) / 100;
  const saleAmount = quantity * salePrice;

  tr.querySelector('.gr-item-purchase-amount').value = amountFormatter.format(purchaseAmount);
  tr.querySelector('.gr-item-sale-price').value = amountFormatter.format(salePrice);
  tr.querySelector('.gr-item-sale-amount').value = amountFormatter.format(saleAmount);

  // Kompaniya valyutasidagi ustunlar - faqat ko'rsatish uchun; serverda ular
  // baribir qaytadan hisoblanadi (klient yuborgan qiymatga ishonilmaydi).
  const priceBaseEl = tr.querySelector('.gr-item-purchase-price-base');
  const amountBaseEl = tr.querySelector('.gr-item-purchase-amount-base');
  if (priceBaseEl) priceBaseEl.value = amountFormatter.format(purchasePrice * grBaseRate);
  if (amountBaseEl) amountBaseEl.value = amountFormatter.format(purchaseAmount * grBaseRate);

  recomputeGoodsReceiptTotal();
}

function productOptionsHtml(products, selectedId) {
  return raw(
    passiveOptions(products, selectedId)
      .map(
        (p) =>
          html`<option value="${p.id}">${p.name}${p.artikul ? ' (' + p.artikul + ')' : ''}${
            p.unit_name ? ' — ' + p.unit_name : ''
          }</option>`
      )
      .join('')
  );
}

function buildGoodsReceiptItemRow(products, item) {
  const tr = document.createElement('tr');
  tr.innerHTML = html`
    <td class="gr-item-index"></td>
    <td>
      <select class="gr-item-product" required>
        <option value="">Tanlang...</option>
        ${productOptionsHtml(products, item?.productId)}
      </select>
    </td>
    <td><input type="number" class="gr-item-qty" min="0.001" step="0.001" required /></td>
    <td><input type="text" inputmode="decimal" class="gr-item-purchase-price" required /></td>
    <td><input type="text" class="gr-item-purchase-price-base" disabled /></td>
    <td><input type="text" class="gr-item-purchase-amount" disabled /></td>
    <td><input type="text" class="gr-item-purchase-amount-base" disabled /></td>
    <td><input type="number" class="gr-item-markup" min="0" step="0.01" required /></td>
    <td><input type="text" class="gr-item-sale-price" disabled /></td>
    <td><input type="text" class="gr-item-sale-amount" disabled /></td>
    <td><button type="button" class="item-icon-btn danger gr-item-remove" title="O'chirish" aria-label="O'chirish">${ICONS.trash}</button></td>
  `;

  const productSelect = tr.querySelector('.gr-item-product');
  const qtyInput = tr.querySelector('.gr-item-qty');
  const purchasePriceInput = tr.querySelector('.gr-item-purchase-price');
  const markupInput = tr.querySelector('.gr-item-markup');

  setupAmountInput(purchasePriceInput, item ? item.purchasePrice : '');
  markupInput.value = item ? item.markupPercent : GOODS_RECEIPT_DEFAULT_MARKUP_PERCENT;
  qtyInput.value = item ? item.quantity : '';
  if (item) productSelect.value = String(item.productId);

  attachCreateNewOption(productSelect, 'products');
  const recompute = () => recomputeGoodsReceiptItemRow(tr);
  productSelect.addEventListener('change', recompute);
  qtyInput.addEventListener('input', recompute);
  purchasePriceInput.addEventListener('input', recompute);
  markupInput.addEventListener('input', recompute);
  tr.querySelector('.gr-item-remove').addEventListener('click', () => {
    if (tr.parentElement && tr.parentElement.children.length <= 1) {
      alert("Kamida bitta mahsulot qatori bo'lishi kerak.");
      return;
    }
    tr.remove();
    renumberGoodsReceiptItems();
    recomputeGoodsReceiptTotal();
  });

  recompute();
  return tr;
}

async function renderGoodsReceiptFormFields(row) {
  if (!dataFormFieldsEl) return;

  const [branches, regions, warehouses, suppliers, currencies, products, companies, currencyRates] = await Promise.all([
    apiRequest('/api/branches'),
    apiRequest('/api/regions'),
    apiRequest('/api/warehouses'),
    apiRequest('/api/suppliers'),
    apiRequest('/api/currencies'),
    apiRequest('/api/products'),
    apiRequest('/api/companies'),
    apiRequest('/api/currency-rates'),
  ]);
  const companyBaseCurrencyId = companies.find((c) => c.id === currentProfile?.company_id)?.parent_id || null;

  const today = todayDateInputValue();

  dataFormFieldsEl.innerHTML = html`
    <div class="gr-layout">
      <div class="gr-header-col">
        <div class="gr-header-grid">
          ${
            currentDocInvoiceNumber(row)
              ? html`<div class="form-field">
                  <label for="doc-field-invoice">Faktura raqami</label>
                  <input type="text" id="doc-field-invoice" value="№${currentDocInvoiceNumber(row)}" disabled />
                </div>`
              : ''
          }
          <div class="form-field">
            <label for="doc-field-date">Sana</label>
            <input type="date" id="doc-field-date" required />
          </div>
          <div class="form-field">
            <label for="doc-field-company">Kompaniya</label>
            <select id="doc-field-company">
              <option value="">Tanlang...</option>
            </select>
          </div>
          <div class="form-field">
            <label for="doc-field-branch">Filial</label>
            <select id="doc-field-branch" required disabled>
              <option value="">Avval kompaniyani tanlang</option>
            </select>
          </div>
          <div class="form-field gr-full-row">
            <label for="doc-field-region">Hudud</label>
            <select id="doc-field-region" required disabled>
              <option value="">Avval filialni tanlang</option>
            </select>
          </div>
          <div class="form-field gr-full-row">
            <label for="doc-field-warehouse">Ombor</label>
            <select id="doc-field-warehouse" required disabled>
              <option value="">Avval hududni tanlang</option>
            </select>
          </div>
          <div class="form-field gr-full-row">
            <label for="doc-field-supplier">Ta‘minotchi</label>
            <select id="doc-field-supplier" required>
              <option value="">Tanlang...</option>
              ${passiveOptions(suppliers, row?.supplier_id).map((s) => html`<option value="${s.id}">${s.name}</option>`)}
            </select>
          </div>
          <div class="gr-currency-rate">
            <div class="form-field">
              <label for="doc-field-currency">Valyuta</label>
              <select id="doc-field-currency" required>
                <option value="">Tanlang...</option>
                ${currencies.map((c) => html`<option value="${c.id}">${c.name}</option>`)}
              </select>
            </div>
            <div class="form-field">
              <label for="doc-field-rate" id="doc-field-rate-label">Kurs</label>
              <input type="text" inputmode="decimal" id="doc-field-rate" required />
            </div>
          </div>
          <div class="form-field gr-full-row">
            <label for="doc-field-total">Jami summa</label>
            <input type="text" id="doc-field-total" disabled />
          </div>
          <div class="form-field gr-full-row">
            <label for="doc-field-total-base" id="doc-field-total-base-label">Jami summa</label>
            <input type="text" id="doc-field-total-base" disabled />
          </div>
          <div class="form-field gr-full-row">
            <label for="doc-field-note">Izoh</label>
            <input type="text" id="doc-field-note" />
          </div>
        </div>
        <div class="gr-actions">
          <button type="submit" class="primary-btn">Saqlash</button>
          <button type="button" class="secondary-btn" id="gr-cancel-btn">Bekor qilish</button>
        </div>
      </div>

      <div class="gr-items-col">
        <div class="gr-items-panel">
          <label>Mahsulotlar</label>
          <div class="table-scroll">
            <table class="items-table">
              <thead>
                <tr>
                  <th class="gr-item-index">№</th>
                  <th>Mahsulot nomi</th>
                  <th>Soni</th>
                  <th>Kirim narxi</th>
                  <th id="gr-th-price-base">Kirim narxi</th>
                  <th>Kirim summa</th>
                  <th id="gr-th-amount-base">Kirim summa</th>
                  <th>%</th>
                  <th>Sotish narxi</th>
                  <th>Sotish summa</th>
                  <th></th>
                </tr>
              </thead>
              <tbody id="gr-items-body"></tbody>
            </table>
          </div>
          <button type="button" class="secondary-btn" id="gr-add-item-btn">+ Mahsulot qo'shish</button>
        </div>
      </div>
    </div>
  `;

  dataFormFieldsEl.querySelector('#doc-field-date').value = row ? row.transaction_date.slice(0, 10) : today;

  const branchSelect = dataFormFieldsEl.querySelector('#doc-field-branch');
  const regionSelect = dataFormFieldsEl.querySelector('#doc-field-region');
  const warehouseSelect = dataFormFieldsEl.querySelector('#doc-field-warehouse');
  const supplierSelect = dataFormFieldsEl.querySelector('#doc-field-supplier');
  const currencySelect = dataFormFieldsEl.querySelector('#doc-field-currency');
  attachCreateNewOption(supplierSelect, 'suppliers');

  wireOrgCascade({
    container: dataFormFieldsEl,
    idPrefix: 'doc-field',
    companies,
    branches,
    regions,
    selectedRegionId: row ? row.region_id : null,
    hasOwnBranchSelect: true,
  });

  branchSelect.addEventListener('change', () => {
    populateCascadingSelect(regionSelect, regions, branchSelect.value, null, 'Avval filialni tanlang');
    populateCascadingSelect(warehouseSelect, warehouses, '', null, 'Avval hududni tanlang');
  });
  regionSelect.addEventListener('change', () => {
    populateCascadingSelect(warehouseSelect, warehouses, regionSelect.value, null, 'Avval hududni tanlang');
  });

  if (row) {
    populateCascadingSelect(regionSelect, regions, row.branch_id, row.region_id, 'Avval filialni tanlang');
    populateCascadingSelect(warehouseSelect, warehouses, row.region_id, row.warehouse_id, 'Avval hududni tanlang');
    supplierSelect.value = String(row.supplier_id);
    currencySelect.value = String(row.currency_id);
  } else if (currentProfile?.branch_id) {
    populateCascadingSelect(regionSelect, regions, currentProfile.branch_id, currentProfile.region_id, 'Avval filialni tanlang');
    if (currentProfile.region_id) {
      populateCascadingSelect(warehouseSelect, warehouses, currentProfile.region_id, currentProfile.warehouse_id, 'Avval hududni tanlang');
    }
  }

  if (!row && companyBaseCurrencyId) {
    currencySelect.value = String(companyBaseCurrencyId);
  }

  const grDateInput = dataFormFieldsEl.querySelector('#doc-field-date');
  const rateInput = dataFormFieldsEl.querySelector('#doc-field-rate');

  // Kurs = "1 [hujjat valyutasi] = necha [kompaniya valyutasi]" - bu
  // goods_receipts.exchange_rate va _base ustunlarni hisoblashda ishlatiladigan
  // HAQIQIY yo'nalish (grBaseRate shu qiymatni saqlaydi, serverga ham shu
  // yuboriladi - qarang: collectGoodsReceiptPayload). Lekin bu son ba'zan juda
  // kichik chiqadi (masalan kompaniya valyutasi Dollar bo'lsa-yu hujjat
  // So'mda bo'lsa - "1 So'm = 0.00008333 Dollar") - buni na o'qib, na
  // tekshirib bo'lmaydi. Shuning uchun MAYDONDA har doim "katta son" tomoni
  // ko'rsatiladi (to'lov formalaridagi rateInverted bilan bir xil mantiq -
  // qarang: renderTransactionFormFields), grRateInverted shu tanlovni eslab
  // qoladi, grBaseRate esa har doim haqiqiy ("1 hujjat = ? kompaniya")
  // qiymatligicha qoladi.
  let grRateInverted = false;

  // Valyuta yoki sana o'zgarganda "Kurs" ro'yxatidan (Sozlamalar > Kurs) shu
  // sanaga eng yaqin kurs bilan avtomatik to'ldiriladi, lekin foydalanuvchi
  // qo'lda tuzatishi mumkin. Tahrirlashda hujjatning saqlangan kursi
  // o'zgartirib yuborilmasligi uchun avtomatik to'ldirish faqat foydalanuvchi
  // Valyuta/Sanani o'zgartirganda ishga tushadi.
  const grBaseCurrencyId = currentProfile?.base_currency_id || null;
  const grBaseCurrencyName = currentProfile?.base_currency_name || '';
  const grBaseLabel = grBaseCurrencyName.match(/\(([A-Z]{3})\)/)?.[1] || grBaseCurrencyName || 'kompaniya valyutasi';

  // Ustun sarlavhalari va Kurs yorlig'i qaysi valyuta ekanini aytib tursin -
  // aks holda ikkita bir xil "Kirim narxi" ustuni chalkashtirib yuboradi.
  const priceBaseTh = dataFormFieldsEl.querySelector('#gr-th-price-base');
  const amountBaseTh = dataFormFieldsEl.querySelector('#gr-th-amount-base');
  const totalBaseLabel = dataFormFieldsEl.querySelector('#doc-field-total-base-label');
  if (priceBaseTh) priceBaseTh.textContent = `Kirim narxi (${grBaseLabel})`;
  if (amountBaseTh) amountBaseTh.textContent = `Kirim summa (${grBaseLabel})`;
  if (totalBaseLabel) totalBaseLabel.textContent = `Jami summa (${grBaseLabel})`;

  const rateLabelEl = dataFormFieldsEl.querySelector('#doc-field-rate-label');
  function refreshRateLabel() {
    if (!rateLabelEl) return;
    const docCurrencyName = currencies.find((c) => String(c.id) === currencySelect.value)?.name || '';
    const docLabel = docCurrencyName.match(/\(([A-Z]{3})\)/)?.[1] || docCurrencyName || 'valyuta';
    rateLabelEl.textContent = grRateInverted
      ? `Kurs (1 ${grBaseLabel} = ? ${docLabel})`
      : `Kurs (1 ${docLabel} = ? ${grBaseLabel})`;
  }

  // Maydondagi (grRateInverted yo'nalishidagi) sonni haqiqiy grBaseRate'ga
  // aylantiradi - faqat foydalanuvchi qo'lda tuzatganda kerak bo'ladi
  // (avtomatik to'ldirishda haqiqiy qiymat pastda to'g'ridan-to'g'ri olinadi).
  function applyGrBaseRate() {
    const parsed = Number(parseAmountInputValue(rateInput.value));
    const shown = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
    grBaseRate = grRateInverted ? 1 / shown : shown;
    recomputeGoodsReceiptBaseColumns();
  }

  function refreshGoodsReceiptRate() {
    if (!currencySelect.value) {
      refreshRateLabel();
      return;
    }
    // Hujjat valyutasi kompaniya valyutasining o'zi bo'lsa - kurs har doim 1.
    if (!grBaseCurrencyId || String(currencySelect.value) === String(grBaseCurrencyId)) {
      grRateInverted = false;
      grBaseRate = 1;
      refreshRateLabel();
      rateInput.value = '1';
      recomputeGoodsReceiptBaseColumns();
      return;
    }
    const date = grDateInput.value || today;
    // Ikkala yo'nalish ham currencyRates ro'yxatidan ALOHIDA so'raladi (biri
    // ikkinchisini 1/x qilib emas) - shunda "katta" tomon aynan saqlangan
    // kursning o'zi bo'lib chiqadi, suzuvchi nuqta dumlari paydo bo'lmaydi.
    // grBaseRate ham shu yerda docToBase'dan TO'G'RIDAN-TO'G'RI olinadi (keyin
    // applyGrBaseRate orqali maydondan qayta hisoblanmaydi) - aks holda
    // "katta" tomon ko'rsatilganda 1/(1/rate) dumlari paydo bo'lardi.
    const docToBase = convertWithRatesList(currencyRates, 1, currencySelect.value, grBaseCurrencyId, date);
    const baseToDoc = convertWithRatesList(currencyRates, 1, grBaseCurrencyId, currencySelect.value, date);
    grRateInverted = docToBase !== null && docToBase < 1 && baseToDoc !== null;
    refreshRateLabel();
    const shownRate = grRateInverted ? baseToDoc : docToBase;
    rateInput.value = shownRate === null ? '' : String(shownRate);
    grBaseRate = docToBase !== null ? docToBase : 1;
    recomputeGoodsReceiptBaseColumns();
  }
  currencySelect.addEventListener('change', refreshGoodsReceiptRate);
  grDateInput.addEventListener('change', refreshGoodsReceiptRate);
  rateInput.addEventListener('input', applyGrBaseRate);

  if (row && row.exchange_rate != null) {
    // Tahrirlashda haqiqiy kurs bazadan aniq keladi - uni to'g'ridan-to'g'ri
    // olib, faqat ko'rsatish uchun kerak bo'lsa (kichik son bo'lsa) teskari
    // qilinadi; grBaseRate'ning o'zi 1/x'dan aziyat chekmaydi.
    grBaseRate = Number(row.exchange_rate) || 1;
    grRateInverted = grBaseRate > 0 && grBaseRate < 1;
    refreshRateLabel();
    setupAmountInput(rateInput, String(grRateInverted ? 1 / grBaseRate : grBaseRate));
    recomputeGoodsReceiptBaseColumns();
  } else {
    setupAmountInput(rateInput, '1');
    refreshRateLabel();
    refreshGoodsReceiptRate();
  }

  const itemsBody = dataFormFieldsEl.querySelector('#gr-items-body');

  // Mahsulotlar ro'yxati tanlangan Filialning Yo'nalishiga qarab filtrlanadi
  // (mahsulotning o'z direction_ids'i shu Yo'nalishni o'z ichiga olsagina
  // ko'rsatiladi) - suppliers/customers/expense-types'da ishlatilgan
  // filterByDirection bilan bir xil mantiq (yuqorida array uchun ham ishlaydi).
  function currentBranchDirectionId() {
    const branchRow = branchSelect.value ? branches.find((b) => String(b.id) === branchSelect.value) : null;
    return branchRow?.direction_id || null;
  }
  let filteredProducts = filterByDirection(products, currentBranchDirectionId());

  // Tahrirlashda hujjatning o'zidagi mahsulot joriy filtrga to'g'ri kelmasa
  // ham (masalan Yo'nalish bog'lanishi keyinchalik o'zgargan bo'lsa), tarixiy
  // tanlov yo'qolib qolmasligi uchun ro'yxatga alohida qo'shib qo'yiladi.
  function productsForItem(item) {
    if (!item) return filteredProducts;
    if (filteredProducts.some((p) => p.id === item.productId)) return filteredProducts;
    const original = products.find((p) => p.id === item.productId);
    return original ? [...filteredProducts, original] : filteredProducts;
  }

  function refreshItemRowProductOptions() {
    itemsBody.querySelectorAll('.gr-item-product').forEach((select) => {
      const currentValue = select.value;
      select.innerHTML = html`<option value="">Tanlang...</option>${productOptionsHtml(filteredProducts, currentValue)}`;
      if (!select.querySelector(`option[value="${INLINE_CREATE_NEW_VALUE}"]`)) {
        select.appendChild(buildInlineCreateOption());
      }
      if (currentValue) select.value = currentValue;
    });
  }
  branchSelect.addEventListener('change', () => {
    filteredProducts = filterByDirection(products, currentBranchDirectionId());
    refreshItemRowProductOptions();
  });

  const existingItems = row && Array.isArray(row.items) ? row.items : [];
  if (existingItems.length) {
    existingItems.forEach((item) => itemsBody.appendChild(buildGoodsReceiptItemRow(productsForItem(item), item)));
  } else {
    itemsBody.appendChild(buildGoodsReceiptItemRow(filteredProducts, null));
  }
  renumberGoodsReceiptItems();
  recomputeGoodsReceiptTotal();

  dataFormFieldsEl.querySelector('#gr-add-item-btn').addEventListener('click', () => {
    itemsBody.appendChild(buildGoodsReceiptItemRow(filteredProducts, null));
    renumberGoodsReceiptItems();
  });

  dataFormFieldsEl.querySelector('#doc-field-note').value = row ? row.note || '' : '';

  dataFormEl?.querySelector('.form-actions')?.classList.add('hidden');
  dataFormFieldsEl.querySelector('#gr-cancel-btn')?.addEventListener('click', closeDataForm);
}

function collectGoodsReceiptPayload() {
  const branchId = dataFormFieldsEl.querySelector('#doc-field-branch').value;
  const regionId = dataFormFieldsEl.querySelector('#doc-field-region').value;
  const warehouseId = dataFormFieldsEl.querySelector('#doc-field-warehouse').value;
  const supplierId = dataFormFieldsEl.querySelector('#doc-field-supplier').value;
  const currencyId = dataFormFieldsEl.querySelector('#doc-field-currency').value;
  const note = dataFormFieldsEl.querySelector('#doc-field-note').value.trim();

  const items = Array.from(dataFormFieldsEl.querySelectorAll('#gr-items-body tr')).map((tr) => {
    const productId = tr.querySelector('.gr-item-product').value;
    const purchasePriceRaw = parseAmountInputValue(tr.querySelector('.gr-item-purchase-price').value);
    const markupRaw = tr.querySelector('.gr-item-markup').value;
    return {
      productId: productId ? Number(productId) : null,
      quantity: Number(tr.querySelector('.gr-item-qty').value) || null,
      purchasePrice: purchasePriceRaw !== '' ? Number(purchasePriceRaw) : null,
      markupPercent: markupRaw !== '' ? Number(markupRaw) : null,
    };
  });

  return {
    transactionDate: dataFormFieldsEl.querySelector('#doc-field-date').value,
    branchId: branchId ? Number(branchId) : null,
    regionId: regionId ? Number(regionId) : null,
    warehouseId: warehouseId ? Number(warehouseId) : null,
    supplierId: supplierId ? Number(supplierId) : null,
    currencyId: currencyId ? Number(currencyId) : null,
    // grBaseRate har doim "1 hujjat valyutasi = ? kompaniya valyutasi"
    // haqiqiy qiymatini saqlaydi - maydonda teskari (katta son) ko'rsatilgan
    // bo'lsa ham (qarang: renderGoodsReceiptFormFields > grRateInverted).
    exchangeRate: Number.isFinite(grBaseRate) && grBaseRate > 0 ? grBaseRate : null,
    note: note || null,
    items,
    invoiceNumber: pendingInvoiceNumber,
  };
}

// ---------- Hujjatlar: Sotish (product sale) ----------

function recomputeSaleTotal() {
  const totalInput = dataFormFieldsEl?.querySelector('#doc-field-total');
  const itemsBody = dataFormFieldsEl?.querySelector('#sale-items-body');
  if (!totalInput || !itemsBody) return;
  let total = 0;
  itemsBody.querySelectorAll('tr').forEach((tr) => {
    const quantity = Number(tr.querySelector('.gr-item-qty').value) || 0;
    const salePrice = Number(parseAmountInputValue(tr.querySelector('.sale-item-price').value)) || 0;
    total += quantity * salePrice;
  });
  totalInput.value = amountFormatter.format(total);
}

function renumberSaleItems() {
  const itemsBody = dataFormFieldsEl?.querySelector('#sale-items-body');
  if (!itemsBody) return;
  itemsBody.querySelectorAll('tr').forEach((tr, index) => {
    const indexCell = tr.querySelector('.gr-item-index');
    if (indexCell) indexCell.textContent = String(index + 1);
  });
}

function recomputeSaleItemRow(tr) {
  const quantity = Number(tr.querySelector('.gr-item-qty').value) || 0;
  const salePrice = Number(parseAmountInputValue(tr.querySelector('.sale-item-price').value)) || 0;
  const saleAmount = quantity * salePrice;
  tr.querySelector('.sale-item-amount').value = amountFormatter.format(saleAmount);
  recomputeSaleTotal();
}

// "Mavjud" ustuni pul emas, miqdor - amountFormatter (2 xonagacha pul kabi
// yaxlitlaydi) ishlatilmaydi, chunki Soni 3 xonagacha bo'lishi mumkin.
async function refreshSaleItemAvailability(tr, warehouseId, excludeSaleId) {
  const availableInput = tr.querySelector('.sale-item-available');
  const productId = tr.querySelector('.gr-item-product').value;
  if (!availableInput) return;
  if (!productId || !warehouseId) {
    availableInput.value = '';
    return;
  }
  try {
    const params = new URLSearchParams({ productId, warehouseId });
    if (excludeSaleId) params.set('excludeSaleId', excludeSaleId);
    const { available } = await apiRequest(`/api/product-stock?${params.toString()}`);
    availableInput.value = String(available);
  } catch (error) {
    availableInput.value = '';
  }
}

// Sotishda faqat tanlangan Omborda ostatkasi bor mahsulotlar tanlansin -
// warehouseId -> shu omborda remaining_quantity > 0 bo'lgan productId'lar
// to'plami (/api/reports/product-stock allaqachon shu shartni qo'llab
// qaytaradi, bu yerda faqat ombor kesimida guruhlanadi).
function buildProductStockMap(stockRows) {
  const map = new Map();
  stockRows.forEach((r) => {
    if (!map.has(r.warehouse_id)) map.set(r.warehouse_id, new Set());
    map.get(r.warehouse_id).add(r.product_id);
  });
  return map;
}

// Tanlangan omborda ostatkasi bor mahsulotlar + (agar bo'lsa) hozir shu
// qatorda tanlangan mahsulot - ombor o'zgarganda yoki tahrirlashda mavjud
// tanlov ro'yxatdan sirg'alib tushmasligi uchun.
function productsWithStockInWarehouse(allProducts, stockMap, warehouseId, preserveProductId) {
  if (!warehouseId) return allProducts;
  const idsWithStock = stockMap.get(Number(warehouseId)) || new Set();
  return allProducts.filter((p) => idsWithStock.has(p.id) || (preserveProductId && String(p.id) === String(preserveProductId)));
}

function saleProductOptionsHtml(products, selectedId) {
  return raw(
    passiveOptions(products, selectedId)
      .map(
        (p) =>
          html`<option value="${p.id}">${p.name}${p.artikul ? ' (' + p.artikul + ')' : ''}${
            p.unit_name ? ' — ' + p.unit_name : ''
          }</option>`
      )
      .join('')
  );
}

function refreshSaleItemProductOptions(tr, allProducts, stockMap, warehouseId) {
  const select = tr.querySelector('.gr-item-product');
  const currentValue = select.value;
  const filtered = productsWithStockInWarehouse(allProducts, stockMap, warehouseId, currentValue);
  select.innerHTML = '<option value="">Tanlang...</option>' + saleProductOptionsHtml(filtered, currentValue);
  if (currentValue && filtered.some((p) => String(p.id) === currentValue)) {
    select.value = currentValue;
  }
  select.appendChild(buildInlineCreateOption());
}

function buildSaleItemRow(products, item, getWarehouseId, getSaleId, stockMap) {
  const initialProducts = productsWithStockInWarehouse(products, stockMap, getWarehouseId(), item ? item.productId : null);
  const tr = document.createElement('tr');
  tr.innerHTML = html`
    <td class="gr-item-index"></td>
    <td>
      <select class="gr-item-product" required>
        <option value="">Tanlang...</option>
        ${saleProductOptionsHtml(initialProducts, item ? item.productId : null)}
      </select>
    </td>
    <td><input type="text" class="sale-item-available" disabled /></td>
    <td><input type="number" class="gr-item-qty" min="0.001" step="0.001" required /></td>
    <td><input type="text" inputmode="decimal" class="sale-item-price" required /></td>
    <td><input type="text" class="sale-item-amount" disabled /></td>
    <td><button type="button" class="item-icon-btn danger gr-item-remove" title="O'chirish" aria-label="O'chirish">${ICONS.trash}</button></td>
  `;

  const productSelect = tr.querySelector('.gr-item-product');
  const qtyInput = tr.querySelector('.gr-item-qty');
  const priceInput = tr.querySelector('.sale-item-price');

  setupAmountInput(priceInput, item ? item.salePrice : '');
  qtyInput.value = item ? item.quantity : '';
  if (item) productSelect.value = String(item.productId);

  attachCreateNewOption(productSelect, 'products');
  const recompute = () => recomputeSaleItemRow(tr);
  productSelect.addEventListener('change', () => {
    recompute();
    refreshSaleItemAvailability(tr, getWarehouseId(), getSaleId());
  });
  qtyInput.addEventListener('input', recompute);
  priceInput.addEventListener('input', recompute);
  tr.querySelector('.gr-item-remove').addEventListener('click', () => {
    if (tr.parentElement && tr.parentElement.children.length <= 1) {
      alert("Kamida bitta mahsulot qatori bo'lishi kerak.");
      return;
    }
    tr.remove();
    renumberSaleItems();
    recomputeSaleTotal();
  });

  recompute();
  refreshSaleItemAvailability(tr, getWarehouseId(), getSaleId());
  return tr;
}

async function renderSaleFormFields(row) {
  if (!dataFormFieldsEl) return;

  const [branches, regions, warehouses, currencies, products, companies, productStock] = await Promise.all([
    apiRequest('/api/branches'),
    apiRequest('/api/regions'),
    apiRequest('/api/warehouses'),
    apiRequest('/api/currencies'),
    apiRequest('/api/products'),
    apiRequest('/api/companies'),
    apiRequest('/api/reports/product-stock'),
  ]);
  const stockMap = buildProductStockMap(productStock);

  const today = todayDateInputValue();

  dataFormFieldsEl.innerHTML = html`
    <div class="gr-layout">
      <div class="gr-header-col">
        <div class="gr-header-grid">
          ${
            currentDocInvoiceNumber(row)
              ? html`<div class="form-field">
                  <label for="doc-field-invoice">Faktura raqami</label>
                  <input type="text" id="doc-field-invoice" value="№${currentDocInvoiceNumber(row)}" disabled />
                </div>`
              : ''
          }
          <div class="form-field">
            <label for="doc-field-date">Sana</label>
            <input type="date" id="doc-field-date" required />
          </div>
          <div class="form-field">
            <label for="doc-field-company">Kompaniya</label>
            <select id="doc-field-company">
              <option value="">Tanlang...</option>
            </select>
          </div>
          <div class="form-field">
            <label for="doc-field-branch">Filial</label>
            <select id="doc-field-branch" required disabled>
              <option value="">Avval kompaniyani tanlang</option>
            </select>
          </div>
          <div class="form-field gr-full-row">
            <label for="doc-field-region">Hudud</label>
            <select id="doc-field-region" required disabled>
              <option value="">Avval filialni tanlang</option>
            </select>
          </div>
          <div class="form-field gr-full-row">
            <label for="doc-field-warehouse">Ombor</label>
            <select id="doc-field-warehouse" required disabled>
              <option value="">Avval hududni tanlang</option>
            </select>
          </div>
          <div class="form-field gr-full-row">
            <label for="doc-field-counterparty-type">Mijoz turi</label>
            <select id="doc-field-counterparty-type">
              <option value="">Tanlanmagan</option>
              <option value="customer">Mijoz</option>
              <option value="individual">Jismoniy shaxs</option>
            </select>
          </div>
          <div class="form-field gr-full-row">
            <label for="doc-field-counterparty">Mijoz</label>
            <select id="doc-field-counterparty" disabled>
              <option value="">Avval turini tanlang</option>
            </select>
          </div>
          <div class="form-field gr-full-row">
            <label for="doc-field-currency">Valyuta</label>
            <select id="doc-field-currency" required>
              <option value="">Tanlang...</option>
              ${currencies.map((c) => html`<option value="${c.id}">${c.name}</option>`)}
            </select>
          </div>
          <div class="form-field gr-full-row">
            <label for="doc-field-total">Jami summa</label>
            <input type="text" id="doc-field-total" disabled />
          </div>
          <div class="form-field gr-full-row">
            <label for="doc-field-note">Izoh</label>
            <input type="text" id="doc-field-note" />
          </div>
        </div>
        <div class="gr-actions">
          <button type="submit" class="primary-btn">Saqlash</button>
          <button type="button" class="secondary-btn" id="gr-cancel-btn">Bekor qilish</button>
        </div>
      </div>

      <div class="gr-items-col">
        <div class="gr-items-panel">
          <label>Mahsulotlar</label>
          <div class="table-scroll">
            <table class="items-table">
              <thead>
                <tr>
                  <th class="gr-item-index">№</th>
                  <th>Mahsulot nomi</th>
                  <th>Mavjud</th>
                  <th>Soni</th>
                  <th>Sotish narxi</th>
                  <th>Sotish summa</th>
                  <th></th>
                </tr>
              </thead>
              <tbody id="sale-items-body"></tbody>
            </table>
          </div>
          <button type="button" class="secondary-btn" id="sale-add-item-btn">+ Mahsulot qo'shish</button>
        </div>
      </div>
    </div>
  `;

  dataFormFieldsEl.querySelector('#doc-field-date').value = row ? row.transaction_date.slice(0, 10) : today;

  const branchSelect = dataFormFieldsEl.querySelector('#doc-field-branch');
  const regionSelect = dataFormFieldsEl.querySelector('#doc-field-region');
  const warehouseSelect = dataFormFieldsEl.querySelector('#doc-field-warehouse');
  const currencySelect = dataFormFieldsEl.querySelector('#doc-field-currency');
  const typeSelect = dataFormFieldsEl.querySelector('#doc-field-counterparty-type');
  const counterpartySelect = dataFormFieldsEl.querySelector('#doc-field-counterparty');
  const itemsBody = dataFormFieldsEl.querySelector('#sale-items-body');

  const getWarehouseId = () => warehouseSelect.value || null;
  const getSaleId = () => (row ? row.id : null);
  const refreshAllAvailability = () => {
    const warehouseId = getWarehouseId();
    itemsBody.querySelectorAll('tr').forEach((tr) => refreshSaleItemAvailability(tr, warehouseId, getSaleId()));
  };
  const refreshAllProductOptions = () => {
    const warehouseId = getWarehouseId();
    itemsBody.querySelectorAll('tr').forEach((tr) => refreshSaleItemProductOptions(tr, products, stockMap, warehouseId));
  };

  wireOrgCascade({
    container: dataFormFieldsEl,
    idPrefix: 'doc-field',
    companies,
    branches,
    regions,
    selectedRegionId: row ? row.region_id : null,
    hasOwnBranchSelect: true,
  });

  branchSelect.addEventListener('change', () => {
    populateCascadingSelect(regionSelect, regions, branchSelect.value, null, 'Avval filialni tanlang');
    populateCascadingSelect(warehouseSelect, warehouses, '', null, 'Avval hududni tanlang');
    refreshAllAvailability();
    refreshAllProductOptions();
  });
  regionSelect.addEventListener('change', () => {
    populateCascadingSelect(warehouseSelect, warehouses, regionSelect.value, null, 'Avval hududni tanlang');
    refreshAllAvailability();
    refreshAllProductOptions();
  });
  warehouseSelect.addEventListener('change', () => {
    refreshAllAvailability();
    refreshAllProductOptions();
  });

  typeSelect.addEventListener('change', () => {
    populateCounterpartySelect(counterpartySelect, typeSelect.value, null);
  });

  if (row) {
    populateCascadingSelect(regionSelect, regions, row.branch_id, row.region_id, 'Avval filialni tanlang');
    populateCascadingSelect(warehouseSelect, warehouses, row.region_id, row.warehouse_id, 'Avval hududni tanlang');
    currencySelect.value = String(row.currency_id);
    if (row.counterparty_type) {
      typeSelect.value = row.counterparty_type;
      await populateCounterpartySelect(counterpartySelect, row.counterparty_type, row.counterparty_id);
    }
  } else if (currentProfile?.branch_id) {
    populateCascadingSelect(regionSelect, regions, currentProfile.branch_id, currentProfile.region_id, 'Avval filialni tanlang');
    if (currentProfile.region_id) {
      populateCascadingSelect(warehouseSelect, warehouses, currentProfile.region_id, currentProfile.warehouse_id, 'Avval hududni tanlang');
    }
  }

  const existingItems = row && Array.isArray(row.items) ? row.items : [];
  if (existingItems.length) {
    existingItems.forEach((item) => itemsBody.appendChild(buildSaleItemRow(products, item, getWarehouseId, getSaleId, stockMap)));
  } else {
    itemsBody.appendChild(buildSaleItemRow(products, null, getWarehouseId, getSaleId, stockMap));
  }
  renumberSaleItems();
  recomputeSaleTotal();

  dataFormFieldsEl.querySelector('#sale-add-item-btn').addEventListener('click', () => {
    itemsBody.appendChild(buildSaleItemRow(products, null, getWarehouseId, getSaleId, stockMap));
    renumberSaleItems();
  });

  dataFormFieldsEl.querySelector('#doc-field-note').value = row ? row.note || '' : '';

  dataFormEl?.querySelector('.form-actions')?.classList.add('hidden');
  dataFormFieldsEl.querySelector('#gr-cancel-btn')?.addEventListener('click', closeDataForm);
}

function collectSalePayload() {
  const branchId = dataFormFieldsEl.querySelector('#doc-field-branch').value;
  const regionId = dataFormFieldsEl.querySelector('#doc-field-region').value;
  const warehouseId = dataFormFieldsEl.querySelector('#doc-field-warehouse').value;
  const counterpartyType = dataFormFieldsEl.querySelector('#doc-field-counterparty-type').value || null;
  const counterpartyId = dataFormFieldsEl.querySelector('#doc-field-counterparty').value;
  const currencyId = dataFormFieldsEl.querySelector('#doc-field-currency').value;
  const note = dataFormFieldsEl.querySelector('#doc-field-note').value.trim();

  const items = Array.from(dataFormFieldsEl.querySelectorAll('#sale-items-body tr')).map((tr) => {
    const productId = tr.querySelector('.gr-item-product').value;
    const salePriceRaw = parseAmountInputValue(tr.querySelector('.sale-item-price').value);
    return {
      productId: productId ? Number(productId) : null,
      quantity: Number(tr.querySelector('.gr-item-qty').value) || null,
      salePrice: salePriceRaw !== '' ? Number(salePriceRaw) : null,
    };
  });

  return {
    transactionDate: dataFormFieldsEl.querySelector('#doc-field-date').value,
    branchId: branchId ? Number(branchId) : null,
    regionId: regionId ? Number(regionId) : null,
    warehouseId: warehouseId ? Number(warehouseId) : null,
    counterpartyType,
    counterpartyId: counterpartyId ? Number(counterpartyId) : null,
    currencyId: currencyId ? Number(currencyId) : null,
    note: note || null,
    items,
    invoiceNumber: pendingInvoiceNumber,
  };
}

// Jadvalli hujjatlar (chapda sarlavha, o'ngda qatorlar) to'liq ekranda ochiladi.
const FULLSCREEN_DOC_TYPES = new Set(['goods-receipt', 'sale', 'livestock-receipt', 'livestock-expense', 'livestock-mating', 'livestock-birth']);

async function openDocForm(row) {
  modalMode = 'doc';
  editingDocId = row ? row.id : null;
  pendingInvoiceNumber =
    row || activeDocType === 'livestock-grazing' || LIVESTOCK_BREEDING_DOC_TYPES[activeDocType]
      ? null
      : (await apiRequest(`/api/next-invoice-number?docType=${encodeURIComponent(activeDocType)}`)).invoiceNumber;
  if (dataFormErrorEl) dataFormErrorEl.textContent = '';
  const label = DOC_TYPE_LABELS[activeDocType];
  if (dataModalTitleEl) dataModalTitleEl.textContent = row ? `${label} — tahrirlash` : `${label} qo'shish`;
  dataModalDialogEl?.classList.toggle('wide', FULLSCREEN_DOC_TYPES.has(activeDocType));
  dataModalOverlay?.classList.toggle('fullscreen', FULLSCREEN_DOC_TYPES.has(activeDocType));
  dataModalOverlay?.classList.remove('hidden');

  if (activeDocType === 'expense') {
    await renderExpenseFormFields(row);
  } else if (activeDocType === 'fixed-asset-purchase') {
    await renderFixedAssetPurchaseFormFields(row);
  } else if (activeDocType === 'fixed-asset-depreciation') {
    await renderFixedAssetDepreciationFormFields(row);
  } else if (
    activeDocType === 'opening-balance' ||
    activeDocType === 'opening-debt' ||
    activeDocType === 'investor-opening-balance' ||
    activeDocType === 'fixed-asset-opening-balance'
  ) {
    await renderOpeningFormFields(row);
  } else if (activeDocType === 'goods-receipt') {
    await renderGoodsReceiptFormFields(row);
  } else if (activeDocType === 'sale') {
    await renderSaleFormFields(row);
  } else if (activeDocType === 'capital-contribution') {
    await renderCapitalContributionFormFields(row);
  } else if (activeDocType === 'cash-conversion') {
    await renderCashConversionFormFields(row);
  } else if (activeDocType === 'region-transfer') {
    await renderRegionTransferFormFields(row);
  } else if (activeDocType === 'profit-distribution') {
    await renderProfitDistributionFormFields(row);
  } else if (activeDocType === 'investor-offset') {
    await renderInvestorOffsetFormFields(row);
  } else if (activeDocType === 'livestock-receipt') {
    await renderLivestockReceiptFormFields(row);
  } else if (LIVESTOCK_BREEDING_DOC_TYPES[activeDocType]) {
    await LIVESTOCK_BREEDING_DOC_TYPES[activeDocType].render(row);
  } else if (activeDocType === 'livestock-expense') {
    await renderLivestockExpenseFormFields(row);
  } else if (activeDocType === 'livestock-product-expense') {
    await renderLivestockProductExpenseFormFields(row);
  } else if (activeDocType === 'livestock-sale') {
    await renderLivestockSaleFormFields(row);
  } else if (activeDocType === 'livestock-grazing') {
    await renderLivestockGrazingFormFields(row);
  } else if (activeDocType === 'cargo-trip') {
    await renderCargoTripFormFields(row);
  } else if (activeDocType === 'cargo-trip-expense') {
    await renderCargoTripExpenseFormFields(row);
  } else {
    await renderTransactionFormFields(row);
  }
  enhanceFormSelectsWithSearch(dataFormFieldsEl);
}

function enhanceFormSelectsWithSearch(container) {
  container.querySelectorAll('select').forEach((sel) => {
    if (sel.multiple) return;
    if (sel.closest('.items-table')) return;
    enhanceSelectSearch(sel);
  });
}

function enhanceSelectSearch(selectEl) {
  if (selectEl.dataset.ssEnhanced) {
    updateSsDisplay(selectEl);
    return;
  }
  selectEl.dataset.ssEnhanced = '1';

  const wrap = document.createElement('div');
  wrap.className = 'ss-wrap';
  selectEl.parentNode.insertBefore(wrap, selectEl);
  wrap.appendChild(selectEl);
  selectEl.classList.add('ss-native');

  const display = document.createElement('button');
  display.type = 'button';
  display.className = 'ss-display';
  wrap.appendChild(display);

  const panel = document.createElement('div');
  panel.className = 'ss-panel';
  panel.hidden = true;
  panel.innerHTML = '<input type="text" class="ss-search" placeholder="Qidirish..." autocomplete="off"><div class="ss-list"></div>';
  wrap.appendChild(panel);

  const searchInput = panel.querySelector('.ss-search');
  const list = panel.querySelector('.ss-list');
  selectEl._ssDisplay = display;

  function buildList(filter) {
    const q = (filter || '').trim().toLowerCase();
    list.innerHTML = '';
    Array.from(selectEl.options).forEach((opt) => {
      if (q && !opt.textContent.toLowerCase().includes(q)) return;
      const item = document.createElement('div');
      item.className = 'ss-item';
      if (opt.disabled) item.classList.add('ss-item-disabled');
      if (opt.value === selectEl.value) item.classList.add('ss-item-active');
      item.textContent = opt.textContent;
      item.addEventListener('mousedown', (e) => {
        e.preventDefault();
        if (opt.disabled) return;
        selectEl.value = opt.value;
        selectEl.dispatchEvent(new Event('change', { bubbles: true }));
        closePanel();
      });
      list.appendChild(item);
    });
    if (!list.children.length) {
      const empty = document.createElement('div');
      empty.className = 'ss-item ss-item-empty';
      empty.textContent = 'Topilmadi';
      list.appendChild(empty);
    }
  }
  function openPanel() {
    if (selectEl.disabled) return;
    updateSsDisplay(selectEl);
    searchInput.value = '';
    buildList('');
    panel.hidden = false;
    display.classList.add('ss-open');
    setTimeout(() => searchInput.focus(), 0);
  }
  function closePanel() {
    panel.hidden = true;
    display.classList.remove('ss-open');
  }
  display.addEventListener('click', (e) => {
    e.preventDefault();
    if (panel.hidden) openPanel();
    else closePanel();
  });
  selectEl.addEventListener('mousedown', (e) => {
    e.preventDefault();
  });
  selectEl.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (panel.hidden) openPanel();
    else closePanel();
  });
  searchInput.addEventListener('input', () => buildList(searchInput.value));
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closePanel();
  });
  document.addEventListener('mousedown', (e) => {
    if (!wrap.contains(e.target)) closePanel();
  });

  const mo = new MutationObserver(() => updateSsDisplay(selectEl));
  mo.observe(selectEl, { childList: true, attributes: true, attributeFilter: ['disabled'] });

  const valueDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  Object.defineProperty(selectEl, 'value', {
    configurable: true,
    get() {
      return valueDesc.get.call(selectEl);
    },
    set(v) {
      valueDesc.set.call(selectEl, v);
      updateSsDisplay(selectEl);
    },
  });

  updateSsDisplay(selectEl);
}

function updateSsDisplay(selectEl) {
  const display = selectEl._ssDisplay;
  if (!display) return;
  const opt = selectEl.options[selectEl.selectedIndex];
  display.textContent = opt ? opt.textContent : 'Tanlang...';
  display.classList.toggle('ss-placeholder', !opt || !opt.value);
  display.classList.toggle('ss-disabled', !!selectEl.disabled);
  display.disabled = selectEl.disabled;
}

function collectDebtPayload() {
  const counterpartyType = dataFormFieldsEl.querySelector('#doc-field-counterparty-type').value || null;
  const counterpartyId = dataFormFieldsEl.querySelector('#doc-field-counterparty').value;
  const regionId = dataFormFieldsEl.querySelector('#doc-field-region').value;
  const currencyId = dataFormFieldsEl.querySelector('#doc-field-currency').value;
  const direction = dataFormFieldsEl.querySelector('#doc-field-direction').value || null;
  const transactionDate = dataFormFieldsEl.querySelector('#doc-field-date').value;
  const amount = parseAmountInputValue(dataFormFieldsEl.querySelector('#doc-field-amount').value);
  const note = dataFormFieldsEl.querySelector('#doc-field-note').value.trim();

  return {
    counterpartyType,
    counterpartyId: counterpartyId ? Number(counterpartyId) : null,
    regionId: regionId ? Number(regionId) : null,
    currencyId: currencyId ? Number(currencyId) : null,
    direction,
    transactionDate,
    amount: amount ? Number(amount) : null,
    note: note || null,
    invoiceNumber: pendingInvoiceNumber,
  };
}

function collectDocPayload() {
  const docType = dataFormFieldsEl.querySelector('#doc-field-type').value;
  const cashRegisterId = dataFormFieldsEl.querySelector('#doc-field-cash').value;
  const regionId = dataFormFieldsEl.querySelector('#doc-field-region').value;
  const counterpartyType = dataFormFieldsEl.querySelector('#doc-field-counterparty-type').value || null;
  const counterpartyId = dataFormFieldsEl.querySelector('#doc-field-counterparty').value;
  const currencyId = dataFormFieldsEl.querySelector('#doc-field-currency')?.value;
  const debtAmountEl = dataFormFieldsEl.querySelector('#doc-field-debt-amount');
  const debtAmount = counterpartyType && debtAmountEl ? Number(parseAmountInputValue(debtAmountEl.value)) : null;
  const amount = parseAmountInputValue(dataFormFieldsEl.querySelector('#doc-field-amount').value);
  const note = dataFormFieldsEl.querySelector('#doc-field-note').value.trim();
  const incomeCategoryEl = dataFormFieldsEl.querySelector('#doc-field-income-category');
  const incomeCategory = docType === 'kirim' && !counterpartyType && incomeCategoryEl ? incomeCategoryEl.value : null;
  const investorPaymentTypeEl = dataFormFieldsEl.querySelector('#doc-field-investor-payment-type');
  const investorPaymentType =
    counterpartyType === 'investor' && investorPaymentTypeEl ? investorPaymentTypeEl.value : null;

  return {
    docType,
    transactionDate: dataFormFieldsEl.querySelector('#doc-field-date').value,
    cashRegisterId: cashRegisterId ? Number(cashRegisterId) : null,
    regionId: regionId ? Number(regionId) : null,
    counterpartyType,
    counterpartyId: counterpartyId ? Number(counterpartyId) : null,
    currencyId: counterpartyType && currencyId ? Number(currencyId) : null,
    debtAmount: debtAmount || null,
    amount: amount ? Number(amount) : null,
    note: note || null,
    expenseTypeId: null,
    expenseNameId: null,
    invoiceNumber: pendingInvoiceNumber,
    incomeCategory,
    investorPaymentType,
  };
}

async function handleDocFormSubmit() {
  const breedingDoc = LIVESTOCK_BREEDING_DOC_TYPES[activeDocType];
  if (breedingDoc) {
    try {
      await breedingDoc.save();
      closeDataForm();
      await loadDocList();
    } catch (error) {
      if (dataFormErrorEl) dataFormErrorEl.textContent = error.message;
    }
    return;
  }
  const isExpense = activeDocType === 'expense';
  const isFixedAssetPurchase = activeDocType === 'fixed-asset-purchase';
  const isFixedAssetDepreciation = activeDocType === 'fixed-asset-depreciation';
  const isOpeningBalance = activeDocType === 'opening-balance';
  const isOpeningDebt = activeDocType === 'opening-debt';
  const isInvestorOpeningBalance = activeDocType === 'investor-opening-balance';
  const isFixedAssetOpeningBalance = activeDocType === 'fixed-asset-opening-balance';
  const isGoodsReceipt = activeDocType === 'goods-receipt';
  const isSale = activeDocType === 'sale';
  const isCapitalContribution = activeDocType === 'capital-contribution';
  const isCashConversion = activeDocType === 'cash-conversion';
  const isRegionTransfer = activeDocType === 'region-transfer';
  const isProfitDistribution = activeDocType === 'profit-distribution';
  const isInvestorOffset = activeDocType === 'investor-offset';
  const isLivestockReceipt = activeDocType === 'livestock-receipt';
  const isLivestockExpense = activeDocType === 'livestock-expense';
  const isLivestockProductExpense = activeDocType === 'livestock-product-expense';
  const isLivestockSale = activeDocType === 'livestock-sale';
  const isLivestockGrazing = activeDocType === 'livestock-grazing';
  const isCargoTrip = activeDocType === 'cargo-trip';
  const isCargoTripExpense = activeDocType === 'cargo-trip-expense';

  const payload = isOpeningDebt
    ? collectDebtPayload()
    : isOpeningBalance
    ? collectOpeningBalancePayload()
    : isInvestorOpeningBalance
    ? collectInvestorOpeningBalancePayload()
    : isFixedAssetOpeningBalance
    ? collectFixedAssetOpeningBalancePayload()
    : isFixedAssetPurchase
    ? collectFixedAssetPurchasePayload()
    : isFixedAssetDepreciation
    ? collectFixedAssetDepreciationPayload()
    : isExpense
    ? collectExpensePayload()
    : isGoodsReceipt
    ? collectGoodsReceiptPayload()
    : isSale
    ? collectSalePayload()
    : isCapitalContribution
    ? collectCapitalContributionPayload()
    : isCashConversion
    ? collectCashConversionPayload()
    : isRegionTransfer
    ? collectRegionTransferPayload()
    : isProfitDistribution
    ? collectProfitDistributionPayload()
    : isInvestorOffset
    ? collectInvestorOffsetPayload()
    : isLivestockReceipt
    ? collectLivestockReceiptPayload()
    : isLivestockExpense
    ? collectLivestockExpensePayload()
    : isLivestockProductExpense
    ? collectLivestockProductExpensePayload()
    : isLivestockSale
    ? collectLivestockSalePayload()
    : isLivestockGrazing
    ? collectLivestockGrazingPayload()
    : isCargoTrip
    ? collectCargoTripPayload()
    : isCargoTripExpense
    ? collectCargoTripExpensePayload()
    : collectDocPayload();
  const endpoint = isOpeningDebt
    ? '/api/counterparty-debts'
    : isOpeningBalance
    ? '/api/cash-opening-balances'
    : isInvestorOpeningBalance
    ? '/api/investor-opening-balances'
    : isFixedAssetOpeningBalance
    ? '/api/fixed-asset-opening-balances'
    : isFixedAssetPurchase
    ? '/api/fixed-asset-purchases'
    : isFixedAssetDepreciation
    ? '/api/fixed-asset-depreciations'
    : isGoodsReceipt
    ? '/api/goods-receipts'
    : isSale
    ? '/api/sales'
    : isCashConversion
    ? '/api/cash-conversions'
    : isRegionTransfer
    ? '/api/region-transfers'
    : isProfitDistribution
    ? '/api/profit-distributions'
    : isInvestorOffset
    ? '/api/investor-offsets'
    : isLivestockReceipt
    ? '/api/livestock-receipts'
    : isLivestockExpense
    ? '/api/livestock-expenses'
    : isLivestockProductExpense
    ? '/api/livestock-product-expenses'
    : isLivestockSale
    ? '/api/livestock-sales'
    : isLivestockGrazing
    ? '/api/livestock-grazing-logs'
    : isCargoTrip
    ? '/api/cargo-trips'
    : isCargoTripExpense
    ? '/api/cargo-trip-expenses'
    : '/api/cash-transactions';

  try {
    if (editingDocId) {
      await apiRequest(`${endpoint}/${editingDocId}`, { method: 'PUT', body: JSON.stringify(payload) });
    } else {
      await apiRequest(endpoint, { method: 'POST', body: JSON.stringify(payload) });
    }
    closeDataForm();
    if (isGoodsReceipt || isSale) {
      await Promise.all([loadDocList(), loadProductStock()]);
    } else if (
      isOpeningDebt ||
      isInvestorOpeningBalance ||
      isFixedAssetOpeningBalance ||
      isFixedAssetPurchase ||
      isFixedAssetDepreciation ||
      isProfitDistribution ||
      isInvestorOffset ||
      isLivestockReceipt ||
      isLivestockExpense ||
      isLivestockProductExpense ||
      isLivestockSale ||
      isLivestockGrazing ||
      isCargoTrip ||
      isCargoTripExpense
    ) {
      await loadDocList();
    } else {
      await Promise.all([loadDocList(), refreshDashboard()]);
    }
  } catch (error) {
    if (dataFormErrorEl) dataFormErrorEl.textContent = error.message;
  }
}

const DEBT_DIRECTION_LABELS = {
  they_owe_us: 'Kontragent bizga qarzdor',
  we_owe_them: 'Biz kontragentga qarzdor',
};

function renderDebtRow(row) {
  const metaParts = [
    row.invoice_number ? `№${row.invoice_number}` : null,
    row.counterparty_name,
    DEBT_DIRECTION_LABELS[row.direction],
    row.region_name,
    dateFormatter.format(new Date(row.transaction_date)),
  ].filter(Boolean);
  const isTheyOweUs = row.direction === 'they_owe_us';
  const typeClass = isTheyOweUs ? 'kirim' : 'chiqim';

  const li = document.createElement('li');
  li.innerHTML = html`
    <div class="item-main">
      <span class="item-lead-icon ${typeClass}" aria-hidden="true">${isTheyOweUs ? ICONS.kirim : ICONS.chiqim}</span>
      <div class="item-info">
        <span class="item-title">${amountFormatter.format(row.amount)} ${row.currency_name} ${row.note ? '· ' + row.note : ''}</span>
        <span class="item-meta">${metaParts.join(' · ')}</span>
      </div>
    </div>
    ${docRowActionsHtml(row._key)}
  `;
  return li;
}

function renderOpeningBalanceRow(row) {
  const metaParts = [
    row.invoice_number ? `№${row.invoice_number}` : null,
    row.cash_register_name,
    row.region_name,
    dateFormatter.format(new Date(row.transaction_date)),
  ].filter(Boolean);
  const li = document.createElement('li');
  li.innerHTML = html`
    <div class="item-main">
      <span class="item-lead-icon" aria-hidden="true">${ICONS.wallet}</span>
      <div class="item-info">
        <span class="item-title">${amountFormatter.format(row.amount)} ${row.currency_name} ${row.note ? '· ' + row.note : ''}</span>
        <span class="item-meta">${metaParts.join(' · ')}</span>
      </div>
    </div>
    ${docRowActionsHtml(row._key)}
  `;
  return li;
}

function renderInvestorOpeningBalanceRow(row) {
  const metaParts = [
    row.invoice_number ? `№${row.invoice_number}` : null,
    row.investor_name,
    row.region_name,
    dateFormatter.format(new Date(row.transaction_date)),
  ].filter(Boolean);
  const li = document.createElement('li');
  li.innerHTML = html`
    <div class="item-main">
      <span class="item-lead-icon" aria-hidden="true">${ICONS.wallet}</span>
      <div class="item-info">
        <span class="item-title">${amountFormatter.format(row.amount)} ${row.currency_name || ''} ${row.note ? '· ' + row.note : ''}</span>
        <span class="item-meta">${metaParts.join(' · ')}</span>
      </div>
    </div>
    ${docRowActionsHtml(row._key)}
  `;
  return li;
}

function renderFixedAssetPurchaseRow(row) {
  const counterpartyTypeLabel = COUNTERPARTY_META[row.counterparty_type]
    ? COUNTERPARTY_META[row.counterparty_type].label
    : row.counterparty_type;
  const metaParts = [
    row.invoice_number ? `№${row.invoice_number}` : null,
    row.fixed_asset_name,
    counterpartyTypeLabel,
    row.counterparty_name,
    row.region_name,
    `${row.useful_life_months} oy`,
    dateFormatter.format(new Date(row.transaction_date)),
  ].filter(Boolean);
  const li = document.createElement('li');
  li.innerHTML = html`
    <div class="item-main">
      <span class="item-lead-icon" aria-hidden="true">${ICONS.wallet}</span>
      <div class="item-info">
        <span class="item-title">${amountFormatter.format(row.amount)} ${row.currency_name} ${row.note ? '· ' + row.note : ''}</span>
        <span class="item-meta">${metaParts.join(' · ')}</span>
      </div>
    </div>
    ${docRowActionsHtml(row._key)}
  `;
  return li;
}

function renderFixedAssetOpeningBalanceRow(row) {
  const metaParts = [
    row.invoice_number ? `№${row.invoice_number}` : null,
    row.fixed_asset_name,
    row.region_name,
    `${row.useful_life_months} oy`,
    dateFormatter.format(new Date(row.transaction_date)),
  ].filter(Boolean);
  const li = document.createElement('li');
  li.innerHTML = html`
    <div class="item-main">
      <span class="item-lead-icon" aria-hidden="true">${ICONS.wallet}</span>
      <div class="item-info">
        <span class="item-title">${amountFormatter.format(row.amount)} ${row.note ? '· ' + row.note : ''}</span>
        <span class="item-meta">${metaParts.join(' · ')}</span>
      </div>
    </div>
    ${docRowActionsHtml(row._key)}
  `;
  return li;
}

// ---------- Chorvachilik: Partiya va bog'liq hujjatlar ----------

const LIVESTOCK_BATCH_TYPE_LABELS = { yaylov: 'Yaylov', maxsus: 'Maxsus' };
const LIVESTOCK_SPLIT_METHOD_LABELS = { equal: 'Partiya soniga teng', per_head: 'Bosh soniga proporsional' };

// Joriy foydalanuvchining Filialiga biriktirilgan Yo'nalish - Ta‘minotchi/
// Mijoz/Xarajat turi ro'yxatlarini shu Yo'nalishga mos filtrlash uchun.
async function getCurrentDirectionId() {
  if (!currentProfile?.branch_id) return null;
  const branches = await apiRequest('/api/branches');
  const branch = branches.find((b) => b.id === currentProfile.branch_id);
  return branch?.direction_id || null;
}

// Ta‘minotchi/Mijoz/Xarajat turi kabi bir Yo'nalishga tegishli (direction_id)
// yozuvlar bilan bir qatorda, Mahsulot kabi bir nechta Yo'nalishga tegishli
// bo'lishi mumkin bo'lgan (direction_ids massiv) yozuvlarni ham qo'llab-quvvatlaydi.
function filterByDirection(rows, directionId) {
  if (!directionId) return rows;
  const matched = rows.filter((r) =>
    Array.isArray(r.direction_ids) ? r.direction_ids.includes(directionId) : r.direction_id === directionId
  );
  return matched.length ? matched : rows;
}

// Partiya - Ma'lumotlar > Chorvachilik'dagi guruh: nomi, ombori, turi,
// valyutasi. Bosh soni va summa Hayvon kirimi hujjatlaridan yig'iladi, shuning
// uchun formada maydon emas - tahrirlashda faqat ma'lumot sifatida.
async function renderLivestockBatchFormFields(row) {
  if (!dataFormFieldsEl) return;
  const [warehouses, regions, currencies, companies, branches] = await Promise.all([
    apiRequest('/api/warehouses'),
    apiRequest('/api/regions'),
    apiRequest('/api/currencies'),
    apiRequest('/api/companies'),
    apiRequest('/api/branches'),
  ]);
  const partiyaWarehouses = warehouses.filter((w) => w.warehouse_type === 'partiya');
  const hasReceipts = !!row && row.receipt_count > 0;

  dataFormFieldsEl.innerHTML = html`
    <div class="form-field"><label for="doc-field-animal-name">Nomi</label><input type="text" id="doc-field-animal-name" required /></div>
    <div class="form-row">${orgCascadeCompanyBranchHtml('doc-field')}</div>
    <div class="form-row">
      <div class="form-field"><label for="doc-field-region">Hudud</label>
        <select id="doc-field-region" required disabled><option value="">Avval filialni tanlang</option></select>
      </div>
      <div class="form-field"><label for="doc-field-warehouse">Partiya ombori</label>
        <select id="doc-field-warehouse" required><option value="">Avval Hududni tanlang</option></select>
      </div>
    </div>
    <div class="form-row">
      <div class="form-field"><label for="doc-field-batch-type">Partiya turi</label>
        <select id="doc-field-batch-type" required>
          <option value="yaylov">Yaylov</option>
          <option value="maxsus">Maxsus</option>
        </select>
      </div>
      <div class="form-field"><label for="doc-field-currency">Valyuta</label>
        <select id="doc-field-currency" required ${hasReceipts ? 'disabled' : ''}><option value="">Tanlang...</option>${currencies.map((c) => html`<option value="${c.id}">${c.name}</option>`)}</select>
      </div>
    </div>
    <div class="form-field"><label for="doc-field-note">Izoh</label><input type="text" id="doc-field-note" /></div>
    ${
      row
        ? html`<p class="item-meta">${[
            `${row.remaining_head_count}/${row.head_count} bosh`,
            `${amountFormatter.format(row.purchase_amount)} ${row.currency_name}`,
            `${row.receipt_count} ta kirim`,
            row.supplier_name,
          ]
            .filter(Boolean)
            .join(' · ')}</p>`
        : ''
    }
  `;

  const regionSelect = dataFormFieldsEl.querySelector('#doc-field-region');
  const warehouseSelect = dataFormFieldsEl.querySelector('#doc-field-warehouse');
  wireOrgCascade({
    container: dataFormFieldsEl,
    idPrefix: 'doc-field',
    companies,
    branches,
    regions,
    selectedRegionId: row ? row.region_id : null,
  });
  populateCascadingSelect(warehouseSelect, partiyaWarehouses, regionSelect.value, row?.warehouse_id, 'Avval Hududni tanlang');
  regionSelect.addEventListener('change', () => {
    populateCascadingSelect(warehouseSelect, partiyaWarehouses, regionSelect.value, null, 'Avval Hududni tanlang');
  });
  dataFormFieldsEl.querySelector('#doc-field-animal-name').value = row ? row.animal_name : '';
  dataFormFieldsEl.querySelector('#doc-field-batch-type').value = row ? row.batch_type : 'yaylov';
  const currencySelect = dataFormFieldsEl.querySelector('#doc-field-currency');
  if (row) currencySelect.value = String(row.currency_id);
  else if (currentProfile?.base_currency_id) currencySelect.value = String(currentProfile.base_currency_id);
  dataFormFieldsEl.querySelector('#doc-field-note').value = row ? row.note || '' : '';

  if (row) await renderLivestockAnimalsPanel(row);
}

function collectLivestockBatchPayload() {
  const warehouseId = dataFormFieldsEl.querySelector('#doc-field-warehouse').value;
  const currencyId = dataFormFieldsEl.querySelector('#doc-field-currency').value;
  const note = dataFormFieldsEl.querySelector('#doc-field-note').value.trim();
  return {
    animalName: dataFormFieldsEl.querySelector('#doc-field-animal-name').value.trim(),
    warehouseId: warehouseId ? Number(warehouseId) : null,
    currencyId: currencyId ? Number(currencyId) : null,
    batchType: dataFormFieldsEl.querySelector('#doc-field-batch-type').value,
    note: note || null,
  };
}

// Hayvon kirimi: partiya tanlanadi, har qatorda bitta hayvon (bosh soni doim 1)
// va uning narxi. Hujjat valyutasi - partiyaniki. Kurs maydonida Partiya/
// Mahsulot kirimidagi kabi har doim "katta son" ko'rsatiladi, serverga esa
// haqiqiy "1 hujjat = ? kompaniya" qiymati (receiptBaseRate) yuboriladi.
let receiptBaseRate = 1;
// Forma holati: qatorlar va eski Partiya hujjatidan ko'chirilgan raqamsiz
// boshlar (olib tashlansa null - saqlashda keepLegacy: false).
let receiptLines = [];
let receiptLegacy = null;

async function renderLivestockReceiptFormFields(row) {
  if (!dataFormFieldsEl) return;
  const [batches, suppliers, available, directionId, currencyRates] = await Promise.all([
    apiRequest('/api/livestock-batches'),
    apiRequest('/api/suppliers'),
    apiRequest('/api/livestock-animals-available'),
    getCurrentDirectionId(),
    apiRequest('/api/currency-rates'),
  ]);
  const filteredSuppliers = filterByDirection(suppliers, directionId);
  const today = todayDateInputValue();
  const animalPool = [
    ...(row?.lines || []).map((l) => ({ id: l.animal_id, tag_number: l.tag_number, name: l.name, sex: l.sex, breed: l.breed, color: l.color })),
    ...available,
  ];
  receiptLines = (row?.lines || []).map((l) => ({ animalId: String(l.animal_id), price: String(l.price), sold: l.sold }));
  receiptLegacy = row && row.legacy_head_count > 0 ? { count: row.legacy_head_count, amount: Number(row.legacy_amount) } : null;
  if (!receiptLines.length && !receiptLegacy) receiptLines.push({ animalId: '', price: '', sold: false });

  // Mahsulot kirimi bilan bir xil qolip: chapda hujjat sarlavhasi va
  // tugmalar, o'ngda hayvonlar jadvali.
  dataFormFieldsEl.innerHTML = html`
    <div class="gr-layout">
      <div class="gr-header-col">
        <div class="gr-header-grid">
          ${
            currentDocInvoiceNumber(row)
              ? html`<div class="form-field">
                  <label for="doc-field-invoice">Faktura raqami</label>
                  <input type="text" id="doc-field-invoice" value="№${currentDocInvoiceNumber(row)}" disabled />
                </div>`
              : ''
          }
          <div class="form-field">
            <label for="doc-field-date">Sana</label>
            <input type="date" id="doc-field-date" required />
          </div>
          <div class="form-field gr-full-row">
            <label for="doc-field-batch">Partiya</label>
            <select id="doc-field-batch" required>
              <option value="">Tanlang...</option>
              ${batches.map((b) => html`<option value="${b.id}">${b.animal_name} · ${b.warehouse_name}</option>`)}
            </select>
          </div>
          <div class="form-field gr-full-row">
            <label for="doc-field-supplier">Yuk beruvchi</label>
            <select id="doc-field-supplier" required>
              <option value="">Tanlang...</option>
              ${passiveOptions(filteredSuppliers, row?.supplier_id).map((s) => html`<option value="${s.id}">${s.name}</option>`)}
            </select>
          </div>
          <div class="gr-currency-rate">
            <div class="form-field">
              <label for="doc-field-currency-name">Valyuta</label>
              <input type="text" id="doc-field-currency-name" disabled />
            </div>
            <div class="form-field">
              <label for="doc-field-rate" id="doc-field-rate-label">Kurs</label>
              <input type="text" inputmode="decimal" id="doc-field-rate" required />
            </div>
          </div>
          <div class="form-field">
            <label for="doc-field-head-total">Bosh soni</label>
            <input type="text" id="doc-field-head-total" disabled />
          </div>
          <div class="form-field">
            <label for="doc-field-total">Jami summa</label>
            <input type="text" id="doc-field-total" disabled />
          </div>
          <div class="form-field gr-full-row">
            <label for="doc-field-amount-base" id="doc-field-amount-base-label">Jami summa</label>
            <input type="text" id="doc-field-amount-base" disabled />
          </div>
          <div class="form-field gr-full-row">
            <label for="doc-field-note">Izoh</label>
            <input type="text" id="doc-field-note" />
          </div>
        </div>
        <div class="gr-actions">
          <button type="submit" class="primary-btn">Saqlash</button>
          <button type="button" class="secondary-btn" id="gr-cancel-btn">Bekor qilish</button>
        </div>
      </div>

      <div class="gr-items-col">
        <div class="gr-items-panel">
          <label>Hayvonlar</label>
          <p class="item-meta livestock-warning" id="doc-field-receipt-hint"></p>
          <div class="table-scroll">
            <table class="items-table livestock-receipt-table">
              <thead>
                <tr>
                  <th class="gr-item-index">№</th>
                  <th>Hayvon</th>
                  <th>Turi</th>
                  <th>Zoti</th>
                  <th>Rangi</th>
                  <th>Narxi</th>
                  <th id="lr-th-price-base">Narxi</th>
                  <th></th>
                </tr>
              </thead>
              <tbody id="doc-field-receipt-lines"></tbody>
            </table>
          </div>
          <div class="livestock-receipt-buttons">
            <button type="button" class="secondary-btn" id="doc-field-receipt-add">+ Hayvon qo'shish</button>
            <button type="button" class="secondary-btn" id="doc-field-receipt-create">+ Yangi hayvon</button>
          </div>
        </div>
      </div>
    </div>
  `;

  const dateInput = dataFormFieldsEl.querySelector('#doc-field-date');
  const batchSelect = dataFormFieldsEl.querySelector('#doc-field-batch');
  const rateInput = dataFormFieldsEl.querySelector('#doc-field-rate');
  const rateLabel = dataFormFieldsEl.querySelector('#doc-field-rate-label');
  const amountBaseInput = dataFormFieldsEl.querySelector('#doc-field-amount-base');
  const linesEl = dataFormFieldsEl.querySelector('#doc-field-receipt-lines');
  const hintEl = dataFormFieldsEl.querySelector('#doc-field-receipt-hint');
  dateInput.value = row ? row.transaction_date.slice(0, 10) : today;
  if (row) {
    batchSelect.value = String(row.livestock_batch_id);
    dataFormFieldsEl.querySelector('#doc-field-supplier').value = String(row.supplier_id);
  }
  dataFormFieldsEl.querySelector('#doc-field-note').value = row ? row.note || '' : '';

  const baseCurrencyId = currentProfile?.base_currency_id || null;
  const baseName = currentProfile?.base_currency_name || '';
  const baseLabel = baseName.match(/\(([A-Z]{3})\)/)?.[1] || baseName || 'kompaniya valyutasi';
  dataFormFieldsEl.querySelector('#doc-field-amount-base-label').textContent = `Jami summa (${baseLabel})`;
  dataFormFieldsEl.querySelector('#lr-th-price-base').textContent = `Narxi (${baseLabel})`;
  let rateInverted = false;
  const selectedBatch = () => batches.find((b) => String(b.id) === batchSelect.value);
  const animalById = (id) => animalPool.find((a) => String(a.id) === id);

  function linesTotal() {
    const priced = receiptLines.reduce((sum, l) => sum + (Number(parseAmountInputValue(l.price)) || 0), 0);
    return priced + (receiptLegacy ? receiptLegacy.amount : 0);
  }

  // Jami va har qatordagi kompaniya valyutasidagi narx - faqat ko'rsatish
  // uchun, saqlanganda server o'zi hisoblab muzlatadi.
  function renderTotals() {
    const batch = selectedBatch();
    const heads = receiptLines.filter((l) => l.animalId).length + (receiptLegacy ? receiptLegacy.count : 0);
    const total = linesTotal();
    dataFormFieldsEl.querySelector('#doc-field-currency-name').value = batch ? batch.currency_name : '';
    dataFormFieldsEl.querySelector('#doc-field-head-total').value = `${heads} bosh`;
    dataFormFieldsEl.querySelector('#doc-field-total').value = amountFormatter.format(total);
    amountBaseInput.value = receiptBaseRate && total ? amountFormatter.format(total * receiptBaseRate) : '';
    linesEl.querySelectorAll('[data-line-base]').forEach((cell) => {
      const price = Number(parseAmountInputValue(receiptLines[Number(cell.dataset.lineBase)].price)) || 0;
      cell.textContent = price ? amountFormatter.format(price * receiptBaseRate) : '';
    });
    const docName = batch?.currency_name || '';
    const docLabel = docName.match(/\(([A-Z]{3})\)/)?.[1] || docName || 'valyuta';
    rateLabel.textContent = rateInverted ? `Kurs (1 ${baseLabel} = ? ${docLabel})` : `Kurs (1 ${docLabel} = ? ${baseLabel})`;
  }

  // Kurs maydonida "12 000.4800192" kabi dum ko'rinmasligi uchun teskari son
  // 4 xonagacha yaxlitlanadi - receiptBaseRate'ning o'zi aniqligicha qoladi.
  function showRate(rate) {
    rateInverted = rate > 0 && rate < 1;
    setupAmountInput(rateInput, String(rateInverted ? Number((1 / rate).toFixed(4)) : rate));
  }

  function refreshRate() {
    const batch = selectedBatch();
    if (!batch || !baseCurrencyId || String(batch.currency_id) === String(baseCurrencyId)) {
      receiptBaseRate = 1;
      showRate(1);
      return renderTotals();
    }
    const date = dateInput.value || today;
    const docToBase = convertWithRatesList(currencyRates, 1, batch.currency_id, baseCurrencyId, date);
    receiptBaseRate = docToBase !== null ? docToBase : 1;
    if (docToBase === null) rateInput.value = '';
    else showRate(docToBase);
    renderTotals();
  }

  function renderLines() {
    const chosen = new Set(receiptLines.map((l) => l.animalId).filter(Boolean));
    linesEl.innerHTML = html`
      ${receiptLines.map((line, index) => {
        const options = animalPool.filter((a) => String(a.id) === line.animalId || !chosen.has(String(a.id)));
        const animal = animalById(line.animalId);
        return html`<tr>
          <td class="gr-item-index">${index + 1}</td>
          <td>
            <select class="lr-item-animal" data-line-animal="${index}" aria-label="Hayvon" ${line.sold ? 'disabled' : ''}>
              <option value="">Tanlang...</option>
              ${options.map(
                (a) => html`<option value="${a.id}" ${String(a.id) === line.animalId ? 'selected' : ''}>${[a.tag_number, a.name].filter(Boolean).join(' · ')}</option>`
              )}
              <option value="${INLINE_CREATE_NEW_VALUE}">+ Yangi hayvon...</option>
            </select>
          </td>
          <td>${animal ? LIVESTOCK_SEX_LABELS[animal.sex] || '' : ''}</td>
          <td>${animal?.breed || ''}</td>
          <td>${animal?.color || ''}</td>
          <td><input type="text" inputmode="decimal" class="lr-item-price" data-line-price="${index}" aria-label="Narxi" /></td>
          <td class="lr-item-base" data-line-base="${index}"></td>
          <td>
            ${line.sold
              ? html`<span class="doc-type-badge">Sotilgan</span>`
              : html`<button type="button" class="item-icon-btn danger" data-line-remove="${index}" title="O'chirish" aria-label="O'chirish">${ICONS.trash}</button>`}
          </td>
        </tr>`;
      })}
      ${receiptLegacy
        ? html`<tr class="lr-legacy-row">
            <td class="gr-item-index">—</td>
            <td colspan="4">Eski partiyadan raqamsiz: ${receiptLegacy.count} bosh</td>
            <td>${amountFormatter.format(receiptLegacy.amount)}</td>
            <td></td>
            <td><button type="button" class="item-icon-btn danger" data-legacy-remove="1" title="O'chirish" aria-label="O'chirish">${ICONS.trash}</button></td>
          </tr>`
        : ''}
    `;
    linesEl.querySelectorAll('[data-line-price]').forEach((input) => {
      setupAmountInput(input, receiptLines[Number(input.dataset.linePrice)].price);
    });
    hintEl.textContent = receiptLegacy
      ? "Bu kirim eski Partiya hujjatidan ko'chirilgan. Hayvonlarni tanlab narx yozing, keyin raqamsiz qatorni olib tashlang."
      : !available.length && !receiptLines.some((l) => l.animalId)
      ? "Bo'sh hayvon yo'q: avval Ma'lumotlar > Chorvachilik > Hayvonlar bo'limida karta qo'shing."
      : '';
    hintEl.classList.toggle('hidden', !hintEl.textContent);
    renderTotals();
  }

  // Kirimdan chiqmasdan yangi hayvon kartasi: Ma'lumotlar > Hayvonlar
  // formasi ochiladi, Maxsus raqamni dastur beradi. Saqlangan karta
  // tanlovlarga qo'shiladi va yaratilgan id qaytadi (bekor qilinsa null).
  async function createAnimalInline() {
    const { tagNumber } = await apiRequest('/api/livestock-animals-next-tag');
    const created = await openInlineCreateModal('livestock-animals', { tag_number: tagNumber });
    if (!created) return null;
    const cards = await apiRequest('/api/livestock-animals');
    const card = cards.find((c) => c.id === created.id);
    if (card) animalPool.push(card);
    return String(created.id);
  }

  linesEl.addEventListener('change', async (event) => {
    const index = event.target.dataset.lineAnimal;
    if (index === undefined) return;
    const line = receiptLines[Number(index)];
    if (event.target.value === INLINE_CREATE_NEW_VALUE) {
      const createdId = await createAnimalInline();
      if (createdId) line.animalId = createdId;
    } else {
      line.animalId = event.target.value;
    }
    renderLines();
  });
  linesEl.addEventListener('input', (event) => {
    const index = event.target.dataset.linePrice;
    if (index === undefined) return;
    receiptLines[Number(index)].price = event.target.value;
    renderTotals();
  });
  linesEl.addEventListener('click', (event) => {
    const button = event.target.closest('[data-line-remove], [data-legacy-remove]');
    if (!button) return;
    if (button.dataset.lineRemove !== undefined) receiptLines.splice(Number(button.dataset.lineRemove), 1);
    else receiptLegacy = null;
    renderLines();
  });
  dataFormFieldsEl.querySelector('#doc-field-receipt-add').addEventListener('click', () => {
    receiptLines.push({ animalId: '', price: '', sold: false });
    renderLines();
    const select = linesEl.querySelector(`[data-line-animal="${receiptLines.length - 1}"]`);
    select?.scrollIntoView({ block: 'nearest' });
    select?.focus();
  });
  dataFormFieldsEl.querySelector('#doc-field-receipt-create').addEventListener('click', async () => {
    const createdId = await createAnimalInline();
    if (!createdId) return;
    // Bo'sh qator bo'lsa o'shanga, aks holda yangi qatorga qo'yiladi.
    const empty = receiptLines.find((l) => !l.animalId && !l.sold);
    if (empty) empty.animalId = createdId;
    else receiptLines.push({ animalId: createdId, price: '', sold: false });
    renderLines();
    const index = receiptLines.findIndex((l) => l.animalId === createdId);
    linesEl.querySelector(`[data-line-price="${index}"]`)?.focus();
  });
  rateInput.addEventListener('input', () => {
    const parsed = Number(parseAmountInputValue(rateInput.value));
    const shown = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
    receiptBaseRate = rateInverted ? 1 / shown : shown;
    renderTotals();
  });
  batchSelect.addEventListener('change', refreshRate);
  dateInput.addEventListener('change', refreshRate);

  if (row && row.exchange_rate != null) {
    // Tahrirlashda haqiqiy kurs bazadan aniq keladi - faqat ko'rsatish uchun
    // kerak bo'lsa teskari qilinadi.
    receiptBaseRate = Number(row.exchange_rate) || 1;
    showRate(receiptBaseRate);
    renderLines();
  } else {
    renderLines();
    refreshRate();
  }

  dataFormEl?.querySelector('.form-actions')?.classList.add('hidden');
  dataFormFieldsEl.querySelector('#gr-cancel-btn')?.addEventListener('click', closeDataForm);
}

// Hujjatlar > Chorvachilik > Qochirish va Tug'ish. Ikkalasi ham o'z
// endpointlariga yoziladi (bitta POST/PUT emas), tahrirlanmaydi - xato
// bo'lsa o'chirib, qaytadan kiritiladi. Shu jadval openDocForm,
// handleDocFormSubmit, loadDocList va o'chirishga ulangan.
const LIVESTOCK_BREEDING_DOC_TYPES = {
  'livestock-mating': {
    list: () => apiRequest('/api/livestock-matings'),
    render: renderLivestockMatingFormFields,
    save: saveLivestockMatingDoc,
    row: renderLivestockMatingRow,
    deleteUrl: (row) => `/api/livestock-matings/${row.id}`,
    deleteMessage: (row) =>
      row.status === 'born'
        ? `${row.ewe_tag} qochirish yozuvi o'chirilsinmi? Tug'ish ham bekor bo'ladi: qo'zilar o'chiriladi, onaning narxi tiklanadi.`
        : `${row.ewe_tag} qochirish yozuvi o'chirilsinmi?`,
  },
  'livestock-birth': {
    list: () => apiRequest('/api/livestock-matings?status=born'),
    render: renderLivestockBirthFormFields,
    save: saveLivestockBirthDoc,
    row: renderLivestockBirthRow,
    deleteUrl: (row) => `/api/livestock-matings/${row.id}/birth`,
    deleteMessage: (row) =>
      `${row.ewe_tag} tug'ishi bekor qilinsinmi? ${row.lambs.length} ta qo'zi o'chiriladi, onaning narxi tiklanadi, qo'y yana bo'g'oz bo'ladi.`,
  },
};

// Qochirish formasida tanlangan partiya va qo'ylar (saqlashda o'qiladi).
let livestockMatingDraft = () => ({ batchId: null, eweIds: [] });

async function renderLivestockMatingFormFields() {
  if (!dataFormFieldsEl) return;
  const [batches, rams] = await Promise.all([
    apiRequest('/api/livestock-batches?status=active'),
    apiRequest('/api/livestock-rams'),
  ]);
  const today = todayDateInputValue();

  dataFormFieldsEl.innerHTML = html`
    <div class="gr-layout">
      <div class="gr-header-col">
        <div class="gr-header-grid">
          <div class="form-field gr-full-row">
            <label for="doc-field-batch">Partiya</label>
            <select id="doc-field-batch" required>
              <option value="">Tanlang...</option>
              ${batches.map((b) => html`<option value="${b.id}">${b.animal_name} · ${b.warehouse_name}</option>`)}
            </select>
          </div>
          <div class="form-field gr-full-row">
            <label for="doc-field-ram">Qo'chqor</label>
            <select id="doc-field-ram" required>
              <option value="">Tanlang...</option>
              ${rams.map((r) => html`<option value="${r.id}">${r.tag_number} · ${r.animal_name}</option>`)}
            </select>
          </div>
          <div class="form-field">
            <label for="doc-field-date">Qo'yilgan sana</label>
            <input type="date" id="doc-field-date" value="${today}" required />
          </div>
          <div class="form-field">
            <label for="doc-field-expected">Taxminiy tug'ish</label>
            <input type="date" id="doc-field-expected" value="${livestockAddDays(today, LIVESTOCK_DEFAULT_GESTATION_DAYS)}" required />
          </div>
          <p class="item-meta gr-full-row">Taxminiy tug'ish qo'yilgan sanadan ${LIVESTOCK_DEFAULT_GESTATION_DAYS} kun keyin taklif qilinadi.</p>
        </div>
        <div class="gr-actions">
          <button type="submit" class="primary-btn">Saqlash</button>
          <button type="button" class="secondary-btn" id="gr-cancel-btn">Bekor qilish</button>
        </div>
      </div>

      <div class="gr-items-col">
        <div class="gr-items-panel">
          <label>Qo'ylar (bo'g'oz bo'lmaganlar)</label>
          <input type="text" id="doc-field-ewe-search" placeholder="Raqam yoki nom bo'yicha qidirish" />
          <p class="item-meta" id="doc-field-ewes-hint"></p>
          <div class="table-scroll">
            <table class="items-table livestock-batch-pick-table">
              <thead>
                <tr>
                  <th class="lb-pick-check"><input type="checkbox" id="doc-field-ewes-all" aria-label="Barchasini tanlash" /></th>
                  <th>Qo'y</th>
                  <th>Zoti</th>
                  <th>Rangi</th>
                  <th>Holati</th>
                </tr>
              </thead>
              <tbody id="doc-field-ewes"></tbody>
              <tfoot>
                <tr><th></th><th colspan="4" id="doc-field-ewes-selected"></th></tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>
    </div>
  `;

  const batchSelect = dataFormFieldsEl.querySelector('#doc-field-batch');
  const dateInput = dataFormFieldsEl.querySelector('#doc-field-date');
  const expectedInput = dataFormFieldsEl.querySelector('#doc-field-expected');
  const ewesBody = dataFormFieldsEl.querySelector('#doc-field-ewes');
  const searchInput = dataFormFieldsEl.querySelector('#doc-field-ewe-search');
  const selectAll = dataFormFieldsEl.querySelector('#doc-field-ewes-all');
  const hintEl = dataFormFieldsEl.querySelector('#doc-field-ewes-hint');
  let ewes = [];
  const selected = new Set();

  function drawEwes() {
    const query = searchInput.value.trim().toLowerCase();
    const rows = ewes.filter(
      (a) => !query || a.tag_number.toLowerCase().includes(query) || (a.name || '').toLowerCase().includes(query)
    );
    ewesBody.innerHTML = html`${rows.map(
      (a) => html`<tr data-ewe-id="${a.id}" class="${selected.has(a.id) ? 'lb-pick-selected' : ''}">
        <td class="lb-pick-check"><input type="checkbox" value="${a.id}" ${selected.has(a.id) ? 'checked' : ''} aria-label="${a.tag_number}" /></td>
        <td><strong>${a.tag_number}</strong> ${a.name || ''}${a.is_lamb ? html` <span class="doc-type-badge">Qo'zi</span>` : ''}</td>
        <td>${a.breed || ''}</td>
        <td>${a.color || ''}</td>
        <td>${a.on_pasture ? 'Yaylovda' : ''}</td>
      </tr>`
    )}`;
    dataFormFieldsEl.querySelector('#doc-field-ewes-selected').textContent = ewes.length
      ? `${selected.size} / ${ewes.length} ta qo'y tanlandi`
      : '';
    selectAll.checked = rows.length > 0 && rows.every((a) => selected.has(a.id));
  }

  async function loadEwes() {
    selected.clear();
    ewes = batchSelect.value
      ? (await apiRequest(`/api/livestock-batches/${batchSelect.value}/animals`)).filter(
          (a) => a.sex === 'qoy' && !livestockAnimalGone(a) && !a.is_pregnant
        )
      : [];
    hintEl.textContent = !batchSelect.value
      ? 'Avval partiyani tanlang'
      : !ewes.length
      ? "Bu partiyada bo'g'oz bo'lmagan qo'y yo'q"
      : '';
    hintEl.classList.toggle('hidden', !hintEl.textContent);
    drawEwes();
  }

  batchSelect.addEventListener('change', loadEwes);
  searchInput.addEventListener('input', drawEwes);
  dateInput.addEventListener('change', () => {
    if (dateInput.value) expectedInput.value = livestockAddDays(dateInput.value, LIVESTOCK_DEFAULT_GESTATION_DAYS);
  });
  ewesBody.addEventListener('click', (event) => {
    const tr = event.target.closest('tr[data-ewe-id]');
    if (!tr) return;
    const id = Number(tr.dataset.eweId);
    if (selected.has(id)) selected.delete(id);
    else selected.add(id);
    drawEwes();
  });
  selectAll.addEventListener('change', () => {
    const query = searchInput.value.trim().toLowerCase();
    ewes
      .filter((a) => !query || a.tag_number.toLowerCase().includes(query) || (a.name || '').toLowerCase().includes(query))
      .forEach((a) => (selectAll.checked ? selected.add(a.id) : selected.delete(a.id)));
    drawEwes();
  });
  livestockMatingDraft = () => ({ batchId: batchSelect.value, eweIds: [...selected] });
  await loadEwes();

  dataFormEl?.querySelector('.form-actions')?.classList.add('hidden');
  dataFormFieldsEl.querySelector('#gr-cancel-btn')?.addEventListener('click', closeDataForm);
}

async function saveLivestockMatingDoc() {
  const { batchId, eweIds } = livestockMatingDraft();
  const ramId = dataFormFieldsEl.querySelector('#doc-field-ram').value;
  if (!batchId) throw new Error('Partiya tanlanishi shart.');
  if (!eweIds.length) throw new Error("Kamida bitta qo'yni tanlang.");
  await apiRequest(`/api/livestock-batches/${batchId}/matings`, {
    method: 'POST',
    body: JSON.stringify({
      eweIds,
      ramId: ramId ? Number(ramId) : null,
      matingDate: dataFormFieldsEl.querySelector('#doc-field-date').value,
      expectedBirthDate: dataFormFieldsEl.querySelector('#doc-field-expected').value,
    }),
  });
}

async function renderLivestockBirthFormFields() {
  if (!dataFormFieldsEl) return;
  const pregnant = await apiRequest('/api/livestock-matings?status=pregnant');
  const today = todayDateInputValue();

  dataFormFieldsEl.innerHTML = html`
    <div class="gr-layout">
      <div class="gr-header-col">
        <div class="gr-header-grid">
          <div class="form-field gr-full-row">
            <label for="doc-field-mating">Qo'y (bo'g'oz)</label>
            <select id="doc-field-mating" required>
              <option value="">Tanlang...</option>
              ${pregnant.map(
                (m) =>
                  html`<option value="${m.id}">${m.ewe_tag} ${m.ewe_name || ''} ← ${m.ram_tag || '?'} · tug'ish ${livestockDateLabel(m.expected_birth_date)}</option>`
              )}
            </select>
          </div>
          <div class="form-field gr-full-row">
            <label for="doc-field-date">Tug'ilgan sana</label>
            <input type="date" id="doc-field-date" value="${today}" required />
          </div>
          <p class="item-meta gr-full-row" id="doc-field-mating-info">${pregnant.length ? '' : "Bo'g'oz qo'y yo'q: avval Qochirish hujjatini kiriting."}</p>
          <p class="item-meta gr-full-row">Onaning narxi ona va qo'zilarga teng bo'linadi. Raqam bo'sh qolsa dastur o'zi beradi.</p>
        </div>
        <div class="gr-actions">
          <button type="submit" class="primary-btn">Saqlash</button>
          <button type="button" class="secondary-btn" id="gr-cancel-btn">Bekor qilish</button>
        </div>
      </div>

      <div class="gr-items-col">
        <div class="gr-items-panel">
          <label>Qo'zilar</label>
          <div class="table-scroll">
            <table class="items-table livestock-lamb-table">
              <thead>
                <tr>
                  <th class="gr-item-index">№</th>
                  <th>Maxsus raqami</th>
                  <th>Nomi</th>
                  <th>Jinsi</th>
                  <th>Vazni, kg</th>
                  <th>Rangi</th>
                  <th>Izoh</th>
                  <th></th>
                </tr>
              </thead>
              <tbody id="doc-field-lambs"></tbody>
            </table>
          </div>
          <button type="button" class="secondary-btn" id="doc-field-lamb-add">+ Qo'zi qo'shish</button>
        </div>
      </div>
    </div>
  `;

  const matingSelect = dataFormFieldsEl.querySelector('#doc-field-mating');
  const infoEl = dataFormFieldsEl.querySelector('#doc-field-mating-info');
  const lambsBody = dataFormFieldsEl.querySelector('#doc-field-lambs');

  function lambRowHtml() {
    return html`<tr>
      <td class="gr-item-index"></td>
      <td><input type="text" data-lamb="tag" placeholder="avtomatik" aria-label="Maxsus raqami" /></td>
      <td><input type="text" data-lamb="name" aria-label="Nomi" /></td>
      <td>
        <select data-lamb="sex" aria-label="Jinsi">
          <option value="qoy">Qo'y</option>
          <option value="qochqor">Qo'chqor</option>
        </select>
      </td>
      <td><input type="text" inputmode="decimal" data-lamb="weight" aria-label="Vazni" /></td>
      <td><input type="text" data-lamb="color" aria-label="Rangi" /></td>
      <td><input type="text" data-lamb="note" aria-label="Izoh" /></td>
      <td><button type="button" class="item-icon-btn danger" data-lamb-remove="1" title="O'chirish" aria-label="O'chirish">${ICONS.trash}</button></td>
    </tr>`;
  }
  function renumber() {
    lambsBody.querySelectorAll('tr').forEach((tr, index) => {
      tr.querySelector('.gr-item-index').textContent = String(index + 1);
    });
  }
  function addLamb() {
    lambsBody.insertAdjacentHTML('beforeend', String(lambRowHtml()));
    renumber();
  }
  addLamb();
  dataFormFieldsEl.querySelector('#doc-field-lamb-add').addEventListener('click', () => {
    addLamb();
    lambsBody.lastElementChild.querySelector('[data-lamb="name"]').focus();
  });
  lambsBody.addEventListener('click', (event) => {
    const button = event.target.closest('[data-lamb-remove]');
    if (!button || lambsBody.children.length === 1) return;
    button.closest('tr').remove();
    renumber();
  });
  matingSelect.addEventListener('change', () => {
    const m = pregnant.find((x) => String(x.id) === matingSelect.value);
    infoEl.textContent = m
      ? `${m.batch_name} · Qo'yilgan: ${livestockDateLabel(m.mating_date)} · Qo'chqor: ${m.ram_tag || '—'}`
      : '';
  });

  dataFormEl?.querySelector('.form-actions')?.classList.add('hidden');
  dataFormFieldsEl.querySelector('#gr-cancel-btn')?.addEventListener('click', closeDataForm);
}

async function saveLivestockBirthDoc() {
  const matingId = dataFormFieldsEl.querySelector('#doc-field-mating').value;
  if (!matingId) throw new Error("Bo'g'oz qo'yni tanlang.");
  const lambs = [...dataFormFieldsEl.querySelectorAll('#doc-field-lambs tr')].map((tr) => {
    const value = (key) => tr.querySelector(`[data-lamb="${key}"]`).value.trim();
    return {
      tagNumber: value('tag'),
      name: value('name'),
      sex: value('sex'),
      weight: value('weight').replace(',', '.') || null,
      color: value('color'),
      note: value('note'),
    };
  });
  await apiRequest(`/api/livestock-matings/${matingId}/birth`, {
    method: 'PUT',
    body: JSON.stringify({ birthDate: dataFormFieldsEl.querySelector('#doc-field-date').value, lambs }),
  });
}

function renderLivestockMatingRow(row) {
  const dateText =
    row.status === 'born'
      ? `Tug'ilgan: ${livestockDateLabel(row.birth_date)}`
      : `Taxminiy tug'ish: ${livestockDateLabel(row.expected_birth_date)}`;
  const li = document.createElement('li');
  li.innerHTML = html`
    <div class="item-main">
      <span class="item-lead-icon" aria-hidden="true">${ICONS.usersRound}</span>
      <div class="item-info">
        <span class="item-title">
          <span class="doc-type-badge">${LIVESTOCK_MATING_STATUS_LABELS[row.status]}</span>
          ${row.ewe_tag} ${row.ewe_name || ''} ← ${row.ram_tag || "qo'chqor o'chirilgan"}
        </span>
        <span class="item-meta">${[row.batch_name, `Qo'yilgan: ${livestockDateLabel(row.mating_date)}`, dateText].join(' · ')}</span>
      </div>
    </div>
    ${rowActionsHtml('doc-action', row._key, {
      allowEdit: false,
      allowDelete: canDo('delete'),
      extraHtml:
        row.status === 'pregnant' && canDo('edit')
          ? String(html`<button type="button" class="secondary-btn small-btn" data-doc-action="fail" data-id="${row._key}">Bo'g'oz bo'lmadi</button>`)
          : '',
    })}
  `;
  return li;
}

function renderLivestockBirthRow(row) {
  const lambs = row.lambs
    .map((l) =>
      [l.tag_number, `(${LIVESTOCK_SEX_LABELS[l.sex]}${l.birth_weight ? `, ${Number(l.birth_weight)} kg` : ''})`, l.died_at ? 'nobud' : '']
        .filter(Boolean)
        .join(' ')
    )
    .join(', ');
  const li = document.createElement('li');
  li.innerHTML = html`
    <div class="item-main">
      <span class="item-lead-icon" aria-hidden="true">${ICONS.usersRound}</span>
      <div class="item-info">
        <span class="item-title">${row.ewe_tag} ${row.ewe_name || ''} · ${row.lambs.length} ta qo'zi</span>
        <span class="item-meta">${[row.batch_name, `Tug'ilgan: ${livestockDateLabel(row.birth_date)}`, `Ota: ${row.ram_tag || '—'}`].join(' · ')}</span>
        <span class="item-meta">${lambs}</span>
      </div>
    </div>
    ${docRowActionsHtml(row._key, { allowEdit: false })}
  `;
  return li;
}

function collectLivestockReceiptPayload() {
  const batchId = dataFormFieldsEl.querySelector('#doc-field-batch').value;
  const supplierId = dataFormFieldsEl.querySelector('#doc-field-supplier').value;
  const note = dataFormFieldsEl.querySelector('#doc-field-note').value.trim();
  return {
    transactionDate: dataFormFieldsEl.querySelector('#doc-field-date').value,
    livestockBatchId: batchId ? Number(batchId) : null,
    supplierId: supplierId ? Number(supplierId) : null,
    exchangeRate: Number.isFinite(receiptBaseRate) && receiptBaseRate > 0 ? receiptBaseRate : null,
    lines: receiptLines
      .filter((l) => l.animalId)
      .map((l) => ({ animalId: Number(l.animalId), price: Number(parseAmountInputValue(l.price)) || 0 })),
    keepLegacy: !!receiptLegacy,
    note: note || null,
    invoiceNumber: pendingInvoiceNumber,
  };
}

function renderLivestockReceiptRow(row) {
  const metaParts = [
    row.invoice_number ? `№${row.invoice_number}` : null,
    row.batch_name,
    row.warehouse_name,
    row.supplier_name,
    dateFormatter.format(new Date(row.transaction_date)),
  ].filter(Boolean);
  const tags = row.lines.map((l) => l.tag_number);
  const li = document.createElement('li');
  li.innerHTML = html`
    <div class="item-main">
      <span class="item-lead-icon" aria-hidden="true">${ICONS.usersRound}</span>
      <div class="item-info">
        <span class="item-title">
          ${row.legacy_head_count > 0 ? html`<span class="doc-type-badge">Eski partiya</span>` : ''}
          ${row.head_count} bosh · ${amountFormatter.format(row.total_amount)} ${row.currency_name}${baseAmountSuffix(
            row.total_amount_base,
            row.base_currency_name,
            row.currency_id,
            row.base_currency_id
          )}
        </span>
        <span class="item-meta">${metaParts.join(' · ')}</span>
        ${tags.length || row.legacy_head_count > 0
          ? html`<span class="item-meta">${[
              tags.join(', '),
              row.legacy_head_count > 0 ? `${row.legacy_head_count} bosh raqamsiz` : null,
            ]
              .filter(Boolean)
              .join(' · ')}</span>`
          : ''}
      </div>
    </div>
    ${docRowActionsHtml(row._key)}
  `;
  return li;
}

const LIVESTOCK_SEX_LABELS = { qoy: "Qo'y", qochqor: "Qo'chqor" };
const LIVESTOCK_MATING_STATUS_LABELS = { pregnant: "Bo'g'oz", born: "Tug'di", failed: 'Bekor qilingan' };
const LIVESTOCK_DEFAULT_GESTATION_DAYS = 150;

function livestockAddDays(dateValue, days) {
  const date = new Date(`${dateValue}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function livestockDateLabel(dateValue) {
  return dateValue ? dateValue.split('-').reverse().join('.') : '';
}

function livestockAnimalStatusLabel(animal) {
  if (animal.died_at) return ['Nobud', livestockDateLabel(animal.died_at), animal.death_note].filter(Boolean).join(' · ');
  if (animal.livestock_sale_id) return `Sotilgan${animal.sale_invoice_number ? ` (№${animal.sale_invoice_number})` : ''}`;
  const parts = [];
  if (animal.is_pregnant) parts.push("Bo'g'oz");
  if (animal.on_pasture) {
    parts.push(['Yaylovda', livestockDateLabel(animal.pasture_released_at), animal.pasture_name, animal.herder_name].filter(Boolean).join(' · '));
  }
  return parts.join(' · ') || 'Yaylovda emas';
}

function livestockAnimalCostLabel(animal) {
  const cost = Number(animal.total_cost);
  const parts = [`Tannarx: ${amountFormatter.format(cost)}`];
  if (animal.livestock_sale_id && animal.sale_price !== null) {
    parts.push(`Sotuv: ${amountFormatter.format(animal.sale_price)}`, `Foyda: ${amountFormatter.format(Number(animal.sale_price) - cost)}`);
  }
  if (animal.died_at) parts.push(`Zarar: ${amountFormatter.format(cost)}`);
  return parts.join(' · ');
}

const livestockAnimalGone = (animal) => !!(animal.livestock_sale_id || animal.died_at);

// Partiyani tahrirlash oynasidagi panel: yaylovga chiqarish va nobud
// bo'lish; qochirish va tug'ishlar faqat ko'rsatiladi (ular Hujjatlar >
// Chorvachilik > Qochirish / Tug'ish hujjatlarida, hayvon qo'shish va narx -
// Hayvon kirimida). Har bir amal o'zi serverga yoziladi, ya'ni oynaning "Saqlash"
// tugmasini kutmaydi.
async function renderLivestockAnimalsPanel(row) {
  const panel = document.createElement('div');
  panel.className = 'livestock-panel';
  const today = todayDateInputValue();
  const isYaylov = row.batch_type === 'yaylov';
  panel.innerHTML = html`
    <h3 class="livestock-panel-title">Hayvonlar</h3>
    <p class="item-meta" data-role="stats"></p>
    <p class="form-error" data-role="error"></p>
    <p class="item-meta livestock-warning" data-role="cost-warning"></p>
    <div class="form-field"><label for="animal-search">Qidirish</label><input type="text" id="animal-search" placeholder="Raqam yoki nom bo'yicha" /></div>
    <label class="livestock-select-all"><input type="checkbox" data-role="select-all" /> Barchasini tanlash</label>
    <ul class="livestock-list" data-role="animals"></ul>
    <h4 class="livestock-subtitle" data-role="lambs-title">Qo'zilar</h4>
    <ul class="livestock-list" data-role="lambs"></ul>
    <p class="item-meta" data-role="selected"></p>
    <div class="${isYaylov ? '' : 'hidden'}">
      <div class="form-row">
        <div class="form-field"><label for="pasture-date">Chiqarilgan sana</label><input type="date" id="pasture-date" value="${today}" /></div>
        <div class="form-field"><label for="pasture-name">Yaylov</label><input type="text" id="pasture-name" /></div>
        <div class="form-field"><label for="pasture-herder">Cho'pon</label><input type="text" id="pasture-herder" /></div>
      </div>
      <div class="livestock-actions">
        <button type="button" class="secondary-btn" data-action="pasture-on">Yaylovga chiqarish</button>
        <button type="button" class="secondary-btn" data-action="pasture-off">Yaylovdan qaytarish</button>
      </div>
    </div>
    <h3 class="livestock-panel-title">Nobud bo'lish</h3>
    <div class="form-row">
      <div class="form-field"><label for="death-date">Sana</label><input type="date" id="death-date" value="${today}" /></div>
      <div class="form-field"><label for="death-note">Sababi</label><input type="text" id="death-note" /></div>
    </div>
    <button type="button" class="secondary-btn danger-outline" data-action="death">Tanlanganlar nobud bo'ldi</button>
    <h3 class="livestock-panel-title">Qochirish va tug'ishlar</h3>
    <p class="item-meta">Yangi qochirish va tug'ish: Hujjatlar &gt; Chorvachilik &gt; Qochirish / Tug'ish.</p>
    <ul class="livestock-list" data-role="matings"></ul>
  `;
  dataFormFieldsEl.appendChild(panel);

  const errorEl = panel.querySelector('[data-role="error"]');
  const statsEl = panel.querySelector('[data-role="stats"]');
  const animalsEl = panel.querySelector('[data-role="animals"]');
  const lambsEl = panel.querySelector('[data-role="lambs"]');
  const lambsTitleEl = panel.querySelector('[data-role="lambs-title"]');
  const matingsEl = panel.querySelector('[data-role="matings"]');
  const selectedEl = panel.querySelector('[data-role="selected"]');
  const selectAllEl = panel.querySelector('[data-role="select-all"]');
  const searchEl = panel.querySelector('#animal-search');
  const batchUrl = `/api/livestock-batches/${row.id}`;
  const selected = new Set();
  let animals = [];

  function visibleAnimals() {
    const query = searchEl.value.trim().toLowerCase();
    return animals.filter(
      (a) => !query || a.tag_number.toLowerCase().includes(query) || (a.name || '').toLowerCase().includes(query)
    );
  }

  function drawSelected() {
    selectedEl.textContent = selected.size ? `${selected.size} ta tanlandi` : '';
    const selectable = visibleAnimals().filter((a) => !livestockAnimalGone(a));
    selectAllEl.checked = selectable.length > 0 && selectable.every((a) => selected.has(a.id));
  }

  function animalRowHtml(a) {
    const parents = a.is_lamb ? [`Ona: ${a.mother_tag || '—'}`, a.father_tag ? `Ota: ${a.father_tag}` : null] : [];
    const birth = a.is_lamb
      ? [`Tug'ilgan: ${livestockDateLabel(a.birth_date)}`, a.birth_weight ? `${Number(a.birth_weight)} kg` : null]
      : [];
    return html`
      <li class="${a.died_at ? 'livestock-dead' : ''}">
        <label class="livestock-animal-row">
          <input type="checkbox" data-animal-id="${a.id}" ${livestockAnimalGone(a) ? 'disabled' : ''} ${selected.has(a.id) ? 'checked' : ''} />
          <span class="livestock-animal-info">
            <span><strong>${a.tag_number}</strong> ${a.name || ''}</span>
            <span class="item-meta">${[LIVESTOCK_SEX_LABELS[a.sex], a.breed, a.color, ...parents, ...birth, livestockAnimalStatusLabel(a)]
              .filter(Boolean)
              .join(' · ')}</span>
            ${a.note ? html`<span class="item-meta">${a.note}</span>` : ''}
          </span>
          <span class="item-meta livestock-animal-cost">
            ${livestockAnimalCostLabel(a)}
            ${a.died_at ? html`<button type="button" class="livestock-link" data-undeath="${a.id}">Qaytarish</button>` : ''}
          </span>
        </label>
      </li>
    `;
  }

  function drawAnimals() {
    const rows = visibleAnimals();
    const adults = rows.filter((a) => !a.is_lamb);
    const lambs = rows.filter((a) => a.is_lamb);
    animalsEl.innerHTML = adults.length
      ? html`${adults.map(animalRowHtml)}`
      : html`<li class="item-meta">${animals.length ? 'Topilmadi' : 'Hali hayvon kirim qilinmagan'}</li>`;
    lambsEl.innerHTML = html`${lambs.map(animalRowHtml)}`;
    const hasLambs = animals.some((a) => a.is_lamb);
    lambsTitleEl.classList.toggle('hidden', !hasLambs);
    lambsEl.classList.toggle('hidden', !hasLambs);
    drawSelected();
  }

  function drawMatings(matings) {
    matingsEl.innerHTML = html`${matings.map((m) => {
      const lambs = (m.lambs || [])
        .map((l) =>
          [l.tag_number, `(${LIVESTOCK_SEX_LABELS[l.sex]}${l.birth_weight ? `, ${Number(l.birth_weight)} kg` : ''})`, l.died_at ? 'nobud' : '']
            .filter(Boolean)
            .join(' ')
        )
        .join(', ');
      const dateText =
        m.status === 'born'
          ? `Tug'ilgan: ${livestockDateLabel(m.birth_date)}`
          : `Taxminiy: ${livestockDateLabel(m.expected_birth_date)}`;
      return html`
        <li class="livestock-mating">
          <div>
            <strong>${m.ewe_tag}</strong> ← ${m.ram_tag || "qo'chqor o'chirilgan"}
            <span class="item-meta">${LIVESTOCK_MATING_STATUS_LABELS[m.status]} · Qo'yilgan: ${livestockDateLabel(m.mating_date)} · ${dateText}</span>
            ${lambs ? html`<span class="item-meta">Qo'zilar: ${lambs}</span>` : ''}
          </div>
        </li>
      `;
    })}`;
  }

  async function reload() {
    const [animalRows, matings] = await Promise.all([apiRequest(`${batchUrl}/animals`), apiRequest(`${batchUrl}/matings`)]);
    animals = animalRows;
    const active = new Set(animals.filter((a) => !livestockAnimalGone(a)).map((a) => a.id));
    [...selected].forEach((id) => active.has(id) || selected.delete(id));
    const alive = animals.filter((a) => !livestockAnimalGone(a));
    const sold = animals.filter((a) => a.livestock_sale_id).length;
    const dead = animals.filter((a) => a.died_at).length;
    statsEl.textContent = [
      `Bosh: ${alive.length}`,
      `Yaylovda: ${alive.filter((a) => a.on_pasture).length}`,
      `Bo'g'oz: ${alive.filter((a) => a.is_pregnant).length}`,
      `Qo'zilar: ${alive.filter((a) => a.is_lamb).length}`,
      `Sotilgan: ${sold}`,
      dead ? `Nobud: ${dead}` : null,
    ]
      .filter(Boolean)
      .join(' · ');
    const unnumbered = row.head_count - animals.length;
    panel.querySelector('[data-role="cost-warning"]').textContent =
      unnumbered > 0
        ? `Diqqat: ${unnumbered} bosh eski partiyadan raqamsiz qolgan. Hayvon kirimi hujjatida hayvonlarni tanlab narx yozing, shungacha tannarx partiya bo'yicha hisoblanadi.`
        : '';
    drawAnimals();
    drawMatings(matings);
  }

  async function run(action) {
    errorEl.textContent = '';
    try {
      await action();
      await reload();
    } catch (error) {
      errorEl.textContent = error.message;
    }
  }

  const send = (url, method, body) => apiRequest(url, { method, body: body ? JSON.stringify(body) : undefined });

  searchEl.addEventListener('input', drawAnimals);
  selectAllEl.addEventListener('change', () => {
    visibleAnimals()
      .filter((a) => !livestockAnimalGone(a))
      .forEach((a) => (selectAllEl.checked ? selected.add(a.id) : selected.delete(a.id)));
    drawAnimals();
  });
  panel.addEventListener('change', (event) => {
    const id = Number(event.target.dataset.animalId);
    if (!id) return;
    if (event.target.checked) selected.add(id);
    else selected.delete(id);
    drawSelected();
  });

  panel.addEventListener('click', async (event) => {
    const target = event.target.closest('button');
    if (!target) return;
    const { action, undeath } = target.dataset;
    if (action === 'pasture-on') {
      run(() =>
        send(`${batchUrl}/animals/pasture`, 'PUT', {
          animalIds: [...selected],
          onPasture: true,
          releaseDate: panel.querySelector('#pasture-date').value,
          pastureName: panel.querySelector('#pasture-name').value,
          herderName: panel.querySelector('#pasture-herder').value,
        })
      );
    } else if (action === 'pasture-off') {
      run(() => send(`${batchUrl}/animals/pasture`, 'PUT', { animalIds: [...selected], onPasture: false }));
    } else if (action === 'death') {
      if (!selected.size) {
        errorEl.textContent = 'Avval hayvonni tanlang.';
        return;
      }
      if (!(await showConfirm(`${selected.size} ta hayvon nobud bo'ldi deb belgilansinmi? Tannarxi zarar bo'lib yoziladi.`))) return;
      run(() =>
        send(`${batchUrl}/animals/death`, 'PUT', {
          animalIds: [...selected],
          diedAt: panel.querySelector('#death-date').value,
          note: panel.querySelector('#death-note').value,
        })
      );
    } else if (undeath) {
      event.preventDefault();
      run(() => send(`${batchUrl}/animals/${undeath}/death`, 'DELETE'));
    }
  });

  await run(async () => {});
}

async function loadActiveBatchCheckboxes(container, regionId, selectedIds) {
  if (!regionId) {
    container.innerHTML = '<div class="item-meta">Avval Hududni tanlang</div>';
    return;
  }
  const batches = await apiRequest(`/api/livestock-batches?regionId=${regionId}&status=active`);
  if (!batches.length) {
    container.innerHTML = '<div class="item-meta">Bu Hududda aktiv partiya yo\'q</div>';
    return;
  }
  container.innerHTML = batches
    .map(
      (b) =>
        html`<label style="display:flex;align-items:center;gap:6px;margin-bottom:4px;">
          <input type="checkbox" value="${b.id}" ${selectedIds?.includes(b.id) ? 'checked' : ''} />
          ${b.animal_name} (${b.remaining_head_count} bosh, ${b.warehouse_name})
        </label>`
    )
    .join('');
}

function collectSelectedBatchIds(container) {
  return Array.from(container.querySelectorAll('input[type="checkbox"]:checked')).map((el) => Number(el.value));
}

// Har bir tanlangan partiyaga qancha summa tekkanini oldindan (saqlashdan
// oldin) ko'rsatish uchun - backenddagi computeSplitAllocations bilan bir xil
// mantiq (teng yoki bosh soniga proporsional, oxirgi partiyaga qoldiq qo'shiladi).
function computeLivestockSplitPreview(totalAmount, batches, splitMethod) {
  const amount = Number(totalAmount);
  if (!amount || amount <= 0 || !batches.length) return [];
  const weights = splitMethod === 'per_head' ? batches.map((b) => Number(b.remaining_head_count)) : batches.map(() => 1);
  const weightSum = weights.reduce((s, w) => s + w, 0);
  if (!weightSum) return [];
  const allocations = batches.map((b, i) => Math.round((amount * weights[i]) / weightSum));
  const allocatedSum = allocations.reduce((s, a) => s + a, 0);
  const remainder = Math.round(amount - allocatedSum);
  if (remainder !== 0 && allocations.length) allocations[allocations.length - 1] += remainder;
  return batches.map((b, i) => ({ batch: b, amount: allocations[i] }));
}

async function renderLivestockExpenseFormFields(row) {
  if (!dataFormFieldsEl) return;
  const [cashRegisters, regions, { expenseTypes, expenseNames }, companies, branches] = await Promise.all([
    apiRequest('/api/my/cash-registers'),
    apiRequest('/api/regions'),
    ensureExpenseLookups(),
    apiRequest('/api/companies'),
    apiRequest('/api/branches'),
  ]);
  const today = todayDateInputValue();

  // Hayvon kirimi bilan bir xil qolip: chapda xarajat, o'ngda partiyalar
  // jadvali (belgilanganlariga summa taqsimlanadi).
  dataFormFieldsEl.innerHTML = html`
    <div class="gr-layout">
      <div class="gr-header-col">
        <div class="gr-header-grid">
          ${
            currentDocInvoiceNumber(row)
              ? html`<div class="form-field">
                  <label for="doc-field-invoice">Faktura raqami</label>
                  <input type="text" id="doc-field-invoice" value="№${currentDocInvoiceNumber(row)}" disabled />
                </div>`
              : ''
          }
          <div class="form-field">
            <label for="doc-field-date">Sana</label>
            <input type="date" id="doc-field-date" required />
          </div>
          ${orgCascadeCompanyBranchHtml('doc-field')}
          <div class="form-field gr-full-row">
            <label for="doc-field-region">Hudud</label>
            <select id="doc-field-region" required disabled><option value="">Avval filialni tanlang</option></select>
          </div>
          <div class="form-field gr-full-row">
            <label for="doc-field-cash">Kassa</label>
            <select id="doc-field-cash" required>
              <option value="">Tanlang...</option>
              ${passiveOptions(cashRegisters, row?.cash_register_id).map((c) => html`<option value="${c.id}">${c.name}</option>`)}
            </select>
          </div>
          <div class="form-field gr-full-row">
            <label for="doc-field-expense-type">Xarajat turi</label>
            <select id="doc-field-expense-type" required><option value="">Tanlang...</option></select>
          </div>
          <div class="form-field gr-full-row">
            <label for="doc-field-expense-name">Xarajat nomi</label>
            <select id="doc-field-expense-name"><option value="">Tanlanmagan</option></select>
          </div>
          <div class="form-field gr-full-row">
            <label for="doc-field-amount">Summa</label>
            <input type="text" inputmode="decimal" id="doc-field-amount" required />
          </div>
          <div class="form-field gr-full-row">
            <label for="doc-field-split-method">Taqsimlash usuli</label>
            <select id="doc-field-split-method" required>
              <option value="equal">Partiya soniga teng</option>
              <option value="per_head">Bosh soniga proporsional</option>
            </select>
          </div>
          <div class="form-field gr-full-row">
            <label for="doc-field-note">Izoh</label>
            <input type="text" id="doc-field-note" />
          </div>
        </div>
        <div class="gr-actions">
          <button type="submit" class="primary-btn">Saqlash</button>
          <button type="button" class="secondary-btn" id="gr-cancel-btn">Bekor qilish</button>
        </div>
      </div>

      <div class="gr-items-col">
        <div class="gr-items-panel">
          <label>Aktiv partiyalar</label>
          <p class="item-meta" id="doc-field-batches-hint"></p>
          <div class="table-scroll">
            <table class="items-table livestock-batch-pick-table">
              <thead>
                <tr>
                  <th class="lb-pick-check"><input type="checkbox" id="doc-field-batches-all" aria-label="Barchasini tanlash" /></th>
                  <th>Partiya</th>
                  <th>Ombor</th>
                  <th>Bosh soni</th>
                  <th>Ulushi</th>
                </tr>
              </thead>
              <tbody id="doc-field-batches"></tbody>
              <tfoot>
                <tr>
                  <th></th>
                  <th colspan="2" id="doc-field-batches-selected"></th>
                  <th id="doc-field-batches-heads"></th>
                  <th id="doc-field-batches-total"></th>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>
    </div>
  `;

  dataFormFieldsEl.querySelector('#doc-field-date').value = row ? row.transaction_date.slice(0, 10) : today;
  if (row) dataFormFieldsEl.querySelector('#doc-field-cash').value = String(row.cash_register_id);
  const regionSelect = dataFormFieldsEl.querySelector('#doc-field-region');
  const branchSelect = dataFormFieldsEl.querySelector('#doc-field-branch');
  const expenseTypeSelect = dataFormFieldsEl.querySelector('#doc-field-expense-type');
  const expenseNameSelect = dataFormFieldsEl.querySelector('#doc-field-expense-name');
  const amountInput = dataFormFieldsEl.querySelector('#doc-field-amount');
  const splitMethodSelect = dataFormFieldsEl.querySelector('#doc-field-split-method');
  const batchesBody = dataFormFieldsEl.querySelector('#doc-field-batches');
  const selectAllEl = dataFormFieldsEl.querySelector('#doc-field-batches-all');
  const hintEl = dataFormFieldsEl.querySelector('#doc-field-batches-hint');
  wireOrgCascade({
    container: dataFormFieldsEl,
    idPrefix: 'doc-field',
    companies,
    branches,
    regions,
    selectedRegionId: row ? row.region_id : null,
  });

  function renderExpenseTypeOptions(preserveId) {
    const branchRow = branchSelect.value ? branches.find((b) => String(b.id) === String(branchSelect.value)) : null;
    const directionId = branchRow?.direction_id || null;
    const filteredTypes = filterByDirection(expenseTypes, directionId);
    expenseTypeSelect.innerHTML =
      '<option value="">Tanlang...</option>' + filteredTypes.map((t) => html`<option value="${t.id}">${t.name}</option>`).join('');
    if (preserveId && filteredTypes.some((t) => String(t.id) === String(preserveId))) {
      expenseTypeSelect.value = String(preserveId);
    } else {
      expenseTypeSelect.value = '';
      populateExpenseNameSelect(expenseNameSelect, expenseNames, '', null);
    }
  }
  branchSelect.addEventListener('change', () => renderExpenseTypeOptions(null));
  expenseTypeSelect.addEventListener('change', () => {
    populateExpenseNameSelect(expenseNameSelect, expenseNames, expenseTypeSelect.value, null);
    if (expenseTypeSelect.value) expenseNameSelect.appendChild(buildInlineCreateOption());
  });
  renderExpenseTypeOptions(row ? row.expense_type_id : null);
  populateExpenseNameSelect(expenseNameSelect, expenseNames, row ? row.expense_type_id : '', row ? row.expense_name_id : null);
  attachCreateNewOption(expenseTypeSelect, 'expense-types', (created) => expenseTypes.push({ id: created.id, name: created.name }));
  attachCreateNewOption(
    expenseNameSelect,
    'expense-names',
    (created) => expenseNames.push({ id: created.id, name: created.name, parent_id: Number(expenseTypeSelect.value) || null }),
    () => (expenseTypeSelect.value ? { parent_id: Number(expenseTypeSelect.value) } : null)
  );

  let activeBatches = [];
  const checkedIds = () => new Set(collectSelectedBatchIds(batchesBody));

  // Ulush faqat belgilangan partiyalarga hisoblanadi - serverdagi
  // computeSplitAllocations bilan bir xil.
  function renderSplitPreview() {
    const checked = checkedIds();
    const chosen = activeBatches.filter((b) => checked.has(b.id));
    const preview = computeLivestockSplitPreview(parseAmountInputValue(amountInput.value), chosen, splitMethodSelect.value);
    const shareById = new Map(preview.map((p) => [p.batch.id, p.amount]));
    batchesBody.querySelectorAll('tr[data-batch-id]').forEach((tr) => {
      const id = Number(tr.dataset.batchId);
      tr.classList.toggle('lb-pick-selected', checked.has(id));
      tr.querySelector('.lb-pick-share').textContent = shareById.has(id) ? amountFormatter.format(shareById.get(id)) : '';
    });
    dataFormFieldsEl.querySelector('#doc-field-batches-selected').textContent = activeBatches.length
      ? `${chosen.length} / ${activeBatches.length} ta partiya tanlandi`
      : '';
    dataFormFieldsEl.querySelector('#doc-field-batches-heads').textContent = chosen.length
      ? `${chosen.reduce((sum, b) => sum + Number(b.remaining_head_count), 0)} bosh`
      : '';
    dataFormFieldsEl.querySelector('#doc-field-batches-total').textContent = preview.length
      ? amountFormatter.format(preview.reduce((sum, p) => sum + p.amount, 0))
      : '';
    selectAllEl.checked = activeBatches.length > 0 && chosen.length === activeBatches.length;
  }

  async function reloadBatches(preserveIds) {
    activeBatches = regionSelect.value ? await apiRequest(`/api/livestock-batches?regionId=${regionSelect.value}&status=active`) : [];
    hintEl.textContent = !regionSelect.value
      ? 'Avval Hududni tanlang'
      : !activeBatches.length
      ? "Bu Hududda aktiv partiya yo'q"
      : '';
    hintEl.classList.toggle('hidden', !hintEl.textContent);
    batchesBody.innerHTML = html`${activeBatches.map(
      (b) => html`<tr data-batch-id="${b.id}">
        <td class="lb-pick-check"><input type="checkbox" value="${b.id}" ${preserveIds.includes(b.id) ? 'checked' : ''} aria-label="${b.animal_name}" /></td>
        <td>${b.animal_name}</td>
        <td>${b.warehouse_name}</td>
        <td>${b.remaining_head_count}</td>
        <td class="lb-pick-share"></td>
      </tr>`
    )}`;
    renderSplitPreview();
  }

  const selectedBatchIds = row ? (row.allocations || []).map((a) => a.batchId) : [];
  await reloadBatches(selectedBatchIds);
  regionSelect.addEventListener('change', () => reloadBatches([]));
  batchesBody.addEventListener('change', renderSplitPreview);
  // Qatorning istalgan joyini bosish ham belgilaydi.
  batchesBody.addEventListener('click', (event) => {
    if (event.target.matches('input')) return;
    const checkbox = event.target.closest('tr')?.querySelector('input[type="checkbox"]');
    if (!checkbox) return;
    checkbox.checked = !checkbox.checked;
    renderSplitPreview();
  });
  selectAllEl.addEventListener('change', () => {
    batchesBody.querySelectorAll('input[type="checkbox"]').forEach((cb) => (cb.checked = selectAllEl.checked));
    renderSplitPreview();
  });
  amountInput.addEventListener('input', renderSplitPreview);
  splitMethodSelect.addEventListener('change', renderSplitPreview);

  if (row) splitMethodSelect.value = row.split_method;
  setupAmountInput(amountInput, row ? row.total_amount : '');
  dataFormFieldsEl.querySelector('#doc-field-note').value = row ? row.note || '' : '';
  renderSplitPreview();

  dataFormEl?.querySelector('.form-actions')?.classList.add('hidden');
  dataFormFieldsEl.querySelector('#gr-cancel-btn')?.addEventListener('click', closeDataForm);
}

function collectLivestockExpensePayload() {
  const regionId = dataFormFieldsEl.querySelector('#doc-field-region').value;
  const cashRegisterId = dataFormFieldsEl.querySelector('#doc-field-cash').value;
  const expenseTypeId = dataFormFieldsEl.querySelector('#doc-field-expense-type').value;
  const expenseNameId = dataFormFieldsEl.querySelector('#doc-field-expense-name').value;
  const totalAmount = parseAmountInputValue(dataFormFieldsEl.querySelector('#doc-field-amount').value);
  const splitMethod = dataFormFieldsEl.querySelector('#doc-field-split-method').value;
  const note = dataFormFieldsEl.querySelector('#doc-field-note').value.trim();
  const batchIds = collectSelectedBatchIds(dataFormFieldsEl.querySelector('#doc-field-batches'));

  return {
    transactionDate: dataFormFieldsEl.querySelector('#doc-field-date').value,
    regionId: regionId ? Number(regionId) : null,
    cashRegisterId: cashRegisterId ? Number(cashRegisterId) : null,
    expenseTypeId: expenseTypeId ? Number(expenseTypeId) : null,
    expenseNameId: expenseNameId ? Number(expenseNameId) : null,
    totalAmount: totalAmount ? Number(totalAmount) : null,
    splitMethod,
    batchIds,
    note: note || null,
    invoiceNumber: pendingInvoiceNumber,
  };
}

function renderLivestockExpenseRow(row) {
  const metaParts = [
    row.invoice_number ? `№${row.invoice_number}` : null,
    row.region_name,
    row.cash_register_name,
    LIVESTOCK_SPLIT_METHOD_LABELS[row.split_method],
    `${(row.allocations || []).length} partiya`,
    dateFormatter.format(new Date(row.transaction_date)),
  ].filter(Boolean);
  const li = document.createElement('li');
  li.innerHTML = html`
    <div class="item-main">
      <span class="item-lead-icon chiqim" aria-hidden="true">${ICONS.chiqim}</span>
      <div class="item-info">
        <span class="item-title">${row.expense_type_name}${row.expense_name_name ? ' / ' + row.expense_name_name : ''} · ${amountFormatter.format(row.total_amount)} ${row.note ? '· ' + row.note : ''}</span>
        <span class="item-meta">${metaParts.join(' · ')}</span>
      </div>
    </div>
    ${docRowActionsHtml(row._key)}
  `;
  return li;
}

async function renderLivestockProductExpenseFormFields(row) {
  if (!dataFormFieldsEl) return;
  const [regions, warehouses, products, companies, branches] = await Promise.all([
    apiRequest('/api/regions'),
    apiRequest('/api/warehouses'),
    apiRequest('/api/products'),
    apiRequest('/api/companies'),
    apiRequest('/api/branches'),
  ]);
  const tovarWarehouses = warehouses.filter((w) => w.warehouse_type === 'tovar');
  const today = todayDateInputValue();

  dataFormFieldsEl.innerHTML = html`
    <div class="form-row">
      ${
        currentDocInvoiceNumber(row)
          ? html`<div class="form-field"><label for="doc-field-invoice">Faktura raqami</label><input type="text" id="doc-field-invoice" value="№${currentDocInvoiceNumber(row)}" disabled /></div>`
          : ''
      }
      <div class="form-field"><label for="doc-field-date">Sana</label><input type="date" id="doc-field-date" required /></div>
      ${orgCascadeCompanyBranchHtml('doc-field')}
      <div class="form-field"><label for="doc-field-region">Hudud</label>
        <select id="doc-field-region" required disabled><option value="">Avval filialni tanlang</option></select>
      </div>
    </div>
    <div class="form-row">
      <div class="form-field"><label for="doc-field-warehouse">Tovar ombori</label>
        <select id="doc-field-warehouse" required><option value="">Avval Hududni tanlang</option></select>
      </div>
      <div class="form-field"><label for="doc-field-product">Mahsulot</label>
        <select id="doc-field-product" required><option value="">Tanlang...</option>${passiveOptions(products, row?.product_id).map((p) => html`<option value="${p.id}">${p.name}</option>`)}</select>
      </div>
    </div>
    <div class="form-row">
      <div class="form-field"><label for="doc-field-quantity">Miqdor</label><input type="text" inputmode="decimal" id="doc-field-quantity" required /></div>
      <div class="form-field"><label for="doc-field-split-method">Taqsimlash usuli</label>
        <select id="doc-field-split-method" required>
          <option value="equal">Partiya soniga teng</option>
          <option value="per_head">Bosh soniga proporsional</option>
        </select>
      </div>
    </div>
    <div class="form-field"><label>Aktiv partiyalar</label><div id="doc-field-batches"></div></div>
    <div class="form-field"><label for="doc-field-note">Izoh</label><input type="text" id="doc-field-note" /></div>
  `;

  dataFormFieldsEl.querySelector('#doc-field-date').value = row ? row.transaction_date.slice(0, 10) : today;
  const regionSelect = dataFormFieldsEl.querySelector('#doc-field-region');
  const warehouseSelect = dataFormFieldsEl.querySelector('#doc-field-warehouse');
  const batchesContainer = dataFormFieldsEl.querySelector('#doc-field-batches');
  wireOrgCascade({
    container: dataFormFieldsEl,
    idPrefix: 'doc-field',
    companies,
    branches,
    regions,
    selectedRegionId: row ? row.region_id : null,
  });
  populateCascadingSelect(warehouseSelect, tovarWarehouses, regionSelect.value, row?.warehouse_id, 'Avval Hududni tanlang');
  const selectedBatchIds = row ? (row.allocations || []).map((a) => a.batchId) : [];
  await loadActiveBatchCheckboxes(batchesContainer, regionSelect.value, selectedBatchIds);
  regionSelect.addEventListener('change', () => {
    populateCascadingSelect(warehouseSelect, tovarWarehouses, regionSelect.value, null, 'Avval Hududni tanlang');
    loadActiveBatchCheckboxes(batchesContainer, regionSelect.value, []);
  });

  if (row && row.product_id) dataFormFieldsEl.querySelector('#doc-field-product').value = String(row.product_id);
  if (row) dataFormFieldsEl.querySelector('#doc-field-split-method').value = row.split_method;
  dataFormFieldsEl.querySelector('#doc-field-quantity').value = row ? row.quantity : '';
  dataFormFieldsEl.querySelector('#doc-field-note').value = row ? row.note || '' : '';
}

function collectLivestockProductExpensePayload() {
  const regionId = dataFormFieldsEl.querySelector('#doc-field-region').value;
  const warehouseId = dataFormFieldsEl.querySelector('#doc-field-warehouse').value;
  const productId = dataFormFieldsEl.querySelector('#doc-field-product').value;
  const quantity = dataFormFieldsEl.querySelector('#doc-field-quantity').value;
  const splitMethod = dataFormFieldsEl.querySelector('#doc-field-split-method').value;
  const note = dataFormFieldsEl.querySelector('#doc-field-note').value.trim();
  const batchIds = collectSelectedBatchIds(dataFormFieldsEl.querySelector('#doc-field-batches'));

  return {
    transactionDate: dataFormFieldsEl.querySelector('#doc-field-date').value,
    regionId: regionId ? Number(regionId) : null,
    warehouseId: warehouseId ? Number(warehouseId) : null,
    productId: productId ? Number(productId) : null,
    quantity: quantity ? Number(quantity) : null,
    splitMethod,
    batchIds,
    note: note || null,
    invoiceNumber: pendingInvoiceNumber,
  };
}

function renderLivestockProductExpenseRow(row) {
  const metaParts = [
    row.invoice_number ? `№${row.invoice_number}` : null,
    row.warehouse_name,
    row.region_name,
    `${(row.allocations || []).length} partiya`,
    dateFormatter.format(new Date(row.transaction_date)),
  ].filter(Boolean);
  const li = document.createElement('li');
  li.innerHTML = html`
    <div class="item-main">
      <span class="item-lead-icon chiqim" aria-hidden="true">${ICONS.chiqim}</span>
      <div class="item-info">
        <span class="item-title">${row.product_name} · ${row.quantity} dona · ${amountFormatter.format(row.total_amount)} ${row.note ? '· ' + row.note : ''}</span>
        <span class="item-meta">${metaParts.join(' · ')}</span>
      </div>
    </div>
    ${docRowActionsHtml(row._key)}
  `;
  return li;
}

async function renderLivestockSaleFormFields(row) {
  if (!dataFormFieldsEl) return;
  const [regions, batches, customers, individuals, directionId, companies, branches] = await Promise.all([
    apiRequest('/api/regions'),
    apiRequest('/api/livestock-batches?status=active'),
    apiRequest('/api/customers'),
    apiRequest('/api/individuals'),
    getCurrentDirectionId(),
    apiRequest('/api/companies'),
    apiRequest('/api/branches'),
  ]);
  const filteredCustomers = filterByDirection(customers, directionId);
  const today = todayDateInputValue();

  dataFormFieldsEl.innerHTML = html`
    <div class="form-row">
      ${
        currentDocInvoiceNumber(row)
          ? html`<div class="form-field"><label for="doc-field-invoice">Faktura raqami</label><input type="text" id="doc-field-invoice" value="№${currentDocInvoiceNumber(row)}" disabled /></div>`
          : ''
      }
      <div class="form-field"><label for="doc-field-date">Sana</label><input type="date" id="doc-field-date" required /></div>
      ${orgCascadeCompanyBranchHtml('doc-field')}
      <div class="form-field"><label for="doc-field-region">Hudud</label>
        <select id="doc-field-region" required disabled><option value="">Avval filialni tanlang</option></select>
      </div>
    </div>
    <div class="form-field"><label for="doc-field-batch">Partiya</label>
      <select id="doc-field-batch" required><option value="">Tanlang...</option>${batches.map((b) => html`<option value="${b.id}">${b.animal_name} (${b.remaining_head_count} bosh, ${b.warehouse_name})</option>`)}</select>
    </div>
    <div class="form-row">
      <div class="form-field"><label for="doc-field-counterparty-type">Mijoz turi</label>
        <select id="doc-field-counterparty-type" required>
          <option value="customer">Mijoz</option>
          <option value="individual">Jismoniy shaxs</option>
        </select>
      </div>
      <div class="form-field"><label for="doc-field-counterparty">Mijoz</label>
        <select id="doc-field-counterparty" required></select>
      </div>
    </div>
    <div class="form-row">
      <div class="form-field"><label for="doc-field-head-count">Sotilgan bosh soni</label><input type="number" min="1" step="1" id="doc-field-head-count" required /></div>
      <div class="form-field"><label for="doc-field-amount">Summa</label><input type="text" inputmode="decimal" id="doc-field-amount" required /></div>
    </div>
    <div class="form-field hidden" id="doc-field-sale-animals-wrap"><label>Sotilayotgan hayvonlar (raqami va narxi)</label><p class="item-meta livestock-warning" id="doc-field-sale-warning"></p><div class="livestock-sale-animals" id="doc-field-sale-animals"></div></div>
    <div class="form-field"><label for="doc-field-note">Izoh</label><input type="text" id="doc-field-note" /></div>
  `;

  dataFormFieldsEl.querySelector('#doc-field-date').value = row ? row.transaction_date.slice(0, 10) : today;
  wireOrgCascade({
    container: dataFormFieldsEl,
    idPrefix: 'doc-field',
    companies,
    branches,
    regions,
    selectedRegionId: row ? row.region_id : null,
  });
  if (row && row.livestock_batch_id) dataFormFieldsEl.querySelector('#doc-field-batch').value = String(row.livestock_batch_id);

  const saleBatchSelect = dataFormFieldsEl.querySelector('#doc-field-batch');
  const saleAnimalsWrap = dataFormFieldsEl.querySelector('#doc-field-sale-animals-wrap');
  const saleAnimalsEl = dataFormFieldsEl.querySelector('#doc-field-sale-animals');
  const saleHeadCountInput = dataFormFieldsEl.querySelector('#doc-field-head-count');
  const saleAmountInput = dataFormFieldsEl.querySelector('#doc-field-amount');
  const saleWarningEl = dataFormFieldsEl.querySelector('#doc-field-sale-warning');
  async function refreshSaleAnimals() {
    const animals = saleBatchSelect.value
      ? (await apiRequest(`/api/livestock-batches/${saleBatchSelect.value}/animals`)).filter((a) => !a.livestock_sale_id)
      : [];
    saleAnimalsEl.innerHTML = html`${animals.map(
      (a) => html`<div class="livestock-sale-animal">
        <label><input type="checkbox" value="${a.id}" /> ${[a.tag_number, a.name].filter(Boolean).join(' · ')}</label>
        <input type="number" min="0" step="any" placeholder="Narxi" aria-label="Narxi" data-sale-price="${a.id}" />
      </div>`
    )}`;
    const batch = batches.find((b) => String(b.id) === saleBatchSelect.value);
    const unnumbered = batch ? batch.remaining_head_count - animals.length : 0;
    saleWarningEl.textContent = animals.length && unnumbered > 0 ? `Diqqat: ${unnumbered} bosh raqamlanmagan.` : '';
    saleAnimalsWrap.classList.toggle('hidden', !animals.length);
    // Hamma bosh raqamlangan bo'lsa sotuv faqat hayvon bo'yicha: har biriga narx.
    const perAnimalOnly = animals.length > 0 && unnumbered <= 0;
    saleHeadCountInput.readOnly = perAnimalOnly;
    saleAmountInput.readOnly = perAnimalOnly;
  }
  function refreshSaleTotals() {
    const checked = [...saleAnimalsEl.querySelectorAll('input[type="checkbox"]:checked')];
    saleHeadCountInput.value = checked.length || '';
    const total = checked.reduce((sum, input) => sum + (Number(saleAnimalsEl.querySelector(`[data-sale-price="${input.value}"]`).value) || 0), 0);
    saleAmountInput.value = checked.length ? amountFormatter.format(total) : '';
  }
  saleBatchSelect.addEventListener('change', refreshSaleAnimals);
  saleAnimalsEl.addEventListener('input', refreshSaleTotals);

  const typeSelect = dataFormFieldsEl.querySelector('#doc-field-counterparty-type');
  const counterpartySelect = dataFormFieldsEl.querySelector('#doc-field-counterparty');
  function refreshCounterpartyOptions() {
    const source = typeSelect.value === 'individual' ? individuals : filteredCustomers;
    counterpartySelect.innerHTML =
      '<option value="">Tanlang...</option>' +
      passiveOptions(source, row?.counterparty_id)
        .map((c) => html`<option value="${c.id}">${c.name}</option>`)
        .join('');
  }
  typeSelect.addEventListener('change', refreshCounterpartyOptions);
  if (row) typeSelect.value = row.counterparty_type;
  refreshCounterpartyOptions();
  if (row && row.counterparty_id) counterpartySelect.value = String(row.counterparty_id);

  dataFormFieldsEl.querySelector('#doc-field-head-count').value = row ? row.head_count : '';
  setupAmountInput(dataFormFieldsEl.querySelector('#doc-field-amount'), row ? row.sale_amount : '');
  dataFormFieldsEl.querySelector('#doc-field-note').value = row ? row.note || '' : '';
}

function collectLivestockSalePayload() {
  const regionId = dataFormFieldsEl.querySelector('#doc-field-region').value;
  const livestockBatchId = dataFormFieldsEl.querySelector('#doc-field-batch').value;
  const counterpartyType = dataFormFieldsEl.querySelector('#doc-field-counterparty-type').value;
  const counterpartyId = dataFormFieldsEl.querySelector('#doc-field-counterparty').value;
  const headCount = dataFormFieldsEl.querySelector('#doc-field-head-count').value;
  const saleAmount = parseAmountInputValue(dataFormFieldsEl.querySelector('#doc-field-amount').value);
  const note = dataFormFieldsEl.querySelector('#doc-field-note').value.trim();

  return {
    transactionDate: dataFormFieldsEl.querySelector('#doc-field-date').value,
    regionId: regionId ? Number(regionId) : null,
    livestockBatchId: livestockBatchId ? Number(livestockBatchId) : null,
    counterpartyType,
    counterpartyId: counterpartyId ? Number(counterpartyId) : null,
    headCount: headCount ? Number(headCount) : null,
    saleAmount: saleAmount ? Number(saleAmount) : null,
    animals: [...dataFormFieldsEl.querySelectorAll('#doc-field-sale-animals input[type="checkbox"]:checked')].map((input) => ({
      id: Number(input.value),
      price: Number(dataFormFieldsEl.querySelector(`[data-sale-price="${input.value}"]`).value) || 0,
    })),
    note: note || null,
    invoiceNumber: pendingInvoiceNumber,
  };
}

const LIVESTOCK_GRAZING_SESSION_LABELS = { ertalab: 'Ertalabki boquv', kechqurun: 'Kechki boquv' };

async function renderLivestockGrazingFormFields(row) {
  if (!dataFormFieldsEl) return;
  const [regions, companies, branches] = await Promise.all([
    apiRequest('/api/regions'),
    apiRequest('/api/companies'),
    apiRequest('/api/branches'),
  ]);
  const today = todayDateInputValue();

  dataFormFieldsEl.innerHTML = html`
    <div class="form-row">
      <div class="form-field"><label for="doc-field-date">Sana</label><input type="date" id="doc-field-date" required /></div>
      ${orgCascadeCompanyBranchHtml('doc-field')}
      <div class="form-field"><label for="doc-field-region">Hudud</label>
        <select id="doc-field-region" required disabled><option value="">Avval filialni tanlang</option></select>
      </div>
    </div>
    <div class="form-field"><label for="doc-field-batch">Partiya</label>
      <select id="doc-field-batch" required><option value="">Avval Hududni tanlang</option></select>
    </div>
    <div class="form-row">
      <div class="form-field"><label for="doc-field-session">Vaqti</label>
        <select id="doc-field-session" required>
          <option value="ertalab">Ertalabki boquv</option>
          <option value="kechqurun">Kechki boquv</option>
        </select>
      </div>
      <div class="form-field"><label for="doc-field-hours">Soat</label><input type="number" min="0" step="0.5" id="doc-field-hours" required /></div>
    </div>
    <div class="form-field"><label for="doc-field-herders">Kimlar boqqan (vergul bilan)</label><input type="text" id="doc-field-herders" /></div>
  `;

  dataFormFieldsEl.querySelector('#doc-field-date').value = row ? row.log_date.slice(0, 10) : today;
  const regionSelect = dataFormFieldsEl.querySelector('#doc-field-region');
  const batchSelect = dataFormFieldsEl.querySelector('#doc-field-batch');
  wireOrgCascade({
    container: dataFormFieldsEl,
    idPrefix: 'doc-field',
    companies,
    branches,
    regions,
    selectedRegionId: null,
  });

  async function loadYaylovBatches(preserveId) {
    if (!regionSelect.value) {
      batchSelect.innerHTML = '<option value="">Avval Hududni tanlang</option>';
      return;
    }
    const batches = (await apiRequest(`/api/livestock-batches?regionId=${regionSelect.value}&status=active`)).filter(
      (b) => b.batch_type === 'yaylov'
    );
    batchSelect.innerHTML = batches.length
      ? '<option value="">Tanlang...</option>' +
        batches.map((b) => html`<option value="${b.id}">${b.animal_name} (${b.remaining_head_count} bosh, ${b.warehouse_name})</option>`).join('')
      : '<option value="">Bu Hududda aktiv Yaylov partiya yo\'q</option>';
    if (preserveId && batches.some((b) => String(b.id) === String(preserveId))) {
      batchSelect.value = String(preserveId);
    }
  }
  await loadYaylovBatches(null);
  regionSelect.addEventListener('change', () => loadYaylovBatches(null));

  dataFormFieldsEl.querySelector('#doc-field-hours').value = row ? row.hours : '';
  dataFormFieldsEl.querySelector('#doc-field-herders').value = row ? (row.herders || []).join(', ') : '';
}

function collectLivestockGrazingPayload() {
  const batchId = dataFormFieldsEl.querySelector('#doc-field-batch').value;
  const session = dataFormFieldsEl.querySelector('#doc-field-session').value;
  const hours = dataFormFieldsEl.querySelector('#doc-field-hours').value;
  const herderNames = dataFormFieldsEl
    .querySelector('#doc-field-herders')
    .value.split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    batchId: batchId ? Number(batchId) : null,
    logDate: dataFormFieldsEl.querySelector('#doc-field-date').value,
    session,
    hours: hours ? Number(hours) : null,
    herderNames,
  };
}

function renderLivestockGrazingRow(row) {
  const metaParts = [row.animal_name, row.region_name, dateFormatter.format(new Date(row.log_date))].filter(Boolean);
  const li = document.createElement('li');
  li.innerHTML = html`
    <div class="item-main">
      <span class="item-lead-icon" aria-hidden="true">${ICONS.wallet}</span>
      <div class="item-info">
        <span class="item-title">${LIVESTOCK_GRAZING_SESSION_LABELS[row.session]} · ${row.hours} soat${(row.herders || []).length ? ' · ' + row.herders.join(', ') : ''}</span>
        <span class="item-meta">${metaParts.join(' · ')}</span>
      </div>
    </div>
    ${docRowActionsHtml(row._key, { allowEdit: false })}
  `;
  return li;
}

function renderLivestockSaleRow(row) {
  const metaParts = [
    row.invoice_number ? `№${row.invoice_number}` : null,
    row.animal_name,
    row.region_name,
    dateFormatter.format(new Date(row.transaction_date)),
  ].filter(Boolean);
  const li = document.createElement('li');
  li.innerHTML = html`
    <div class="item-main">
      <span class="item-lead-icon kirim" aria-hidden="true">${ICONS.kirim}</span>
      <div class="item-info">
        <span class="item-title">${row.head_count} bosh · ${amountFormatter.format(row.sale_amount)} ${(row.animal_tags || []).length ? '· ' + row.animal_tags.join(', ') : ''} ${row.note ? '· ' + row.note : ''}</span>
        <span class="item-meta">${metaParts.join(' · ')}</span>
      </div>
    </div>
    ${docRowActionsHtml(row._key, { allowEdit: false })}
  `;
  return li;
}

function renderDocRow(row) {
  const counterpartyOrExpense = row.counterparty_name || row.investor_name || row.expense_name_name || row.expense_type_name || '';
  const metaParts = [
    row.invoice_number ? `№${row.invoice_number}` : null,
    row.cash_register_name,
    row.region_name,
    counterpartyOrExpense,
    dateFormatter.format(new Date(row.transaction_date)),
  ].filter(Boolean);
  const isKirim = row.doc_type === 'kirim';
  const typeClass = isKirim ? 'kirim' : 'chiqim';
  const sign = isKirim ? '+' : '−';

  const li = document.createElement('li');
  li.innerHTML = html`
    <div class="item-main">
      <span class="item-lead-icon ${typeClass}" aria-hidden="true">${isKirim ? ICONS.kirim : ICONS.chiqim}</span>
      <div class="item-info">
        <span class="item-title">
          <span class="doc-type-badge ${typeClass}">${isKirim ? 'Kirim' : 'Chiqim'}</span>
          ${row.income_category === 'kapital' ? html`<span class="doc-type-badge investor">Kapital</span>` : ''}
          ${row.investor_payment_type
            ? html`<span class="doc-type-badge investor">${row.investor_payment_type === 'kapital' ? 'Kapital' : 'Foyda'}</span>`
            : ''}
          <span class="doc-amount ${typeClass}">${sign}${amountFormatter.format(row.amount)}</span>
          ${row.note ? '· ' + row.note : ''}
        </span>
        <span class="item-meta">${metaParts.join(' · ')}</span>
      </div>
    </div>
    ${docRowActionsHtml(row._key)}
  `;
  return li;
}

// Hujjat valyutasi kompaniya valyutasidan farq qilsagina "≈ 12 000 UZS" kabi
// qo'shimcha ko'rsatiladi - bir xil bo'lganda bir xil sonni ikki marta yozish
// ortiqcha shovqin bo'lardi.
function baseAmountSuffix(baseAmount, baseCurrencyName, currencyId, baseCurrencyId) {
  if (baseAmount == null || !baseCurrencyName) return '';
  if (String(currencyId) === String(baseCurrencyId)) return '';
  const code = baseCurrencyName.match(/\(([A-Z]{3})\)/)?.[1] || baseCurrencyName;
  return ` (≈ ${amountFormatter.format(baseAmount)} ${code})`;
}

function renderGoodsReceiptRow(row) {
  const itemCount = Array.isArray(row.items) ? row.items.length : 0;
  const metaParts = [
    dateFormatter.format(new Date(row.transaction_date)),
    row.branch_name,
    row.region_name,
    row.warehouse_name,
    `${itemCount} mahsulot`,
  ].filter(Boolean);

  const li = document.createElement('li');
  li.innerHTML = html`
    <div class="item-main">
      <span class="item-lead-icon" aria-hidden="true">${ICONS.wallet}</span>
      <div class="item-info">
        <span class="item-title">
          ${row.invoice_number ? html`<span class="doc-type-badge invoice">№${row.invoice_number}</span>` : ''}
          ${row.supplier_name || ''} · ${row.currency_name || ''} · ${amountFormatter.format(row.total_amount)}${baseAmountSuffix(
            row.total_amount_base,
            row.base_currency_name,
            row.currency_id,
            row.base_currency_id
          )}
        </span>
        <span class="item-meta">${metaParts.join(' · ')}</span>
      </div>
    </div>
    ${docRowActionsHtml(row._key)}
  `;
  return li;
}

function renderSaleRow(row) {
  const itemCount = Array.isArray(row.items) ? row.items.length : 0;
  const metaParts = [
    dateFormatter.format(new Date(row.transaction_date)),
    row.branch_name,
    row.region_name,
    row.warehouse_name,
    `${itemCount} mahsulot`,
  ].filter(Boolean);

  const li = document.createElement('li');
  li.innerHTML = html`
    <div class="item-main">
      <span class="item-lead-icon" aria-hidden="true">${ICONS.wallet}</span>
      <div class="item-info">
        <span class="item-title">
          ${row.invoice_number ? html`<span class="doc-type-badge invoice">№${row.invoice_number}</span>` : ''}
          ${row.counterparty_name || ''} · ${row.currency_name || ''} ·
          Jami: ${amountFormatter.format(row.total_amount)} · Foyda: ${amountFormatter.format(row.total_profit)}
        </span>
        <span class="item-meta">${metaParts.join(' · ')}</span>
      </div>
    </div>
    ${docRowActionsHtml(row._key)}
  `;
  return li;
}

// ---------- Yuk tashish: Reys (kirim) va Reys rasxodi ----------

function renderCargoTripRow(row) {
  const metaParts = [row.region_name, row.cash_register_name, dateFormatter.format(new Date(row.transaction_date))].filter(Boolean);
  const li = document.createElement('li');
  li.innerHTML = html`
    <div class="item-main">
      <span class="item-lead-icon kirim" aria-hidden="true">${ICONS.kirim}</span>
      <div class="item-info">
        <span class="item-title">
          ${row.invoice_number ? html`<span class="doc-type-badge invoice">№${row.invoice_number}</span>` : ''}
          <span class="doc-amount kirim">+${amountFormatter.format(row.amount)}</span> ${row.currency_name || ''}
          ${row.note ? '· ' + row.note : ''}
        </span>
        <span class="item-meta">${metaParts.join(' · ')}</span>
      </div>
    </div>
    ${docRowActionsHtml(row._key)}
  `;
  return li;
}

function renderCargoTripExpenseRow(row) {
  const metaParts = [
    row.cargo_trip_invoice_number ? `Reys №${row.cargo_trip_invoice_number}` : null,
    row.region_name,
    row.cash_register_name,
    dateFormatter.format(new Date(row.transaction_date)),
  ].filter(Boolean);
  const li = document.createElement('li');
  li.innerHTML = html`
    <div class="item-main">
      <span class="item-lead-icon chiqim" aria-hidden="true">${ICONS.chiqim}</span>
      <div class="item-info">
        <span class="item-title">
          ${row.invoice_number ? html`<span class="doc-type-badge invoice">№${row.invoice_number}</span>` : ''}
          ${row.expense_type_name || ''}${row.expense_name_name ? ' / ' + row.expense_name_name : ''} ·
          <span class="doc-amount chiqim">−${amountFormatter.format(row.amount)}</span> ${row.currency_name || ''}
          ${row.note ? '· ' + row.note : ''}
        </span>
        <span class="item-meta">${metaParts.join(' · ')}</span>
      </div>
    </div>
    ${docRowActionsHtml(row._key)}
  `;
  return li;
}

async function renderCargoTripFormFields(row) {
  if (!dataFormFieldsEl) return;
  const [cashRegisters, regions, companies, branches] = await Promise.all([
    apiRequest('/api/my/cash-registers'),
    apiRequest('/api/regions'),
    apiRequest('/api/companies'),
    apiRequest('/api/branches'),
  ]);
  const today = todayDateInputValue();

  dataFormFieldsEl.innerHTML = html`
    <div class="form-row">
      ${
        currentDocInvoiceNumber(row)
          ? html`<div class="form-field"><label for="doc-field-invoice">Faktura raqami</label><input type="text" id="doc-field-invoice" value="№${currentDocInvoiceNumber(row)}" disabled /></div>`
          : ''
      }
      <div class="form-field"><label for="doc-field-date">Sana</label><input type="date" id="doc-field-date" required /></div>
      ${orgCascadeCompanyBranchHtml('doc-field')}
      <div class="form-field"><label for="doc-field-region">Hudud</label>
        <select id="doc-field-region" required disabled><option value="">Avval filialni tanlang</option></select>
      </div>
      <div class="form-field"><label for="doc-field-cash">Kassa</label>
        <select id="doc-field-cash" required>
          <option value="">Tanlang...</option>
          ${passiveOptions(cashRegisters, row?.cash_register_id).map((c) => html`<option value="${c.id}">${c.name}</option>`)}
        </select>
      </div>
    </div>
    <div class="form-row">
      <div class="form-field"><label for="doc-field-amount">Summa</label><input type="text" inputmode="decimal" id="doc-field-amount" required /></div>
      <div class="form-field"><label for="doc-field-note">Izoh</label><input type="text" id="doc-field-note" /></div>
    </div>
  `;

  dataFormFieldsEl.querySelector('#doc-field-date').value = row ? row.transaction_date.slice(0, 10) : today;
  if (row) dataFormFieldsEl.querySelector('#doc-field-cash').value = String(row.cash_register_id);
  setupAmountInput(dataFormFieldsEl.querySelector('#doc-field-amount'), row ? row.amount : '');
  dataFormFieldsEl.querySelector('#doc-field-note').value = row ? row.note || '' : '';
  wireOrgCascade({
    container: dataFormFieldsEl,
    idPrefix: 'doc-field',
    companies,
    branches,
    regions,
    selectedRegionId: row ? row.region_id : null,
  });
}

function collectCargoTripPayload() {
  const regionId = dataFormFieldsEl.querySelector('#doc-field-region').value;
  const cashRegisterId = dataFormFieldsEl.querySelector('#doc-field-cash').value;
  const amount = parseAmountInputValue(dataFormFieldsEl.querySelector('#doc-field-amount').value);
  const note = dataFormFieldsEl.querySelector('#doc-field-note').value.trim();
  return {
    transactionDate: dataFormFieldsEl.querySelector('#doc-field-date').value,
    regionId: regionId ? Number(regionId) : null,
    cashRegisterId: cashRegisterId ? Number(cashRegisterId) : null,
    amount: amount ? Number(amount) : null,
    note: note || null,
    invoiceNumber: pendingInvoiceNumber,
  };
}

async function renderCargoTripExpenseFormFields(row) {
  if (!dataFormFieldsEl) return;
  const [cashRegisters, regions, { expenseTypes, expenseNames }, companies, branches, cargoTrips] = await Promise.all([
    apiRequest('/api/my/cash-registers'),
    apiRequest('/api/regions'),
    ensureExpenseLookups(),
    apiRequest('/api/companies'),
    apiRequest('/api/branches'),
    apiRequest('/api/cargo-trips'),
  ]);
  const today = todayDateInputValue();

  dataFormFieldsEl.innerHTML = html`
    <div class="form-row">
      ${
        currentDocInvoiceNumber(row)
          ? html`<div class="form-field"><label for="doc-field-invoice">Faktura raqami</label><input type="text" id="doc-field-invoice" value="№${currentDocInvoiceNumber(row)}" disabled /></div>`
          : ''
      }
      <div class="form-field"><label for="doc-field-date">Sana</label><input type="date" id="doc-field-date" required /></div>
      ${orgCascadeCompanyBranchHtml('doc-field')}
      <div class="form-field"><label for="doc-field-region">Hudud</label>
        <select id="doc-field-region" required disabled><option value="">Avval filialni tanlang</option></select>
      </div>
      <div class="form-field"><label for="doc-field-cash">Kassa</label>
        <select id="doc-field-cash" required>
          <option value="">Tanlang...</option>
          ${passiveOptions(cashRegisters, row?.cash_register_id).map((c) => html`<option value="${c.id}">${c.name}</option>`)}
        </select>
      </div>
    </div>
    <div class="form-row">
      <div class="form-field"><label for="doc-field-cargo-trip">Reys (Faktura raqami)</label>
        <select id="doc-field-cargo-trip" required>
          <option value="">Tanlang...</option>
          ${cargoTrips.map(
            (t) =>
              html`<option value="${t.id}">№${t.invoice_number} — ${dateFormatter.format(new Date(t.transaction_date))} — ${amountFormatter.format(t.amount)} ${t.currency_name || ''}</option>`
          )}
        </select>
      </div>
    </div>
    <div class="form-row">
      <div class="form-field"><label for="doc-field-expense-type">Xarajat turi</label>
        <select id="doc-field-expense-type" required><option value="">Tanlang...</option></select>
      </div>
      <div class="form-field"><label for="doc-field-expense-name">Xarajat nomi</label>
        <select id="doc-field-expense-name"><option value="">Tanlanmagan</option></select>
      </div>
    </div>
    <div class="form-row">
      <div class="form-field"><label for="doc-field-amount">Summa</label><input type="text" inputmode="decimal" id="doc-field-amount" required /></div>
      <div class="form-field"><label for="doc-field-note">Izoh</label><input type="text" id="doc-field-note" /></div>
    </div>
  `;

  dataFormFieldsEl.querySelector('#doc-field-date').value = row ? row.transaction_date.slice(0, 10) : today;
  if (row) dataFormFieldsEl.querySelector('#doc-field-cash').value = String(row.cash_register_id);
  if (row) dataFormFieldsEl.querySelector('#doc-field-cargo-trip').value = String(row.cargo_trip_id);
  setupAmountInput(dataFormFieldsEl.querySelector('#doc-field-amount'), row ? row.amount : '');
  dataFormFieldsEl.querySelector('#doc-field-note').value = row ? row.note || '' : '';
  wireOrgCascade({
    container: dataFormFieldsEl,
    idPrefix: 'doc-field',
    companies,
    branches,
    regions,
    selectedRegionId: row ? row.region_id : null,
  });

  const branchSelect = dataFormFieldsEl.querySelector('#doc-field-branch');
  const expenseTypeSelect = dataFormFieldsEl.querySelector('#doc-field-expense-type');
  const expenseNameSelect = dataFormFieldsEl.querySelector('#doc-field-expense-name');

  function renderExpenseTypeOptions(preserveId) {
    const branchRow = branchSelect.value ? branches.find((b) => String(b.id) === String(branchSelect.value)) : null;
    const directionId = branchRow?.direction_id || null;
    const filteredTypes = filterByDirection(expenseTypes, directionId);
    expenseTypeSelect.innerHTML =
      '<option value="">Tanlang...</option>' + filteredTypes.map((t) => html`<option value="${t.id}">${t.name}</option>`).join('');
    if (preserveId && filteredTypes.some((t) => String(t.id) === String(preserveId))) {
      expenseTypeSelect.value = String(preserveId);
    } else {
      expenseTypeSelect.value = '';
      populateExpenseNameSelect(expenseNameSelect, expenseNames, '', null);
    }
  }
  branchSelect.addEventListener('change', () => renderExpenseTypeOptions(null));
  expenseTypeSelect.addEventListener('change', () => {
    populateExpenseNameSelect(expenseNameSelect, expenseNames, expenseTypeSelect.value, null);
    if (expenseTypeSelect.value) expenseNameSelect.appendChild(buildInlineCreateOption());
  });
  renderExpenseTypeOptions(row ? row.expense_type_id : null);
  populateExpenseNameSelect(expenseNameSelect, expenseNames, row ? row.expense_type_id : '', row ? row.expense_name_id : null);
  attachCreateNewOption(expenseTypeSelect, 'expense-types', (created) => expenseTypes.push({ id: created.id, name: created.name }));
  attachCreateNewOption(
    expenseNameSelect,
    'expense-names',
    (created) => expenseNames.push({ id: created.id, name: created.name, parent_id: Number(expenseTypeSelect.value) || null }),
    () => (expenseTypeSelect.value ? { parent_id: Number(expenseTypeSelect.value) } : null)
  );
}

function collectCargoTripExpensePayload() {
  const regionId = dataFormFieldsEl.querySelector('#doc-field-region').value;
  const cashRegisterId = dataFormFieldsEl.querySelector('#doc-field-cash').value;
  const cargoTripId = dataFormFieldsEl.querySelector('#doc-field-cargo-trip').value;
  const expenseTypeId = dataFormFieldsEl.querySelector('#doc-field-expense-type').value;
  const expenseNameId = dataFormFieldsEl.querySelector('#doc-field-expense-name').value;
  const amount = parseAmountInputValue(dataFormFieldsEl.querySelector('#doc-field-amount').value);
  const note = dataFormFieldsEl.querySelector('#doc-field-note').value.trim();
  return {
    transactionDate: dataFormFieldsEl.querySelector('#doc-field-date').value,
    regionId: regionId ? Number(regionId) : null,
    cashRegisterId: cashRegisterId ? Number(cashRegisterId) : null,
    cargoTripId: cargoTripId ? Number(cargoTripId) : null,
    expenseTypeId: expenseTypeId ? Number(expenseTypeId) : null,
    expenseNameId: expenseNameId ? Number(expenseNameId) : null,
    amount: amount ? Number(amount) : null,
    note: note || null,
    invoiceNumber: pendingInvoiceNumber,
  };
}

let expenseTypesCache = null;
let expenseNamesCache = null;

async function ensureExpenseLookups() {
  if (!expenseTypesCache || !expenseNamesCache) {
    [expenseTypesCache, expenseNamesCache] = await Promise.all([
      apiRequest('/api/expense-types'),
      apiRequest('/api/expense-names'),
    ]);
  }
  return { expenseTypes: expenseTypesCache, expenseNames: expenseNamesCache };
}

async function loadDocList() {
  if (!docListEl || !docEmptyEl) return;
  await ensureDocFiltersLoaded();
  refreshDocFilterWarehouseAvailability();
  refreshDocFilterCounterpartyField();
  const isExpense = activeDocType === 'expense';
  const isFixedAssetPurchase = activeDocType === 'fixed-asset-purchase';
  const isFixedAssetDepreciation = activeDocType === 'fixed-asset-depreciation';
  const isOpeningBalance = activeDocType === 'opening-balance';
  const isOpeningDebt = activeDocType === 'opening-debt';
  const isInvestorOpeningBalance = activeDocType === 'investor-opening-balance';
  const isFixedAssetOpeningBalance = activeDocType === 'fixed-asset-opening-balance';
  const isGoodsReceipt = activeDocType === 'goods-receipt';
  const isSale = activeDocType === 'sale';
  const isCapitalContribution = activeDocType === 'capital-contribution';
  const isCashConversion = activeDocType === 'cash-conversion';
  const isRegionTransfer = activeDocType === 'region-transfer';
  const isProfitDistribution = activeDocType === 'profit-distribution';
  const isInvestorOffset = activeDocType === 'investor-offset';
  const isLivestockReceipt = activeDocType === 'livestock-receipt';
  const isLivestockExpense = activeDocType === 'livestock-expense';
  const isLivestockProductExpense = activeDocType === 'livestock-product-expense';
  const isLivestockSale = activeDocType === 'livestock-sale';
  const isLivestockGrazing = activeDocType === 'livestock-grazing';
  const isCargoTrip = activeDocType === 'cargo-trip';
  const isCargoTripExpense = activeDocType === 'cargo-trip-expense';

  const breedingDoc = LIVESTOCK_BREEDING_DOC_TYPES[activeDocType];
  let rows;
  if (breedingDoc) {
    rows = (await breedingDoc.list()).map((r) => ({ ...r, _key: String(r.id) }));
  } else if (isLivestockReceipt) {
    rows = (await apiRequest('/api/livestock-receipts')).map((r) => ({ ...r, _key: String(r.id) }));
  } else if (isLivestockExpense) {
    rows = (await apiRequest('/api/livestock-expenses')).map((r) => ({ ...r, _key: String(r.id) }));
  } else if (isLivestockProductExpense) {
    rows = (await apiRequest('/api/livestock-product-expenses')).map((r) => ({ ...r, _key: String(r.id) }));
  } else if (isLivestockSale) {
    rows = (await apiRequest('/api/livestock-sales')).map((r) => ({ ...r, _key: String(r.id) }));
  } else if (isLivestockGrazing) {
    rows = (await apiRequest('/api/livestock-grazing-logs')).map((r) => ({ ...r, _key: String(r.id) }));
  } else if (isCargoTrip) {
    rows = (await apiRequest('/api/cargo-trips')).map((r) => ({ ...r, _key: String(r.id) }));
  } else if (isCargoTripExpense) {
    rows = (await apiRequest('/api/cargo-trip-expenses')).map((r) => ({ ...r, _key: String(r.id) }));
  } else if (isCapitalContribution) {
    rows = (await apiRequest('/api/cash-transactions?type=kirim&incomeCategory=kapital')).map((r) => ({ ...r, _key: String(r.id) }));
  } else if (isCashConversion) {
    rows = (await apiRequest('/api/cash-conversions')).map((r) => ({ ...r, _key: String(r.id) }));
  } else if (isRegionTransfer) {
    rows = (await apiRequest('/api/region-transfers')).map((r) => ({ ...r, _key: String(r.id) }));
  } else if (isProfitDistribution) {
    rows = (await apiRequest('/api/profit-distributions')).map((r) => ({ ...r, _key: String(r.id) }));
  } else if (isInvestorOffset) {
    rows = (await apiRequest('/api/investor-offsets')).map((r) => ({ ...r, _key: String(r.id) }));
  } else if (isOpeningDebt) {
    rows = (await apiRequest('/api/counterparty-debts'))
      .map((r) => ({ ...r, _kind: 'debt', _key: `debt:${r.id}` }))
      .sort((a, b) => (b.invoice_number || 0) - (a.invoice_number || 0));
  } else if (isOpeningBalance) {
    rows = (await apiRequest('/api/cash-opening-balances'))
      .map((r) => ({ ...r, _kind: 'balance', _key: `balance:${r.id}` }))
      .sort((a, b) => (b.invoice_number || 0) - (a.invoice_number || 0));
  } else if (isInvestorOpeningBalance) {
    rows = (await apiRequest('/api/investor-opening-balances'))
      .map((r) => ({ ...r, _kind: 'investor-balance', _key: `investor-balance:${r.id}` }))
      .sort((a, b) => (b.invoice_number || 0) - (a.invoice_number || 0));
  } else if (isFixedAssetOpeningBalance) {
    rows = (await apiRequest('/api/fixed-asset-opening-balances'))
      .map((r) => ({ ...r, _kind: 'fixed-asset-balance', _key: `fixed-asset-balance:${r.id}` }))
      .sort((a, b) => (b.invoice_number || 0) - (a.invoice_number || 0));
  } else if (isFixedAssetPurchase) {
    rows = (await apiRequest('/api/fixed-asset-purchases'))
      .map((r) => ({ ...r, _key: String(r.id) }))
      .sort((a, b) => (b.invoice_number || 0) - (a.invoice_number || 0));
  } else if (isFixedAssetDepreciation) {
    rows = (await apiRequest('/api/fixed-asset-depreciations'))
      .map((r) => ({ ...r, _key: String(r.id) }))
      .sort((a, b) => (b.invoice_number || 0) - (a.invoice_number || 0));
  } else if (isGoodsReceipt) {
    rows = (await apiRequest('/api/goods-receipts')).map((r) => ({ ...r, _key: String(r.id) }));
  } else if (isSale) {
    rows = (await apiRequest('/api/sales')).map((r) => ({ ...r, _key: String(r.id) }));
  } else {
    const paymentCounterpartyType = PAYMENT_COUNTERPARTY_TYPE[activeDocType];
    // expenseOnly=1 - "Xarajat" ro'yxatida faqat haqiqiy xarajat hujjatlari
    // chiqadi, kontragentga (Yuk beruvchi/Mijoz/Jismoniy shaxs/Investor)
    // to'lovlar va konvertatsiya oyoqlari emas - ular o'zining alohida
    // ro'yxatida bor. Mobil ilova bilan bir xil server filtridan foydalanadi.
    const endpoint = isExpense
      ? '/api/cash-transactions?type=chiqim&expenseOnly=1'
      : paymentCounterpartyType
      ? `/api/cash-transactions?counterpartyType=${paymentCounterpartyType}`
      : '/api/cash-transactions';
    rows = (await apiRequest(endpoint)).map((r) => ({ ...r, _key: String(r.id) }));
  }
  rows = filterDocRows(rows);
  currentDocRows = rows;

  docListEl.innerHTML = '';
  if (!rows.length) {
    docEmptyEl.classList.remove('hidden');
    return;
  }
  docEmptyEl.classList.add('hidden');
  rows.forEach((row) => {
    const li = breedingDoc
      ? breedingDoc.row(row)
      : isOpeningDebt
      ? renderDebtRow(row)
      : isOpeningBalance
      ? renderOpeningBalanceRow(row)
      : isInvestorOpeningBalance
      ? renderInvestorOpeningBalanceRow(row)
      : isFixedAssetOpeningBalance
      ? renderFixedAssetOpeningBalanceRow(row)
      : isFixedAssetPurchase
      ? renderFixedAssetPurchaseRow(row)
      : isFixedAssetDepreciation
      ? renderFixedAssetDepreciationRow(row)
      : isGoodsReceipt
      ? renderGoodsReceiptRow(row)
      : isSale
      ? renderSaleRow(row)
      : isLivestockReceipt
      ? renderLivestockReceiptRow(row)
      : isLivestockExpense
      ? renderLivestockExpenseRow(row)
      : isLivestockProductExpense
      ? renderLivestockProductExpenseRow(row)
      : isLivestockSale
      ? renderLivestockSaleRow(row)
      : isLivestockGrazing
      ? renderLivestockGrazingRow(row)
      : isCargoTrip
      ? renderCargoTripRow(row)
      : isCargoTripExpense
      ? renderCargoTripExpenseRow(row)
      : isCashConversion
      ? renderCashConversionRow(row)
      : isRegionTransfer
      ? renderRegionTransferRow(row)
      : isProfitDistribution
      ? renderProfitDistributionRow(row)
      : isInvestorOffset
      ? renderInvestorOffsetRow(row)
      : renderDocRow(row);
    li.dataset.key = row._key;
    docListEl.appendChild(li);
  });
}

function switchDocType(docType) {
  activeDocType = docType;
  const useSettings = OPENING_DOC_TYPES.has(docType);
  docSubtabsEl = useSettings ? docSubtabsElSettings : docSubtabsElMain;
  docPanelTitleEl = useSettings ? docPanelTitleElSettings : docPanelTitleElMain;
  docAddBtn = useSettings ? docAddBtnSettings : docAddBtnMain;
  docListEl = useSettings ? docListElSettings : docListElMain;
  docEmptyEl = useSettings ? docEmptyElSettings : docEmptyElMain;
  docFilterCompanyEl = useSettings ? docFilterCompanyElSettings : docFilterCompanyElMain;
  docFilterBranchEl = useSettings ? docFilterBranchElSettings : docFilterBranchElMain;
  docFilterRegionEl = useSettings ? docFilterRegionElSettings : docFilterRegionElMain;
  docFilterWarehouseEl = useSettings ? null : docFilterWarehouseElMain;
  docFilterCounterpartyFieldEl = useSettings ? docFilterCounterpartyFieldElSettings : docFilterCounterpartyFieldElMain;
  docFilterCounterpartyEl = useSettings ? docFilterCounterpartyElSettings : docFilterCounterpartyElMain;
  closeDataForm();

  docSubtabsEl?.querySelectorAll('.doc-type-card').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.doctype === docType);
  });
  if (docPanelTitleEl) docPanelTitleEl.textContent = DOC_TYPE_LABELS[docType];

  return loadDocList();
}

// Mahsulot sverkasidagi faktura ustiga bosilganda, o'sha hujjat turiga
// (Hujjatlar bo'limiga) o'tib, ro'yxatdan mos hujjatni topib, tahrirlash
// oynasini ochadi - doc_type qiymatlari (goods-receipt/sale/livestock-
// product-expense) allaqachon activeDocType bilan bir xil, shuning uchun
// to'g'ridan-to'g'ri switchDocType'ga beriladi.
async function openProductLedgerDocument(docType, docId) {
  setActiveView('documents');
  await switchDocType(docType);
  const row = currentDocRows.find((r) => r._key === String(docId));
  if (row) await openDocForm(row);
}

async function handleDocListClick(event) {
  const button = event.target.closest('[data-doc-action]');
  if (!button) return;
  const key = button.dataset.id;
  const action = button.dataset.docAction;
  const row = currentDocRows.find((r) => r._key === key);
  if (!row) return;

  if (action === 'edit') {
    await openDocForm(row);
    return;
  }

  const breedingDoc = LIVESTOCK_BREEDING_DOC_TYPES[activeDocType];
  if (breedingDoc && (action === 'delete' || action === 'fail')) {
    const confirmText = action === 'fail' ? `${row.ewe_tag} bo'g'oz bo'lmadi deb belgilansinmi?` : breedingDoc.deleteMessage(row);
    if (!(await showConfirm(confirmText))) return;
    try {
      if (action === 'fail') await apiRequest(`/api/livestock-matings/${row.id}/fail`, { method: 'PUT' });
      else await apiRequest(breedingDoc.deleteUrl(row), { method: 'DELETE' });
      await loadDocList();
    } catch (error) {
      alert(error.message);
    }
    return;
  }

  if (action === 'delete') {
    const isOpeningBalance = activeDocType === 'opening-balance';
    const isOpeningDebt = activeDocType === 'opening-debt';
    const isInvestorOpeningBalance = activeDocType === 'investor-opening-balance';
    const isFixedAssetOpeningBalance = activeDocType === 'fixed-asset-opening-balance';
    const isFixedAssetPurchase = activeDocType === 'fixed-asset-purchase';
    const isFixedAssetDepreciation = activeDocType === 'fixed-asset-depreciation';
    const isGoodsReceipt = activeDocType === 'goods-receipt';
    const isSale = activeDocType === 'sale';
    const isCashConversion = activeDocType === 'cash-conversion';
    const isRegionTransfer = activeDocType === 'region-transfer';
    const isProfitDistribution = activeDocType === 'profit-distribution';
    const isInvestorOffset = activeDocType === 'investor-offset';
    const isLivestockReceipt = activeDocType === 'livestock-receipt';
    const isLivestockExpense = activeDocType === 'livestock-expense';
    const isLivestockProductExpense = activeDocType === 'livestock-product-expense';
    const isLivestockSale = activeDocType === 'livestock-sale';
    const isLivestockGrazing = activeDocType === 'livestock-grazing';
    const isCargoTrip = activeDocType === 'cargo-trip';
    const isCargoTripExpense = activeDocType === 'cargo-trip-expense';
    const label = isGoodsReceipt || isSale
      ? `${amountFormatter.format(row.total_amount)} ${row.currency_name}`
      : isInvestorOffset
      ? `${amountFormatter.format(Math.abs(Number(row.amount)))} ${row.currency_name}`
      : isOpeningBalance || isOpeningDebt || isProfitDistribution || isFixedAssetDepreciation
      ? `${amountFormatter.format(row.amount)} ${row.currency_name}`
      : isInvestorOpeningBalance || isFixedAssetOpeningBalance || isFixedAssetPurchase
      ? `${amountFormatter.format(row.amount)}`
      : isCashConversion
      ? `${amountFormatter.format(row.from_amount)} ${row.from_currency_name}`
      : isRegionTransfer
      ? `${amountFormatter.format(row.amount)} ${row.currency_name}`
      : isLivestockReceipt
      ? `${amountFormatter.format(row.total_amount)} ${row.currency_name}`
      : isLivestockExpense || isLivestockProductExpense
      ? `${amountFormatter.format(row.total_amount)}`
      : isLivestockSale
      ? `${amountFormatter.format(row.sale_amount)}`
      : isLivestockGrazing
      ? `${row.hours} soatlik`
      : isCargoTrip || isCargoTripExpense
      ? `${amountFormatter.format(row.amount)} ${row.currency_name || ''}`
      : `${amountFormatter.format(row.amount)} so'mlik`;
    if (!(await showConfirm(`${label} hujjat o'chirilsinmi?`))) return;
    try {
      const endpoint = isOpeningDebt
        ? '/api/counterparty-debts'
        : isInvestorOpeningBalance
        ? '/api/investor-opening-balances'
        : isFixedAssetOpeningBalance
        ? '/api/fixed-asset-opening-balances'
        : isFixedAssetPurchase
        ? '/api/fixed-asset-purchases'
        : isFixedAssetDepreciation
        ? '/api/fixed-asset-depreciations'
        : isGoodsReceipt
        ? '/api/goods-receipts'
        : isSale
        ? '/api/sales'
        : isCashConversion
        ? '/api/cash-conversions'
        : isRegionTransfer
        ? '/api/region-transfers'
        : isProfitDistribution
        ? '/api/profit-distributions'
        : isInvestorOffset
        ? '/api/investor-offsets'
        : isLivestockReceipt
        ? '/api/livestock-receipts'
        : isLivestockExpense
        ? '/api/livestock-expenses'
        : isLivestockProductExpense
        ? '/api/livestock-product-expenses'
        : isLivestockSale
        ? '/api/livestock-sales'
        : isLivestockGrazing
        ? '/api/livestock-grazing-logs'
        : isCargoTrip
        ? '/api/cargo-trips'
        : isCargoTripExpense
        ? '/api/cargo-trip-expenses'
        : isOpeningBalance
        ? '/api/cash-opening-balances'
        : '/api/cash-transactions';
      await apiRequest(`${endpoint}/${row.id}`, { method: 'DELETE' });
      if (isGoodsReceipt || isSale) {
        await Promise.all([loadDocList(), loadProductStock()]);
      } else if (
        isOpeningDebt ||
        isInvestorOpeningBalance ||
        isFixedAssetOpeningBalance ||
        isFixedAssetPurchase ||
        isFixedAssetDepreciation ||
        isProfitDistribution ||
        isInvestorOffset ||
        isLivestockReceipt ||
        isLivestockExpense ||
        isLivestockProductExpense ||
        isLivestockSale ||
        isLivestockGrazing ||
        isCargoTrip ||
        isCargoTripExpense
      ) {
        await loadDocList();
      } else {
        await Promise.all([loadDocList(), refreshDashboard()]);
      }
    } catch (error) {
      alert(error.message);
    }
  }
}

const LIVESTOCK_NO_EDIT_DOC_TYPES = new Set(['livestock-sale', 'livestock-grazing', 'livestock-mating', 'livestock-birth']);

async function handleDocListDblClick(event) {
  if (event.target.closest('[data-doc-action]')) return;
  if (!canDo('edit')) return;
  if (LIVESTOCK_NO_EDIT_DOC_TYPES.has(activeDocType)) return;
  const li = event.target.closest('li');
  if (!li || !li.dataset.key) return;
  const row = currentDocRows.find((r) => r._key === li.dataset.key);
  if (!row) return;
  await openDocForm(row);
}

let currentViewName = 'dashboard';

// Sahifa yangilanganda (F5) foydalanuvchi doim Dashboard'ga qaytib
// qolmasligi uchun oxirgi ochiq turgan bo'lim localStorage'da saqlanadi.
const LAST_VIEW_STORAGE_KEY = 'kassa-pro-last-view';

function setActiveView(viewName) {
  currentViewName = viewName;
  try {
    localStorage.setItem(LAST_VIEW_STORAGE_KEY, viewName);
  } catch (error) {
    // localStorage yo'q yoki to'lib qolgan bo'lsa - e'tiborsiz qoldiriladi.
  }

  if (viewName === 'documents' && OPENING_DOC_TYPES.has(activeDocType)) {
    switchDocType('payment-supplier');
  } else if (viewName === 'settings' && !OPENING_DOC_TYPES.has(activeDocType)) {
    switchDocType('opening-balance');
  }

  navItems.forEach((item) => {
    item.classList.toggle('active', item.dataset.view === viewName);
  });

  viewPanels.forEach((panel) => {
    panel.classList.toggle('active', panel.id === `view-${viewName}`);
  });
}

async function refreshCurrentView() {
  refreshBtns.forEach((btn) => btn.classList.add('spinning'));
  try {
    if (currentViewName === 'documents' || currentViewName === 'settings') {
      await loadDocList();
    } else if (currentViewName === 'data') {
      await loadActiveResourceList();
    } else if (currentViewName === 'reports') {
      if (activeReportsTab === 'balance') {
        await loadFinancialBalance();
      } else if (activeReportsTab === 'cashflow') {
        await loadCashFlowTimeline();
      } else if (activeReportsTab === 'livestock') {
        await loadLivestockBatchesReport();
      } else if (activeReportsTab === 'breeding') {
        await loadLivestockBreedingReport();
      } else if (activeReportsTab === 'animals') {
        await loadLivestockAnimalsReport();
      } else if (activeReportsTab === 'pedigree') {
        await loadLivestockPedigree();
      } else if (activeReportsTab === 'product-ledger') {
        await loadProductLedger();
      } else if (activeReportsTab === 'cash-ledger') {
        await loadCashLedger();
      } else {
        await Promise.all([
          loadRegionBalances(),
          loadCounterpartyBalances(),
          loadRegionCashflow(),
          loadRegionKassaReconciliation(),
          loadProductStock(),
        ]);
      }
    } else {
      await refreshDashboard();
    }
  } finally {
    refreshBtns.forEach((btn) => btn.classList.remove('spinning'));
  }
}

function setLoginError(message) {
  if (loginErrorEl) loginErrorEl.textContent = message;
}

// Kirish va ro'yxatdan o'tish formalarining har birida o'z parol maydoni va
// "ko'zcha" tugmasi bor - shuning uchun qaysisi ustida ishlash kerakligi
// parametr orqali beriladi.
function togglePasswordVisibility(input, toggleButton) {
  if (!input || !toggleButton) return;
  const isVisible = input.type === 'text';
  input.type = isVisible ? 'password' : 'text';
  toggleButton.setAttribute('aria-pressed', String(!isVisible));
  toggleButton.setAttribute('aria-label', isVisible ? 'Parolni ko‘rsatish' : 'Parolni yashirish');
}

function openSidebar() {
  sidebar?.classList.add('open');
  sidebarOverlay?.classList.add('visible');
  menuToggle?.setAttribute('aria-expanded', 'true');
  menuToggle?.setAttribute('aria-label', 'Menyuni yopish');
}

function closeSidebar() {
  sidebar?.classList.remove('open');
  sidebarOverlay?.classList.remove('visible');
  menuToggle?.setAttribute('aria-expanded', 'false');
  menuToggle?.setAttribute('aria-label', 'Menyuni ochish');
}

function toggleSidebarCollapse() {
  if (!sidebar) return;
  const collapsed = sidebar.classList.toggle('collapsed');
  menuToggle?.setAttribute('aria-expanded', String(!collapsed));
  menuToggle?.setAttribute('aria-label', collapsed ? 'Menyuni yoyish' : 'Menyuni yig‘ish');
}

function handleMenuToggleClick() {
  if (mobileBreakpoint.matches) {
    if (sidebar?.classList.contains('open')) {
      closeSidebar();
    } else {
      openSidebar();
    }
  } else {
    toggleSidebarCollapse();
  }
}

function openProfileDropdown() {
  loadAccountSwitcher();
  profileDropdown?.classList.add('open');
  userAvatarButton?.setAttribute('aria-expanded', 'true');
}

function closeProfileDropdown() {
  profileDropdown?.classList.remove('open');
  userAvatarButton?.setAttribute('aria-expanded', 'false');
}

function toggleProfileDropdown() {
  if (profileDropdown?.classList.contains('open')) {
    closeProfileDropdown();
  } else {
    openProfileDropdown();
  }
}

async function handleLoginSubmit(event) {
  event.preventDefault();

  const enteredLogin = loginInput?.value.trim() || '';
  const enteredPassword = passwordInput?.value.trim() || '';

  if (!enteredLogin || !enteredPassword) {
    setLoginError('Iltimos, login va parolni kiriting.');
    return;
  }

  if (loginSubmitButton) loginSubmitButton.disabled = true;

  try {
    const { displayName, profile } = await apiRequest('/api/login', {
      method: 'POST',
      body: JSON.stringify({ login: enteredLogin, password: enteredPassword, addAccount: addingAccount }),
    });
    if (addingAccount) {
      window.location.reload();
      return;
    }
    setCurrentUser(displayName, profile);
    showApp();
    setLoginError('');
    await loadAppData();
  } catch (error) {
    setLoginError(error.message);
    if (passwordInput) passwordInput.value = '';
    loginInput?.focus();
  } finally {
    if (loginSubmitButton) loginSubmitButton.disabled = false;
  }
}

async function handleRegisterSubmit(event) {
  event.preventDefault();

  const companyName = registerCompanyInput?.value.trim() || '';
  const displayName = registerNameInput?.value.trim() || '';
  const enteredLogin = registerLoginInput?.value.trim() || '';
  // Parol ham trim qilinadi - kirish formasi ham shunday qiladi, aks holda
  // oxirida bo'sh joy bilan ro'yxatdan o'tgan odam keyin kira olmay qolardi.
  const enteredPassword = registerPasswordInput?.value.trim() || '';
  const baseCurrencyId = registerCurrencySelect?.value || '';

  if (!companyName || !displayName || !enteredLogin || !enteredPassword) {
    setLoginError('Kompaniya nomi, ism, login va parolni kiriting.');
    return;
  }
  if (!baseCurrencyId) {
    setLoginError('Kompaniya qaysi valyutada ish yuritishini tanlang.');
    return;
  }

  if (registerSubmitButton) registerSubmitButton.disabled = true;

  try {
    const { displayName: createdName, profile } = await apiRequest('/api/register', {
      method: 'POST',
      body: JSON.stringify({
        companyName,
        displayName,
        login: enteredLogin,
        password: enteredPassword,
        baseCurrencyId: Number(baseCurrencyId),
      }),
    });
    // Server ro'yxatdan o'tgan zahoti sessiyani ochib beradi - qaytadan
    // kirish shart emas, to'g'ridan-to'g'ri ilovaga o'tamiz.
    setCurrentUser(createdName, profile);
    showApp();
    setLoginError('');
    await loadAppData();
  } catch (error) {
    setLoginError(error.message);
    if (registerPasswordInput) registerPasswordInput.value = '';
  } finally {
    if (registerSubmitButton) registerSubmitButton.disabled = false;
  }
}

function initializeEvents() {
  loginForm?.addEventListener('submit', handleLoginSubmit);
  registerForm?.addEventListener('submit', handleRegisterSubmit);
  authSwitchButton?.addEventListener('click', () => {
    setAuthMode(registerForm?.classList.contains('hidden') ? 'register' : 'login');
  });
  logoutButton?.addEventListener('click', () => {
    closeProfileDropdown();
    signOut();
  });
  addAccountButton?.addEventListener('click', () => {
    closeProfileDropdown();
    startAddAccount();
  });
  addAccountCancelButton?.addEventListener('click', cancelAddAccount);
  profileAccountsListEl?.addEventListener('click', (event) => {
    const button = event.target.closest('.account-switch-btn');
    if (button) switchAccount(Number(button.dataset.userId), button);
  });
  passwordToggle?.addEventListener('click', () => togglePasswordVisibility(passwordInput, passwordToggle));
  registerPasswordToggle?.addEventListener('click', () =>
    togglePasswordVisibility(registerPasswordInput, registerPasswordToggle)
  );

  menuToggle?.addEventListener('click', handleMenuToggleClick);
  sidebarOverlay?.addEventListener('click', closeSidebar);

  userAvatarButton?.addEventListener('click', (event) => {
    event.stopPropagation();
    toggleProfileDropdown();
  });
  document.addEventListener('click', (event) => {
    if (!profileDropdown?.classList.contains('open')) return;
    if (event.target.closest('#profile-dropdown') || event.target.closest('#user-avatar-btn')) return;
    closeProfileDropdown();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeSidebar();
      closeProfileDropdown();
      closeDataForm();
      closeBalanceStatement();
    }
  });

  document.querySelector('.nav-menu')?.addEventListener('click', (event) => {
    const button = event.target.closest('.nav-item');
    if (!button) return;
    setActiveView(button.dataset.view);
    closeSidebar();
  });

  dataSubtabsEl?.addEventListener('click', (event) => {
    const button = event.target.closest('.subtab');
    if (!button) return;
    switchDataResource(button.dataset.resource);
  });
  dataAddBtn?.addEventListener('click', () => openDataForm(null));
  dataShowPassiveToggleEl?.addEventListener('change', () => {
    showPassiveItems = !!dataShowPassiveToggleEl.checked;
    loadActiveResourceList();
  });
  dataFormCancelBtn?.addEventListener('click', closeDataForm);
  dataModalCloseBtn?.addEventListener('click', closeDataForm);
  dataFormEl?.addEventListener('submit', handleDataFormSubmit);
  dataListEl?.addEventListener('click', handleDataListClick);

  refreshBtns.forEach((btn) => btn.addEventListener('click', refreshCurrentView));

  [docSubtabsElMain, docSubtabsElSettings].forEach((el) => {
    el?.addEventListener('click', (event) => {
      const button = event.target.closest('.doc-type-card');
      if (!button) return;
      switchDocType(button.dataset.doctype);
    });
  });
  [docAddBtnMain, docAddBtnSettings].forEach((el) => el?.addEventListener('click', () => openDocForm(null)));
  wireDocFilters();
  [docListElMain, docListElSettings].forEach((el) => {
    el?.addEventListener('click', handleDocListClick);
    el?.addEventListener('dblclick', handleDocListDblClick);
  });

  reportsSubtabsEl?.addEventListener('click', (event) => {
    const button = event.target.closest('.doc-type-card');
    if (!button) return;
    switchReportsTab(button.dataset.report);
  });

  productLedgerTableBodyEl?.addEventListener('click', (event) => {
    const button = event.target.closest('.report-table-link');
    if (!button) return;
    openProductLedgerDocument(button.dataset.docType, button.dataset.docId);
  });

  balanceStatementModalCloseBtn?.addEventListener('click', closeBalanceStatement);
  balanceStatementCloseBtn?.addEventListener('click', closeBalanceStatement);
  balanceStatementPrintBtn?.addEventListener('click', () => window.print());
  balanceStatementModalOverlay?.addEventListener('click', (event) => {
    if (event.target === balanceStatementModalOverlay) closeBalanceStatement();
  });
}

const KNOWN_VIEW_NAMES = new Set(['dashboard', 'documents', 'data', 'reports', 'settings']);

// URL query orqali (masalan ?login=...&password=...) kelgan hisob
// ma'lumotlari xavfsiz emas - brauzer tarixi/manzil satrida ochiq
// ko'rinib qolmasligi uchun ularni o'qib olib, DARHOL manzil satridan
// olib tashlaymiz (history.replaceState), keyin shu bilan avtomatik
// kirishga urinib ko'ramiz.
function extractAndScrubUrlCredentials() {
  const url = new URL(window.location.href);
  const hasLogin = url.searchParams.has('login');
  const hasPassword = url.searchParams.has('password');
  if (!hasLogin && !hasPassword) return null;

  const login = url.searchParams.get('login') || '';
  const password = url.searchParams.get('password') || '';
  url.searchParams.delete('login');
  url.searchParams.delete('password');
  const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
  window.history.replaceState(null, '', cleanUrl);

  return login && password ? { login, password } : null;
}

async function initializeApp() {
  initializeEvents();

  const urlCredentials = extractAndScrubUrlCredentials();
  if (urlCredentials) {
    try {
      const { displayName, profile } = await apiRequest('/api/login', {
        method: 'POST',
        body: JSON.stringify(urlCredentials),
      });
      setCurrentUser(displayName, profile);
      showApp();
      await loadAppData();
      return;
    } catch (error) {
      // Avtomatik kirish muvaffaqiyatsiz bo'lsa - oddiy login ekraniga tushamiz.
    }
  }

  let lastView = null;
  try {
    lastView = localStorage.getItem(LAST_VIEW_STORAGE_KEY);
  } catch (error) {
    // localStorage yo'q bo'lsa - e'tiborsiz qoldiriladi.
  }
  setActiveView(lastView && KNOWN_VIEW_NAMES.has(lastView) ? lastView : 'dashboard');

  try {
    const session = await apiRequest('/api/session');
    // Serverda ochiq ro'yxatdan o'tish o'chirilgan bo'lsa
    // (ALLOW_PUBLIC_REGISTRATION=false) havolani umuman ko'rsatmaymiz -
    // bosilsa ham 403 qaytadi.
    authSwitchEl?.classList.toggle('hidden', !session.registrationEnabled);
    // Valyutalar ro'yxati sessiya bilan birga keladi - ro'yxatdan o'tayotgan
    // odam hali tizimga kirmagani uchun /api/currencies dan olib bo'lmaydi.
    if (registerCurrencySelect && Array.isArray(session.currencies)) {
      registerCurrencySelect.insertAdjacentHTML(
        'beforeend',
        session.currencies.map((c) => html`<option value="${c.id}">${c.name}</option>`).join('')
      );
    }
    if (session.authenticated) {
      setCurrentUser(session.displayName, session.profile);
      showApp();
      await loadAppData();
      return;
    }
  } catch (error) {
    // Fall through to the login screen if the session check fails.
  }

  // resetForm: false - foydalanuvchi sessiya tekshiruvi tugagunicha yozib
  // ulgurgan bo'lishi mumkin (showLogin izohiga qarang).
  showLogin({ resetForm: false });
}

initializeApp();
