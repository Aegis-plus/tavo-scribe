const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const pen = (s, c) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3.5h8.5L19 8v5M6 3.5v17h5M14.5 3.5V8H19M9 9h2.5M9 12.5h5M14 20.5l.6-2.6 5-5 2 2-5 5z"/></svg>`;
  const shot = async (size, body, path) => {
    const p = await b.newPage({ viewport: { width: size, height: size } });
    await p.setContent(`<style>*{margin:0}body{width:${size}px;height:${size}px;display:grid;place-items:center}</style>${body}`);
    await p.screenshot({ path, omitBackground: true }); await p.close();
  };
  await shot(128, pen(120, '#4d9cb5'), __dirname + '/../plugin/icons/action.png');
  await shot(512, `<style>body{background:#17607a}</style>${pen(300, '#ffffff')}`, __dirname + '/../plugin/cover.png');
  await b.close();
})();
