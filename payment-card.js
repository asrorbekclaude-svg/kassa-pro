// Yangi Kirim/Chiqim to'lovi haqida kontragentga Telegram orqali yuboriladigan
// bildirishnoma kartasi - kassa chekiga o'xshash "kvitansiya" dizayni (PNG
// rasm sifatida, chunki teshiklangan chek chekkasi, shtamp va monospace
// shrift kabi elementlar oddiy Telegram matn formatlashda chizib bo'lmaydi).
// Satori (brauzersiz HTML->SVG) + Resvg (SVG->PNG) ishlatiladi.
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

function formatSigned(value) {
  return value >= 0 ? `+ ${formatAmount(value)}` : `− ${formatAmount(Math.abs(value))}`;
}

function divider(style) {
  return el('div', { display: 'flex', width: '100%', height: 1, borderTop: `1px dashed ${COLORS.border}`, margin: '16px 0', ...style }, []);
}

function infoRow(label, value) {
  return el('div', { display: 'flex', flexDirection: 'row', justifyContent: 'space-between', padding: '3px 0' }, [
    el('div', { display: 'flex', fontSize: 14, color: COLORS.muted, letterSpacing: 1 }, label),
    el('div', { display: 'flex', fontSize: 15, fontWeight: 700, color: COLORS.text }, value),
  ]);
}

async function renderPaymentCardPng({
  invoiceNumber,
  date,
  counterpartyName,
  docType, // 'kirim' | 'chiqim'
  amount,
  currencyName,
  companyName,
  oldBalance, // shu tranzaksiyadan OLDINGI qarz/haqdorlik holati (ishorali)
  newBalance, // shu tranzaksiyadan KEYINGI holat (ishorali)
  note,
}) {
  const width = 480;
  const directionLabel = docType === 'kirim' ? 'Kirim' : 'Chiqim';
  const paymentDelta = newBalance != null && oldBalance != null ? newBalance - oldBalance : null;

  const cardChildren = [
    el('div', { display: 'flex', flexDirection: 'column', alignItems: 'center' }, [
      el(
        'div',
        { display: 'flex', fontSize: 24, fontWeight: 700, letterSpacing: 2, color: COLORS.text, textTransform: 'uppercase' },
        companyName || ''
      ),
      el(
        'div',
        { display: 'flex', fontSize: 12, letterSpacing: 4, color: COLORS.muted, marginTop: 6, textTransform: 'uppercase' },
        "To'lov kvitansiyasi"
      ),
    ]),
    divider(),
    el('div', { display: 'flex', flexDirection: 'column' }, [
      infoRow('FAKTURA', `#${invoiceNumber}`),
      infoRow('SANA', date),
      infoRow('KONTRAGENT', counterpartyName),
      infoRow('TURI', directionLabel),
    ]),
    divider(),
    el('div', { display: 'flex', flexDirection: 'column', alignItems: 'center' }, [
      el('div', { display: 'flex', fontSize: 12, letterSpacing: 3, color: COLORS.muted, textTransform: 'uppercase' }, 'Summa'),
      el(
        'div',
        { display: 'flex', fontSize: 46, fontWeight: 700, letterSpacing: 2, color: COLORS.text, marginTop: 6 },
        formatAmount(amount)
      ),
      el('div', { display: 'flex', fontSize: 13, color: COLORS.muted, marginTop: 4, textTransform: 'uppercase' }, currencyName),
    ]),
  ];

  if (newBalance != null && newBalance !== 0) {
    const owesUs = newBalance > 0;
    cardChildren.push(divider());
    if (oldBalance != null && paymentDelta != null) {
      cardChildren.push(
        el('div', { display: 'flex', flexDirection: 'column' }, [
          el('div', { display: 'flex', flexDirection: 'row', justifyContent: 'space-between', padding: '3px 0' }, [
            el('div', { display: 'flex', fontSize: 13, color: COLORS.muted }, 'ESKI QARZ'),
            el('div', { display: 'flex', fontSize: 14, color: COLORS.muted }, formatSigned(oldBalance)),
          ]),
          el('div', { display: 'flex', flexDirection: 'row', justifyContent: 'space-between', padding: '3px 0' }, [
            el('div', { display: 'flex', fontSize: 13, color: COLORS.muted }, "TO'LOV"),
            el('div', { display: 'flex', fontSize: 14, color: COLORS.muted }, formatSigned(paymentDelta)),
          ]),
        ])
      );
    }
    cardChildren.push(
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'row',
          justifyContent: 'space-between',
          marginTop: 10,
          paddingTop: 12,
          borderTop: `1px solid ${COLORS.text}`,
        },
        [
          el('div', { display: 'flex', fontSize: 17, fontWeight: 700, color: COLORS.text }, owesUs ? 'HAQQIM' : 'QARZIM'),
          el(
            'div',
            { display: 'flex', fontSize: 17, fontWeight: 700, color: owesUs ? COLORS.danger : COLORS.success },
            formatAmount(Math.abs(newBalance))
          ),
        ]
      )
    );
  }

  if (note) {
    cardChildren.push(divider());
    cardChildren.push(
      el('div', { display: 'flex', flexDirection: 'column', gap: 4 }, [
        el('div', { display: 'flex', fontSize: 13, color: COLORS.muted, letterSpacing: 1 }, 'IZOH'),
        el('div', { display: 'flex', fontSize: 14, color: COLORS.text }, note),
      ])
    );
  }

  cardChildren.push(
    el('div', { display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 28 }, [
      el(
        'div',
        {
          display: 'flex',
          border: `3px solid ${COLORS.danger}`,
          borderRadius: 6,
          padding: '8px 22px',
          transform: 'rotate(-8deg)',
          color: COLORS.danger,
          fontSize: 20,
          fontWeight: 700,
          letterSpacing: 3,
        },
        "TO'LANDI"
      ),
    ])
  );

  cardChildren.push(
    el('div', { display: 'flex', justifyContent: 'center', marginTop: 22, fontSize: 12, color: COLORS.muted, letterSpacing: 2 }, '*** RAHMAT ***')
  );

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
    cardChildren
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

module.exports = { renderPaymentCardPng };
