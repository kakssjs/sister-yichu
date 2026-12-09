(function(root){
  'use strict';
  var accessories=Object.freeze(['帽子','围巾','腰带','首饰','眼镜','袜子','手套','配饰']);
  var categories=Object.freeze(['上装','外套','下装','连衣裙','鞋履','包袋'].concat(accessories,['其他']));
  var shapes={
    '全部':'<rect x="6" y="4" width="20" height="24" rx="4"/><path d="M16 5v22M13 14v5m6-5v5M9 29v2m14-2v2"/>',
    '上装':'<path d="m10 5 6 3 6-3 7 7-5 6-3-2v13H11V16l-3 2-5-6Z"/><path d="M11 6q5 7 10 0M11 25h10"/>',
    '外套':'<path d="m12 4-5 5-4 16 5 2 3-12-1 15h12l-1-15 3 12 5-2-4-16-5-5-4 8Z"/><path d="m12 4 4 8 4-8M16 12v18m-4-9h1m6 0h1"/>',
    '下装':'<path d="M8 4h16l2 25h-8l-2-17-2 17H6Z"/><path d="M8 9h16M16 5v6"/>',
    '连衣裙':'<path d="m12 4 4 3 4-3 4 7-5 4 8 15H5l8-15-5-4Z"/><path d="M13 15h6M12 24l2-6m6 6-2-6"/>',
    '鞋履':'<path d="m6 9 7 2 3 8 10 3q4 1 3 7H4L3 18Z"/><path d="M4 25h25M13 17l4-1m-3 4 5-1"/>',
    '包袋':'<path d="M6 11h20l2 18H4Z"/><path d="M11 12V8a5 5 0 0 1 10 0v4M13 20q3 4 6 0"/>',
    '帽子':'<path d="M7 20q0-15 9-15t9 15l5 5q-14 8-28 0Z"/><path d="M7 20q9 5 18 0"/>',
    '围巾':'<path d="M8 4h10v24H8Zm10 5h7v22h-7Z"/><path d="M10 28v3m4-3v3m6 0v1m3-1v1M8 11h10m0 6h7"/>',
    '腰带':'<rect x="2" y="11" width="28" height="11" rx="3"/><rect x="11" y="9" width="10" height="15" rx="2"/><path d="M16 16h8m2 0h1"/>',
    '首饰':'<path d="M5 5q-2 22 11 22T27 5M9 7q0 16 7 16T23 7"/><path d="m16 23 4 5-4 4-4-4Z"/>',
    '眼镜':'<rect x="2" y="11" width="11" height="11" rx="4"/><rect x="19" y="11" width="11" height="11" rx="4"/><path d="M13 14q3-3 6 0M2 12V8m28 4V8"/>',
    '袜子':'<path d="M11 3h13v17l-7 10H5q-4-4 1-8l5-4Z"/><path d="M11 8h13M8 22l7 6"/>',
    '手套':'<path d="M9 29 6 18q-1-5 3-3l3 4V6q0-5 3-1v9-9q2-5 4 0v9-8q3-3 4 1v8-5q3-3 4 1v12l-4 6Z"/><path d="M9 25h16"/>',
    '配饰':'<path d="m16 3 4 9 10 4-10 4-4 10-4-10-10-4 10-4Z"/><path d="m25 3 1 3 3 1-3 1-1 3-1-3-3-1 3-1Z"/>'
  };
  var api={categories:categories,accessories:accessories,isAccessory:function(category){return accessories.indexOf(category)>=0;},matches:function(category,filter){return filter==='全部'||category===filter||filter==='配饰'&&accessories.indexOf(category)>=0;},symbol:function(category){return '<svg viewBox="0 0 32 34" aria-hidden="true" class="atelier-category-svg">'+(shapes[category]||shapes['全部'])+'</svg>';}};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.WardrobeCategories=api;
})(typeof window!=='undefined'?window:globalThis);
