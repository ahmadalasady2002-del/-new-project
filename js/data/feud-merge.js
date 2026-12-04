// يدمج كل تصنيفات الكرة والرياضات الثانية بتصنيف واحد «رياضة»
// (لازم ينحمّل بعد كل ملفات الأسئلة).
(function () {
  const cats = window.FEUD_CATEGORIES;
  const isSport = c => c.id === 'football' || c.id === 'sports' || c.id.indexOf('fb-') === 0;
  const at = cats.findIndex(isSport);
  if (at < 0) return;
  const items = [];
  const seen = new Set();
  cats.filter(isSport).forEach(c => c.items.forEach(it => {
    if (!seen.has(it.q)) { seen.add(it.q); items.push(it); }
  }));
  const rest = cats.filter(c => !isSport(c));
  rest.splice(at, 0, { id: 'sport', name: 'رياضة', icon: '⚽', items });
  cats.length = 0;
  rest.forEach(c => cats.push(c));
})();
