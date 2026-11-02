// /qoldiq buyrug'iga javoban kontragentga yuboriladigan joriy qarz/haqdorlik
// holati kartasi - payment-card.js bilan bir xil "kvitansiya" uslubi
// (monospace shrift, nuqtali ajratgichlar), lekin soddaroq: faqat kontragent
// nomi va har bir valyuta bo'yicha yakuniy holat.
const satori = require('satori').default;
const { Resvg } = require('@resvg/resvg-js');
const fs = require('fs');
const path = require('path');

const FONTS_DIR = path.join(__dirname, 'node_modules/dejavu-fonts-ttf/ttf');
const monoRegular = fs.readFileSync(path.join(FONTS_DIR, 'DejaVuSansMono.ttf'));
const monoBold = fs.readFileSync(path.join(FONTS_DIR, 'DejaVuSansMono-Bold.ttf'));

const COLORS = {
  text: '#1a1a1a',
  muted: '#8a8a8a',
  border: 'rgba(0,0,0,0.15)',
  danger: '#8b2f2f',
  success: '#2f6b3a',
};

function el(type, style, children) {
  return { type, props: { style, children } };
}

function formatAmount(value) {
  return Number(value).toLocaleString('en-US').replace(/,/g, ' ');
}

function divider() {
  return el('div', { display: 'flex', width: '100%', height: 1, borderTop: `1px dashed ${COLORS.border}`, margin: '16px 0' }, []);
}

async function renderBalanceCardPng({ companyName, counterpartyName, rows }) {
  const width = 480;

  const children = [
    el('div', { display: 'flex', flexDirection: 'column', alignItems: 'center' }, [
      el('div', { display: 'flex', fontSize: 13, letterSpacing: 3, color: COLORS.muted, textTransform: 'uppercase' }, 'Kontragent'),
      el('div', { display: 'flex', fontSize: 26, fontWeight: 700, color: COLORS.text, marginTop: 8 }, counterpartyName),
    ]),
    divider(),
  ];

  if (!rows.length) {
    children.push(
      el(
        'div',
        { display: 'flex', justifyContent: 'center', fontSize: 15, color: COLORS.muted, padding: '10px 0' },
        "Joriy qarz yoki haqdorlik yo'q"
      )
    );
  } else {
    children.push(
      el(
        'div',
        { display: 'flex', justifyContent: 'center', fontSize: 13, letterSpacing: 3, color: COLORS.muted, textTransform: 'uppercase' },
        'Yakuniy holat'
      )
    );
    rows.forEach((row, index) => {
      const owesUs = Number(row.balance) > 0;
      const statusLabel = owesUs ? `${companyName} haqdor` : `${companyName} qarzdor`;
      children.push(
        el('div', { display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: index === 0 ? 14 : 24 }, [
          el(
            'div',
            { display: 'flex', fontSize: 16, fontWeight: 700, letterSpacing: 1, color: owesUs ? COLORS.danger : COLORS.success, textTransform: 'uppercase' },
            statusLabel
          ),
          el('div', { display: 'flex', flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 8 }, [
            el('div', { display: 'flex', fontSize: 38, fontWeight: 700, color: COLORS.text }, formatAmount(Math.abs(row.balance))),
            el('div', { display: 'flex', fontSize: 14, color: COLORS.muted }, row.currencyName),
          ]),
        ])
      );
    });
  }

  const card = el(
    'div',
    {
      display: 'flex',
      flexDirection: 'column',
      width,
      backgroundColor: '#ffffff',
      borderRadius: 20,
      padding: '34px 28px 30px',
      fontFamily: 'mono',
      boxShadow: '0 10px 26px rgba(0,0,0,0.18)',
    },
    children
  );

  const svg = await satori(card, {
    width,
    fonts: [
      { name: 'mono', data: monoRegular, weight: 400, style: 'normal' },
      { name: 'mono', data: monoBold, weight: 700, style: 'normal' },
    ],
  });

  const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: width * 2 } });
  return resvg.render().asPng();
}

module.exports = { renderBalanceCardPng };
