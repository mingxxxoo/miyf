-- Editable static SVGs for V44 icons. Preserve existing uploaded resources.
ALTER TABLE ingredient_icon ADD COLUMN image_svg TEXT;
CREATE UNIQUE INDEX uq_ingredient_icon_svg_path ON ingredient_icon(image_path) WHERE image_svg IS NOT NULL;

UPDATE ingredient_icon AS icon
SET image_path = seed.path, image_svg = seed.svg
FROM (VALUES
    ('番茄', '/r/ingredient-icons/v1/1.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <circle fill="#e54833" cx="16" cy="18" r="12"/>
  <path fill="#438349" d="M16 8L22 4L21 9L27 12L18 12L15 16L13 11L6 11L12 7L11 3Z"/>
  <path fill="none" stroke="#ffab80" stroke-width="2" d="M8 16L7 20"/>
</svg>'),
    ('白菜', '/r/ingredient-icons/v1/2.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#83b948" d="M14 29C-4 19 0 5 11 11Q11 -2 21 4L22 13Q37 8 25 24Z"/>
  <path fill="none" stroke="#e0f1b0" stroke-width="2" d="M13 29L17 10M14 22L8 16M15 24L24 17"/>
</svg>'),
    ('西兰花', '/r/ingredient-icons/v1/3.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#8bbd57" d="M12 29L11 19L5 13L9 10L16 17L24 10L27 15L20 21L20 29Z"/>
  <circle fill="#428749" cx="9" cy="13" r="7"/>
  <circle fill="#347946" cx="23" cy="13" r="7"/>
  <circle fill="#61a252" cx="16" cy="9" r="7"/>
</svg>'),
    ('黄瓜', '/r/ingredient-icons/v1/4.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#458d48" d="M3 22L20 4C27 -2 34 8 27 14L11 29Q1 32 3 22"/>
  <path fill="none" stroke="#a7d66a" stroke-width="2" d="M9 22L23 8"/>
  <circle fill="#cce589" cx="23" cy="23" r="7"/>
  <circle fill="#609846" cx="23" cy="23" r="3"/>
</svg>'),
    ('茄子', '/r/ingredient-icons/v1/5.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#81489a" d="M4 20C12 19 12 5 22 6C36 9 19 32 7 29Q0 28 4 20"/>
  <path fill="#438349" d="M15 9L22 4L28 1L30 4L26 7L27 15L21 10L17 13Z"/>
</svg>'),
    ('辣椒', '/r/ingredient-icons/v1/6.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#dd3e2a" d="M2 28Q13 23 16 11C19 3 30 9 26 16Q21 30 2 28"/>
  <path fill="#438349" d="M16 11L19 6L24 6L27 1L30 3L27 8L28 15L22 11L20 14Z"/>
</svg>'),
    ('胡萝卜', '/r/ingredient-icons/v1/7.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#f68328" d="M3 29Q8 1 20 10Q32 21 3 29"/>
  <path fill="none" stroke="#438349" stroke-width="2" d="M20 11L21 3M22 12L28 5M23 14L30 13"/>
  <path fill="none" stroke="#bf5121" stroke-width="2" d="M8 17L12 20M14 25L12 23"/>
</svg>'),
    ('白萝卜', '/r/ingredient-icons/v1/8.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#e1dec3" d="M3 29Q8 1 20 10Q32 21 3 29"/>
  <path fill="none" stroke="#438349" stroke-width="2" d="M20 11L21 3M22 12L28 5M23 14L30 13"/>
  <path fill="none" stroke="#fffdf2" stroke-width="2" d="M10 20L16 13"/>
</svg>'),
    ('土豆', '/r/ingredient-icons/v1/9.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#dca153" d="M4 14C12 0 29 3 29 14Q29 26 13 28Q-2 28 4 14"/>
  <circle fill="#a86b2e" cx="10" cy="18" r="2"/>
  <circle fill="#a86b2e" cx="20" cy="12" r="1.6"/>
  <circle fill="#a86b2e" cx="21" cy="21" r="1.3"/>
</svg>'),
    ('洋葱', '/r/ingredient-icons/v1/10.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#bb669a" d="M15 2C14 10 3 9 3 19C3 33 29 33 29 19C29 9 18 10 17 2Z"/>
  <path fill="none" stroke="#f2bade" stroke-width="2" d="M14 10Q5 21 14 27M18 10Q27 21 18 27"/>
</svg>'),
    ('葱', '/r/ingredient-icons/v1/11.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#4d9b55" d="M7 26L10 3L15 4L14 13L20 2L24 4L18 16L28 9L30 13L12 28Z"/>
  <path fill="#d7eabd" d="M7 18L17 24L9 31L2 27Z"/>
</svg>'),
    ('姜', '/r/ingredient-icons/v1/12.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#dca64a" d="M4 25Q0 18 9 16L7 9Q7 3 14 5L17 12L22 5Q28 2 29 10L24 16Q33 22 24 25L17 21Q9 32 4 25"/>
  <path fill="none" stroke="#ffda86" stroke-width="2" d="M9 20L16 16M22 12L25 8"/>
</svg>'),
    ('大蒜', '/r/ingredient-icons/v1/13.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#e0c0ae" d="M14 2H18Q17 10 24 12C35 19 26 31 16 28C4 32 -2 17 8 12Q14 9 14 2"/>
  <path fill="#fff3dc" d="M16 7Q2 28 16 28Q30 28 16 7"/>
  <path fill="none" stroke="#bd8c83" stroke-width="2" d="M16 12V27"/>
</svg>'),
    ('蘑菇', '/r/ingredient-icons/v1/14.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#e1ba85" d="M12 14H20L23 29H9Z"/>
  <path fill="#a2633b" d="M2 19C2 -2 30 -2 30 19Q16 23 2 19"/>
  <path fill="none" stroke="#ffdca7" stroke-width="2" d="M12 9L20 15M19 9L12 15"/>
</svg>'),
    ('莲藕', '/r/ingredient-icons/v1/15.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <circle fill="#b97b48" cx="16" cy="16" r="14"/>
  <circle fill="#ffdfad" cx="16" cy="16" r="12"/>
  <circle fill="#ad7040" cx="16" cy="9" r="3"/>
  <circle fill="#ad7040" cx="9" cy="15" r="3"/>
  <circle fill="#ad7040" cx="23" cy="15" r="3"/>
  <circle fill="#ad7040" cx="12" cy="22" r="3"/>
  <circle fill="#ad7040" cx="20" cy="22" r="3"/>
</svg>'),
    ('南瓜', '/r/ingredient-icons/v1/16.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <circle fill="#ed7a1b" cx="11" cy="18" r="10"/>
  <circle fill="#ed7a1b" cx="21" cy="18" r="10"/>
  <path fill="#ffaf35" d="M16 6C6 6 6 30 16 30S26 6 16 6"/>
  <path fill="none" stroke="#438349" stroke-width="2" d="M16 8Q15 3 20 2"/>
</svg>'),
    ('豌豆', '/r/ingredient-icons/v1/17.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#438349" d="M2 27Q5 4 30 4Q25 29 2 27"/>
  <circle fill="#bada68" cx="10" cy="20" r="4"/>
  <circle fill="#bada68" cx="16" cy="14" r="4"/>
  <circle fill="#bada68" cx="23" cy="10" r="3"/>
</svg>'),
    ('猪肉', '/r/ingredient-icons/v1/18.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#cf5754" d="M3 10L27 4L30 23L6 29Z"/>
  <path fill="#ffe1b6" d="M4 14L28 8L29 12L5 18ZM5 22L29 16L30 20L6 26Z"/>
</svg>'),
    ('牛肉', '/r/ingredient-icons/v1/19.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#b7413c" d="M3 17C3 5 20 -1 28 10Q34 21 20 22Q16 32 7 28Q2 26 3 17"/>
  <circle fill="#fff4d4" cx="20" cy="12" r="5"/>
  <circle fill="#ca8364" cx="20" cy="12" r="2"/>
  <path fill="none" stroke="#ffc398" stroke-width="2" d="M8 23L10 15L15 17"/>
</svg>'),
    ('鸡腿', '/r/ingredient-icons/v1/20.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#efcf99" d="M15 20L8 28Q2 32 3 26Q-1 22 6 21L12 15Z"/>
  <path fill="#c96c2e" d="M9 18Q12 1 22 3C34 4 32 24 15 24Z"/>
  <path fill="none" stroke="#ffc87d" stroke-width="2" d="M16 12Q18 7 23 8"/>
</svg>'),
    ('鸡蛋', '/r/ingredient-icons/v1/21.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#d89250" d="M16 2C5 2 -3 30 16 30S27 2 16 2"/>
  <path fill="#ffe3ac" d="M15 3C7 3 0 26 15 26S23 3 15 3"/>
  <path fill="none" stroke="#fffbee" stroke-width="2" d="M10 12L9 16"/>
</svg>'),
    ('鱼', '/r/ingredient-icons/v1/22.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#4191ae" d="M2 16Q10 0 24 12L31 6L29 24L23 20Q10 32 2 16"/>
  <circle fill="#fffdf7" cx="9" cy="15" r="3"/>
  <circle fill="#173e52" cx="9" cy="15" r="1.6"/>
  <path fill="none" stroke="#98dbd4" stroke-width="2" d="M15 10Q20 16 15 22"/>
</svg>'),
    ('虾', '/r/ingredient-icons/v1/23.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#f47952" d="M28 11C23 -3 1 3 3 18Q5 33 22 26L30 29L28 23L30 18L22 22Q11 25 12 16L17 13L29 15Z"/>
  <circle fill="#563f35" cx="22" cy="9" r="2"/>
  <path fill="none" stroke="#ffcf96" stroke-width="2" d="M13 6L15 12M5 12L11 15M6 22L11 20"/>
</svg>'),
    ('螃蟹', '/r/ingredient-icons/v1/24.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <circle fill="#df502d" cx="6" cy="9" r="5"/>
  <circle fill="#df502d" cx="26" cy="9" r="5"/>
  <path fill="none" stroke="#ce4121" stroke-width="2" d="M6 9L10 20L3 24M26 9L22 20L29 24M11 20L8 28M21 20L24 28"/>
  <path fill="#f47537" d="M5 18C5 9 27 9 27 18S5 30 5 18"/>
  <circle fill="#473725" cx="12" cy="15" r="1.5"/>
  <circle fill="#473725" cx="20" cy="15" r="1.5"/>
</svg>'),
    ('大米', '/r/ingredient-icons/v1/25.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <circle fill="#ecd9b5" cx="16" cy="15" r="12"/>
  <circle fill="#fff9e9" cx="16" cy="16" r="10"/>
  <path fill="#568e9d" d="M2 15H30Q28 27 21 27V30H11V27Q4 26 2 15"/>
  <path fill="none" stroke="#bce7dd" stroke-width="2" d="M6 19H26"/>
</svg>'),
    ('面条', '/r/ingredient-icons/v1/26.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#efb632" d="M5 10L21 3L28 22L11 29Z"/>
  <path fill="none" stroke="#fff4d4" stroke-width="2" d="M10 10L16 26M15 7L21 24M19 6L25 21"/>
  <path fill="#c44c2e" d="M7 16L24 9L26 14L9 21Z"/>
</svg>'),
    ('玉米', '/r/ingredient-icons/v1/27.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#f5bb29" d="M5 24C5 14 20 -5 27 5Q34 14 12 28Z"/>
  <path fill="none" stroke="#ffe57d" stroke-width="2" d="M13 13L21 20M17 9L25 16M12 21L24 7"/>
  <path fill="#438349" d="M3 30L4 12L10 23L24 22L12 30Z"/>
</svg>'),
    ('豆腐', '/r/ingredient-icons/v1/28.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#d8a968" d="M2 11L17 4L30 11V23L15 29L2 23Z"/>
  <path fill="#fff2cb" d="M2 11L17 4L30 11L15 17Z"/>
  <path fill="#f9dba4" d="M2 11L15 17V29L2 23Z"/>
</svg>'),
    ('牛奶', '/r/ingredient-icons/v1/29.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#68afcf" d="M6 10L11 3H22L26 10V29H6Z"/>
  <path fill="#fff9e8" d="M7 11H20V28H7ZM7 10L12 4H17L20 10Z"/>
  <circle fill="#68afcf" cx="14" cy="20" r="4"/>
</svg>'),
    ('黄油', '/r/ingredient-icons/v1/30.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#f6b532" d="M3 15L19 5L29 11V25L3 28Z"/>
  <path fill="#ffe17a" d="M3 15L19 5L29 11Z"/>
  <circle fill="#dd8e15" cx="11" cy="21" r="3"/>
  <circle fill="#dd8e15" cx="23" cy="17" r="2"/>
</svg>'),
    ('盐', '/r/ingredient-icons/v1/31.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#876041" d="M9 3H23V9H9Z"/>
  <path fill="#b3c7c4" d="M9 8H23L26 16V29H6V16Z"/>
  <path fill="#fffdf7" d="M8 16L17 13L24 17V27H8Z"/>
  <path fill="none" stroke="#fffdf5" stroke-width="2" d="M11 12L10 17"/>
</svg>'),
    ('糖', '/r/ingredient-icons/v1/32.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#876041" d="M9 3H23V9H9Z"/>
  <path fill="#b3c7c4" d="M9 8H23L26 16V29H6V16Z"/>
  <path fill="#f5bd65" d="M8 16L17 13L24 17V27H8Z"/>
  <path fill="none" stroke="#fffdf5" stroke-width="2" d="M11 12L10 17"/>
</svg>'),
    ('生抽', '/r/ingredient-icons/v1/33.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#743d25" d="M12 6H20V11Q25 14 25 18V27Q25 30 22 30H10Q7 30 7 27V18Q7 14 12 11Z"/>
  <path fill="#bf4832" d="M11 2H21V7H11Z"/>
  <path fill="#fff4d4" d="M7 17H25V25H7Z"/>
  <circle fill="#743d25" cx="16" cy="21" r="3"/>
</svg>'),
    ('食用油', '/r/ingredient-icons/v1/34.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#e4a62a" d="M12 6H20V11Q25 14 25 18V27Q25 30 22 30H10Q7 30 7 27V18Q7 14 12 11Z"/>
  <path fill="#bf4832" d="M11 2H21V7H11Z"/>
  <path fill="#fff4d4" d="M7 17H25V25H7Z"/>
  <circle fill="#e4a62a" cx="16" cy="21" r="3"/>
</svg>'),
    ('胡椒', '/r/ingredient-icons/v1/35.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#876041" d="M9 3H23V9H9Z"/>
  <path fill="#b3c7c4" d="M9 8H23L26 16V29H6V16Z"/>
  <path fill="#a86339" d="M8 16L17 13L24 17V27H8Z"/>
  <path fill="none" stroke="#fffdf5" stroke-width="2" d="M11 12L10 17"/>
</svg>'),
    ('番茄酱', '/r/ingredient-icons/v1/36.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#876041" d="M9 3H23V9H9Z"/>
  <path fill="#b3c7c4" d="M9 8H23L26 16V29H6V16Z"/>
  <path fill="#c94728" d="M8 16L17 13L24 17V27H8Z"/>
  <path fill="none" stroke="#fffdf5" stroke-width="2" d="M11 12L10 17"/>
</svg>'),
    ('花生酱', '/r/ingredient-icons/v1/37.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#876041" d="M9 3H23V9H9Z"/>
  <path fill="#b3c7c4" d="M9 8H23L26 16V29H6V16Z"/>
  <path fill="#c68849" d="M8 16L17 13L24 17V27H8Z"/>
  <path fill="none" stroke="#fffdf5" stroke-width="2" d="M11 12L10 17"/>
</svg>'),
    ('苹果', '/r/ingredient-icons/v1/38.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#da4237" d="M16 10C-6 0 3 35 16 28C29 35 38 0 16 10"/>
  <path fill="#438349" d="M16 12Q6 12 7 4Q14 3 16 10Q18 1 26 3Q25 12 16 12"/>
</svg>'),
    ('香蕉', '/r/ingredient-icons/v1/39.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#efa52b" d="M3 23Q25 27 23 4L27 3Q36 31 7 29Z"/>
  <path fill="#ffe164" d="M3 23Q24 25 23 5H26Q29 27 5 26Z"/>
  <path fill="none" stroke="#85542f" stroke-width="2" d="M24 4L23 2M4 24L5 26"/>
</svg>'),
    ('柠檬', '/r/ingredient-icons/v1/40.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <circle fill="#f7ae21" cx="16" cy="16" r="14"/>
  <circle fill="#fff6ce" cx="16" cy="16" r="11"/>
  <circle fill="#ffca3c" cx="16" cy="16" r="9"/>
  <path fill="none" stroke="#fff6ce" stroke-width="2" d="M16 6V26M7 11L25 21M7 21L25 11"/>
</svg>'),
    ('葡萄', '/r/ingredient-icons/v1/41.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#438349" d="M16 12Q6 12 7 4Q14 3 16 10Q18 1 26 3Q25 12 16 12"/>
  <circle fill="#774396" cx="10" cy="14" r="6"/>
  <circle fill="#854aa6" cx="22" cy="14" r="6"/>
  <circle fill="#674587" cx="16" cy="25" r="5"/>
  <circle fill="#ab6ac2" cx="16" cy="17" r="6"/>
</svg>'),
    ('西瓜', '/r/ingredient-icons/v1/42.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#438349" d="M1 12H31Q29 28 16 28Q3 28 1 12"/>
  <path fill="#ee5649" d="M4 12H28Q26 24 16 24Q6 24 4 12"/>
  <circle fill="#473725" cx="10" cy="16" r="1.4"/>
  <circle fill="#473725" cx="21" cy="16" r="1.4"/>
  <circle fill="#473725" cx="16" cy="20" r="1.4"/>
</svg>'),
    ('草莓', '/r/ingredient-icons/v1/43.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#ea513e" d="M4 13Q4 3 16 8Q28 3 28 13Q27 23 16 30Q5 23 4 13"/>
  <path fill="#438349" d="M16 12Q6 12 7 4Q14 3 16 10Q18 1 26 3Q25 12 16 12"/>
  <circle fill="#fff4d4" cx="10" cy="15" r="1.4"/>
  <circle fill="#fff4d4" cx="20" cy="17" r="1.4"/>
  <circle fill="#fff4d4" cx="15" cy="22" r="1.4"/>
</svg>'),
    ('花生', '/r/ingredient-icons/v1/44.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#d79949" d="M4 19Q5 15 11 14Q14 0 24 4Q35 9 21 19Q17 33 8 28Q2 26 4 19"/>
  <path fill="none" stroke="#ffe3a1" stroke-width="2" d="M9 19L14 24M17 9L23 14"/>
</svg>'),
    ('水', '/r/ingredient-icons/v1/45.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#4faac4" d="M16 2C11 9 4 15 5 21C7 33 25 33 27 21Q28 15 16 2"/>
  <path fill="none" stroke="#c3f2f7" stroke-width="2" d="M10 18Q8 22 13 25"/>
</svg>'),
    ('通用', '/r/ingredient-icons/v1/46.svg',
'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">
  <path fill="#438349" d="M16 12Q6 12 7 4Q14 3 16 10Q18 1 26 3Q25 12 16 12"/>
  <path fill="#cf8c3d" d="M2 13H30L26 28H6Z"/>
  <path fill="none" stroke="#fff4d4" stroke-width="2" d="M9 17L10 24M16 17V24M23 17L22 24"/>
</svg>')
) AS seed(icon_key, path, svg)
WHERE icon.icon_key = seed.icon_key AND icon.image_path IS NULL;
