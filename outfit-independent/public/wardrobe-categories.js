(function(root){
  'use strict';
  var accessories=Object.freeze(['帽子','围巾','腰带','首饰','眼镜','袜子','手套','配饰']);
  var categories=Object.freeze(['上装','外套','下装','连衣裙','鞋履','包袋'].concat(accessories,['其他']));
  var api={categories:categories,accessories:accessories,isAccessory:function(category){return accessories.indexOf(category)>=0;}};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.WardrobeCategories=api;
})(typeof window!=='undefined'?window:globalThis);
