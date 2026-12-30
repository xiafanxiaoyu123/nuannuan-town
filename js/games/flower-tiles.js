// 棋盘和心愿单共用六种剪影。即使花格只有 40px，也能凭花瓣轮廓区分相近的颜色。
const leaves = `
  <path d="M32 32v24" stroke="#358877" stroke-width="5" stroke-linecap="round"/>
  <path fill="#52b980" stroke="#2f906a" stroke-width="2" d="M33 56Q15 57 12 43Q28 40 33 56M32 55Q34 41 52 39Q49 54 32 55"/>
  <path fill="none" stroke="#acf0ae" stroke-linecap="round" stroke-width="2.5" d="M16 46l10 5m13-2 8-6"/>`;

function starburst(count, petal) {
  return Array.from({ length: count }, (_, i) =>
    `<g transform="rotate(${i * 360 / count} 32 25)">${petal}</g>`).join('');
}

const blooms = {
  rose: `
    <path fill="#e64775" stroke="#bb395d" stroke-width="2.4" d="M32 43Q7 42 10 21Q7 10 22 11Q26 0 39 8Q54 4 54 21Q59 38 32 43Z"/>
    <path fill="#ff86a4" d="M12 19Q18 10 29 16Q28 5 43 10Q53 13 47 25Q39 34 26 30Z"/>
    <path fill="none" stroke="#c42f63" stroke-width="4" stroke-linejoin="round" d="M18 19Q39 38 43 18Q33 11 27 21L34 23"/>
    <path fill="#fc668a" d="M13 22Q23 31 40 31Q23 48 13 22"/>
    <path fill="none" stroke="#ffe2ea" stroke-linecap="round" stroke-width="3" d="M17 16l6-1m9-2 5-1"/>`,
  daisy: `
    ${starburst(8, '<ellipse cx="32" cy="13" rx="6.8" ry="11" fill="#fffdf1" stroke="#d9aa58" stroke-width="1.7"/>')}
    <circle cx="32" cy="25" r="10.4" fill="#ffbe36" stroke="#e59817" stroke-width="2"/>
    <ellipse cx="29" cy="22" rx="4.2" ry="2.5" fill="#fff6a0"/>`,
  tulip: `
    <path fill="#ffad42" stroke="#d96d32" stroke-width="2.5" stroke-linejoin="round" d="M32 42Q10 40 14 8L24 15L32 4L40 15L51 7Q55 39 32 42Z"/>
    <path fill="#f47537" d="M14 11Q34 18 41 39Q14 45 14 11"/>
    <path fill="#ff9254" d="M51 10Q37 17 24 39Q49 44 51 10"/>
    <path fill="none" stroke="#ffe29b" stroke-linecap="round" stroke-width="3.2" d="M19 18Q18 26 23 31M46 17L39 23"/>`,
  lavender: `
    <path d="M32 43V15" stroke="#478266" stroke-width="4"/>
    <g fill="#a572ed" stroke="#7447b5" stroke-width="2.2">
      <ellipse cx="32" cy="11" rx="6.3" ry="9"/>
      ${[18, 29, 40].map(y => `
        <ellipse cx="25" cy="${y}" rx="9.5" ry="5.7" transform="rotate(32 25 ${y})"/>
        <ellipse cx="39" cy="${y}" rx="9.5" ry="5.7" transform="rotate(-32 39 ${y})"/>`).join('')}
    </g>
    <path stroke="#efd7ff" stroke-linecap="round" stroke-width="3" d="M31 7v2m-10 7 3 2m-3 9 3 2m-3 9 3 2"/>`,
  sunflower: `
    ${starburst(12, '<path fill="#ffcf36" stroke="#db8f1b" stroke-linejoin="round" stroke-width="1.8" d="M32 22Q19 13 32 1Q45 13 32 22"/>')}
    <circle cx="32" cy="25" r="13" fill="#93502d" stroke="#f89c13" stroke-width="2"/>
    ${starburst(7, '<circle cx="32" cy="17" r="1.7" fill="#efb463"/>')}
    <circle cx="32" cy="25" r="2" fill="#e8a14e"/>`,
  bluebell: `
    <path d="M15 19Q13 6 30 11Q51 6 46 19M30 10L33 41" fill="none" stroke="#358877" stroke-width="3.8" stroke-linecap="round"/>
    <path d="M13 33l-2 5m39-4 1 5" stroke="#e89235" stroke-width="4" stroke-linecap="round"/>
    <g stroke="#2e79c1" stroke-width="2.3" stroke-linejoin="round">
      <path fill="#64bffa" d="M5 31Q11 8 20 15Q30 19 26 37L18 32L11 35Z"/>
      <path fill="#3e9be7" d="M35 36Q34 13 44 14Q54 12 60 31L52 35L46 32Z"/>
    </g>
    <path d="M17 19l-4 7m30-7-2 7" stroke="#c7f6ff" stroke-width="4" stroke-linecap="round"/>`,
};

export const flowerTileArt = Object.freeze(Object.fromEntries(Object.entries(blooms).map(([id, bloom]) => [
  id, 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><ellipse cx="32" cy="58" rx="17" ry="3.2" fill="#b86b8c" opacity=".2"/>${leaves}${bloom}</svg>`),
])));
