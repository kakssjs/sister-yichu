'use strict';
// 生成 outfit-independent/public/shopping-catalog-data.js：把「品牌 × 款式」紧凑表展开成电商参考单品清单，并逐项校验。
// 用法（在 outfit-independent/ 中）：node scripts/build-catalog.cjs
// 重新生成前先检查 git diff；不要手改生成出来的文件，要改就改本脚本里的表。
//
// 数据说明：品牌是按公开的大众认知挑的，没有联网核对过某个具体款式现在是否在售，所以每件的链接是「淘宝搜索页」而不是商品页。
// 价格不写具体数字：编不出可靠的数，只给价位档（平价 / 中档 / 偏高），页面注明具体价格以淘宝页面为准。
const fs=require('node:fs'),path=require('node:path');
const {categories}=require('../validation.cjs');

const SEASONS=['四季','春季','夏季','秋季','冬季','春秋','春夏','秋冬'];
const q=(...parts)=>parts.filter(Boolean).join(' ');

// 品牌：name 是搜索关键词里用的名称，shop 是展示的店铺名，tier 是价位档（决定价格区间的倍率）
const BRANDS={
  uniqlo:{name:'优衣库',shop:'UNIQLO 优衣库官方旗舰店',tier:'平价'},
  ur:{name:'UR',shop:'URBAN REVIVO 官方旗舰店',tier:'中档'},
  zara:{name:'ZARA',shop:'ZARA 官方旗舰店',tier:'中档'},
  hm:{name:'H&M',shop:'H&M 官方旗舰店',tier:'平价'},
  mo:{name:'Mo&Co',shop:'Mo&Co 官方旗舰店',tier:'中档'},
  jnby:{name:'江南布衣',shop:'江南布衣官方旗舰店',tier:'中档'},
  peacebird:{name:'太平鸟',shop:'太平鸟官方旗舰店',tier:'中档'},
  lilbetter:{name:'Lilbetter',shop:'Lilbetter 旗舰店',tier:'中档'},
  gu:{name:'GU 极优',shop:'GU 极优官方旗舰店',tier:'平价'},
  levis:{name:"Levi's",shop:"Levi's 官方旗舰店",tier:'中档'},
  semir:{name:'森马',shop:'森马官方旗舰店',tier:'平价'},
  hla:{name:'海澜之家',shop:'海澜之家官方旗舰店',tier:'平价'},
  converse:{name:'Converse',shop:'Converse 官方旗舰店',tier:'中档'},
  vans:{name:'Vans',shop:'Vans 官方旗舰店',tier:'中档'},
  newbalance:{name:'New Balance',shop:'New Balance 官方旗舰店',tier:'偏高'},
  charles:{name:'Charles&Keith',shop:'Charles&Keith 官方旗舰店',tier:'中档'},
  stlaurent:{name:'百丽',shop:'百丽官方旗舰店',tier:'中档'},
  dr:{name:'Dr.Martens',shop:'Dr.Martens 官方旗舰店',tier:'偏高'},
  lulu:{name:'lululemon',shop:'lululemon 官方旗舰店',tier:'偏高'},
  anta:{name:'安踏',shop:'安踏官方旗舰店',tier:'平价'},
  lining:{name:'李宁',shop:'李宁官方旗舰店',tier:'平价'},
  coach:{name:'COACH',shop:'COACH 蔻驰官方旗舰店',tier:'偏高'},
  songmont:{name:'Songmont',shop:'Songmont 山下有松官方旗舰店',tier:'偏高'},
  mlb:{name:'MLB',shop:'MLB 官方旗舰店',tier:'偏高'},
  charlie:{name:'小CK',shop:'CK Jeans 官方旗舰店',tier:'偏高'},
  generic:{name:'',shop:'淘宝热销女装店',tier:'平价'},
  genericShoe:{name:'',shop:'淘宝热销女鞋店',tier:'平价'},
  genericBag:{name:'',shop:'淘宝热销女包店',tier:'平价'}
};

// 款式表：add(类别, 季节, 风格标签, 说明, 可选颜色[], 适用品牌[], ...款式名)
// 价格不在这里：每个品牌有一个价位档（见 BRANDS.tier），生成时只带出档位文字。
const T=[];
const add=(category,season,tags,note,colors,brands,...names)=>names.forEach(n=>T.push({category,season,tags,note,colors,brands,name:n}));

// —— 上装 ——
add('上装','春夏',['极简','通勤'],'基础款，单穿内搭皆宜',['白','米白','黑','浅灰'],['uniqlo','gu','hm','ur'],'圆领短袖T恤','罗纹船领短袖T恤','纯棉宽松短袖T恤');
add('上装','夏季',['极简','度假'],'轻薄透气，夏季通勤',['白','浅蓝','米白'],['uniqlo','ur','zara','generic'],'亚麻短袖衬衫','棉麻无袖背心','冰丝垂感短袖上衣');
add('上装','春秋',['通勤','极简'],'挺括不易皱，叠穿外套里最稳',['白','浅蓝','米白','藏蓝'],['uniqlo','ur','mo','jnby','peacebird'],'长袖纯色衬衫','牛津纺长袖衬衫','免烫长袖衬衫');
add('上装','春秋',['学院','复古'],'格纹与条纹是学院风的基础',['浅蓝','酒红','藏蓝','米白'],['ur','zara','peacebird','semir','generic'],'复古格纹长袖衬衫','学院风条纹长袖衬衫','衬衫领针织上衣');
add('上装','秋冬',['极简','学院'],'细腻针织，适合叠穿衬衫',['奶白','米白','驼色','黑','灰'],['uniqlo','ur','jnby','lilbetter','gu'],'圆领羊毛针织衫','V领针织衫','高领针织衫','半高领打底针织衫');
add('上装','春秋',['甜酷','学院'],'短款比例，配高腰下装更显高',['酒红','奶白','黑','粉'],['ur','zara','generic','lilbetter'],'短款针织开衫','麻花针织开衫','圆领毛衣背心');
add('上装','春秋',['街头','运动'],'宽松版型，日常休闲',['灰','黑','白','藏蓝'],['uniqlo','gu','semir','mlb','lining'],'圆领卫衣','连帽卫衣','拉链开衫卫衣');
add('上装','四季',['轻熟','通勤','约会'],'柔滑垂坠感，职场与约会皆可',['米白','黑','香槟','酒红'],['mo','jnby','zara','lilbetter'],'缎面长袖衬衫','垂感雪纺衬衫','法式荷叶边衬衫');
add('上装','春夏',['运动','极简'],'速干透气，运动通勤两用',['白','黑','浅灰','粉'],['lulu','anta','lining','uniqlo'],'速干短袖运动上衣','紧身运动背心');
add('上装','春夏',['甜酷','复古'],'修身短款，配高腰裤或半身裙',['黑','白','酒红','粉'],['ur','zara','generic','hm'],'修身短款上衣','方领短袖上衣','波点复古短袖衬衫');

// —— 下装 ——
add('下装','四季',['极简','街头'],'修饰腿型，四季百搭基础款',['浅蓝','深蓝','黑','灰'],['uniqlo','levis','gu','charlie','zara'],'高腰直筒牛仔裤','阔腿牛仔裤','修身小直筒牛仔裤');
add('下装','四季',['通勤','极简'],'垂坠显瘦，通勤面试首选',['藏蓝','黑','灰','米白'],['uniqlo','ur','mo','peacebird','hla'],'高腰西装直筒裤','垂感阔腿西裤','九分西装烟管裤');
add('下装','四季',['街头','运动'],'松紧腰舒适，日常休闲',['灰','黑','藏蓝','卡其'],['uniqlo','gu','semir','lining','anta'],'直筒休闲裤','束脚运动裤','工装直筒裤');
add('下装','春夏',['学院','甜酷'],'自带安全裤，A字显瘦',['深灰','藏蓝','黑','格纹'],['generic','ur','semir','hm'],'高腰百褶半身短裙','格纹A字半身短裙','针织包臀半身裙');
add('下装','春秋',['学院','复古'],'中长裙更显气质，秋冬配长靴',['藏蓝','深灰','酒红','驼色'],['generic','jnby','ur','zara'],'格纹中长半身裙','A字中长半身裙','灯芯绒中长半身裙');
add('下装','春夏',['田园复古','度假'],'碎花飘逸，度假拍照出片',['绿','奶白','浅蓝','粉'],['generic','jnby','lilbetter'],'小碎花中长半身裙','荷叶边半身长裙','棉麻半身长裙');
add('下装','夏季',['运动','街头'],'透气耐穿，夏日出游',['白','黑','浅灰','卡其'],['uniqlo','gu','lining','generic'],'休闲短裤','运动短裤','牛仔短裤');
add('下装','四季',['运动','极简'],'高弹贴身，运动日常都能穿',['黑','灰','藏蓝','酒红'],['lulu','anta','lining','uniqlo'],'高腰运动紧身裤','瑜伽阔腿裤');

// —— 外套 ——
add('外套','春秋',['极简','通勤','旅行'],'轻便防风，早晚温差外搭',['卡其','藏蓝','黑','军绿'],['uniqlo','gu','ur','semir','peacebird'],'轻型防风短款夹克','立领夹克','棒球领飞行员夹克');
add('外套','春秋',['通勤','轻熟','面试'],'挺括垫肩剪裁，干练利落',['藏蓝','黑','灰','米白'],['zara','ur','mo','jnby','peacebird'],'修身单排扣西装外套','双排扣西装外套','宽松廓形西装外套');
add('外套','冬季',['极简','保暖'],'轻盈保暖不臃肿',['奶白','黑','藏蓝','驼色'],['uniqlo','gu','ur','semir','peacebird'],'轻型保暖羽绒服','短款羽绒服','长款过膝羽绒服');
add('外套','秋冬',['通勤','轻熟'],'廓形挺括，通勤利落',['驼色','灰','黑','米白'],['zara','mo','jnby','ur','lilbetter'],'羊毛双面呢大衣','茧型廓形大衣','中长款毛呢大衣');
add('外套','春秋',['街头','复古'],'水洗做旧，百搭层叠',['浅蓝','深蓝','黑'],['levis','ur','peacebird','semir'],'牛仔夹克','牛仔衬衫外套','短款牛仔外套');
add('外套','春秋',['极简','通勤'],'防泼水面料，下雨天也能穿',['卡其','米白','藏蓝','黑'],['uniqlo','ur','zara','peacebird'],'长款风衣','连帽冲锋衣','短款防泼水外套');
add('外套','秋冬',['学院','复古'],'针织厚实，叠穿外搭',['米白','酒红','灰','驼色'],['uniqlo','ur','lilbetter','generic'],'针织毛衣外套','羊羔绒外套','毛呢短外套');

// —— 连衣裙 ——
add('连衣裙','春夏',['田园复古','度假','约会'],'收腰A字版型，度假拍照出片',['奶白','浅蓝','绿','粉'],['generic','jnby','lilbetter','ur'],'泡泡袖碎花中长连衣裙','法式方领连衣裙','吊带碎花长裙');
add('连衣裙','夏季',['度假','极简'],'透气棉麻，海边旅行适用',['浅蓝','米白','卡其','白'],['uniqlo','generic','ur','gu'],'棉麻无袖长裙','衬衫式连衣裙','亚麻背心长裙');
add('连衣裙','春秋',['通勤','轻熟'],'收腰显瘦，职场与聚会',['黑','藏蓝','酒红','灰'],['mo','jnby','zara','ur','lilbetter'],'针织连衣裙','收腰西装连衣裙','衬衫领长袖连衣裙');
add('连衣裙','春秋',['学院','复古'],'格纹或波点，复古学院风',['藏蓝','酒红','深灰','奶白'],['ur','peacebird','jnby','generic'],'格纹吊带连衣裙','波点复古连衣裙');

// —— 鞋履 ——
add('鞋履','四季',['街头','学院','运动'],'百搭经典款，日常步行舒适',['白','黑','米白'],['converse','vans','newbalance','mlb','anta'],'低帮帆布鞋','高帮帆布鞋','厚底帆布鞋');
add('鞋履','四季',['运动','街头'],'缓震轻便，日常通勤也舒适',['白','灰','米白','黑'],['newbalance','anta','lining','lulu','mlb'],'复古跑鞋','缓震运动鞋','老爹鞋');
add('鞋履','四季',['学院','通勤'],'微厚底增高，配长袜或西裤',['黑','棕','米白'],['charles','stlaurent','generic'],'厚底乐福鞋','方头乐福鞋','玛丽珍乐福鞋');
add('鞋履','春秋',['甜酷','复古','约会'],'方头搭扣设计，显脚瘦',['黑','酒红','米白'],['generic','charles','stlaurent'],'低跟玛丽珍单鞋','方头搭扣单鞋','芭蕾平底鞋');
add('鞋履','秋冬',['街头','复古'],'耐穿有型，配裙装或长裤',['黑','棕','酒红'],['dr','charles','stlaurent','generic'],'马丁靴','切尔西短靴','骑士靴');
add('鞋履','秋冬',['极简','通勤','保暖'],'包脚保暖，雨雪天更稳妥',['黑','棕','灰','米白'],['stlaurent','charles','generic','uniqlo'],'防滑短靴','加绒雪地靴','及踝皮靴');
add('鞋履','夏季',['度假'],'轻便透气，夏季出游',['白','棕','黑','米白'],['generic','charles','stlaurent'],'平底凉鞋','编织凉鞋','夹趾拖鞋');

// —— 包袋 ——
add('包袋','四季',['极简','通勤','日常'],'轻便能装，日常通勤百搭',['浅灰','黑','米白','棕'],['songmont','generic','charles','coach'],'腋下月牙包','单肩通勤包','小方包');
add('包袋','四季',['通勤','面试','极简'],'可放 14 寸笔记本，面试通勤',['黑','米白','棕','藏蓝'],['songmont','generic','coach','charles'],'大容量托特包','通勤公文包','帆布托特包');
add('包袋','夏季',['度假','田园复古'],'轻便草编，夏季出游',['卡其','米白','棕'],['generic'],'草编单肩包','编织水桶包','草编托特包');
add('包袋','四季',['街头','运动'],'大容量，运动休闲两用',['黑','灰','藏蓝','白'],['lulu','anta','lining','uniqlo','mlb'],'双肩背包','斜挎胸包','运动腰包');

// 价位档文字：不给数字，只告诉用户大致档次。
const TIER_TEXT={'平价':'平价档','中档':'中档价位','偏高':'偏高价位'};
function brandedName(brand,name,color){
  const cn=color==='格纹'?'':color;
  return [BRANDS[brand].name,cn&&(cn.length<=2&&!/色$/.test(cn)?cn+'色':cn),name].filter(Boolean).join(' ').replace(/\s+/g,' ').trim();
}
// 品牌 × 款式的禁忌：这些品牌不做对应品类（或定位冲突），遇到就跳过这个组合。
const NOT_FOR={coach:/帆布|公文|运动|双肩/,songmont:/运动腰包|双肩背包/,dr:/凉鞋|拖鞋|芭蕾|玛丽珍|运动/,lulu:/西装|牛仔|衬衫|连衣裙/,levis:/西装|连衣裙|羽绒/,converse:/跑鞋|老爹|乐福|靴/,vans:/跑鞋|老爹|乐福|靴/,newbalance:/帆布|乐福|靴|凉鞋/,mlb:/西装|连衣裙|衬衫/,anta:/西装|连衣裙|衬衫/,lining:/西装|连衣裙|衬衫/,hla:/连衣裙|裙/,charles:/运动|跑鞋/,stlaurent:/运动|跑鞋/};
const out=[];
// 每个款式只取 PER_STYLE 件：品牌和颜色各自循环取，同一款式里品牌和颜色都不重复，
// 而不是把品牌 × 颜色全部展开（那会是上千件、几百 KB）。被禁忌规则挡掉的组合顺延到下一个品牌。
const PER_STYLE=2;
for(const t of T){
  const wanted=Math.min(PER_STYLE,t.brands.length*t.colors.length);
  let made=0;
  for(let k=0;k<t.brands.length+wanted&&made<wanted;k++){
    const brand=t.brands[(k+t.name.length)%t.brands.length],color=t.colors[(made*2+t.name.length)%t.colors.length];
    if(NOT_FOR[brand]&&NOT_FOR[brand].test(t.name))continue;
    const key=brand==='generic'?(t.category==='鞋履'?'genericShoe':t.category==='包袋'?'genericBag':'generic'):brand;
    const b=BRANDS[key],name=brandedName(key,t.name,color);
    out.push({category:t.category,name,color,season:t.season,tags:t.tags,shop:b.shop,tier:TIER_TEXT[b.tier],note:t.note,keyword:q(b.name,color&&color!=='格纹'?color:'',t.name,'女'),brand:b.name});
    made++;
  }
}
// 去重（同名只留一件），稳定排序后编号
const seen=new Set(),items=[];
for(const it of out){if(seen.has(it.name))continue;seen.add(it.name);items.push(it);}
const order=['上装','下装','外套','连衣裙','鞋履','包袋'];
items.sort((a,b)=>order.indexOf(a.category)-order.indexOf(b.category)||a.name.localeCompare(b.name,'zh-CN'));
items.forEach((it,i)=>{it.id='gen-'+(i+1);});

// —— 真人穿搭参考照片（2026-11-28 用户要求真实照片：真人穿着同款式、同颜色，没有匹配照片的单品从目录删除；先做上装，同日其余五类按同样规则完成）——
// 照片只用 Unsplash 免费图库（Unsplash License，不含 Unsplash+；不用店铺 / 品牌账号的商品图和带品牌标识的图），不抠图、不改色。
// 按单品名称对应：[photo（images.unsplash.com 上 photo- 后面的编号）, page（unsplash.com/photos/ 后面的部分）, by（摄影师）]。
// 缩略图下载到 public/catalog-photos/<photo>.jpg（400×500，见 WORKFLOW 3.5）；没有照片的单品不进目录，编号在删除之前分配，其他单品的编号不受影响。
const PHOTOS={
  "森马 浅蓝色 复古格纹长袖衬衫":["1771757019737-4468ded75c97","a-young-woman-in-a-blue-plaid-shirt-smiles-outdoors-CqcD-O_OF4c","Evacuate21stCentury"],
  "黑色 短款针织开衫":["1583396060233-3d13dbadf242","woman-in-black-cardigan-and-white-crop-top-standing-near-brown-brick-building-during-daytime-oXJ2fnAHB44","ŞULE MAKAROĞLU"],
  "江南布衣 浅蓝色 牛津纺长袖衬衫":["1722171783935-9940ced1e4f4","a-woman-in-a-blue-shirt-and-khaki-pants-is-standing-on-the-steps-Pmm-MBBNxVQ","Anes Hamzic"],
  "Mo&Co 藏蓝色 牛津纺长袖衬衫":["1760438262367-3a69b754403f","woman-in-navy-shirt-and-white-pants-smiles-at-mirror-EVXx7Gc1y7U","Ryan H."],
  "江南布衣 驼色 圆领羊毛针织衫":["1597201469864-ff45c3e1287d","woman-in-brown-knit-sweater-standing-on-sidewalk-during-daytime-vQaeldb2Wx8","Lennon Cheng"],
  "Lilbetter 灰色 圆领羊毛针织衫":["1603201860281-3f8ca8ac8911","woman-in-gray-knit-sweater-standing-beside-brown-tree-during-daytime-OX8OUcz-zhg","Grzegorz Rakowski"],
  "酒红色 方领短袖上衣":["1602144564258-bd39cf35761f","woman-in-red-crop-top-and-white-denim-shorts-standing-on-beach-during-daytime-ygyHfxPZGi4","Benigno Hoyuela"],
  "H&M 黑色 方领短袖上衣":["1649017919418-4c50221a203f","a-woman-in-a-black-top-posing-for-a-picture-SD8h_xK-fN4","Alireza Skndari"],
  "酒红色 修身短款上衣":["1711188052632-ffb6a1e342d4","a-woman-in-a-maroon-top-posing-for-a-picture-2A7WNMM7TuY","SKG Photography"],
  "H&M 黑色 修身短款上衣":["1709899684187-72d8fb998319","a-woman-in-a-black-crop-top-and-jeans-vBAAIdQtrSw","Federico Faccipieri"],
  "酒红色 学院风条纹长袖衬衫":["1559794689-c4f815791a80","woman-wearing-red-and-white-striped-long-sleeved-top-4ClxHjlqxEk","Rafael Mota"],
  "UR 米白色 学院风条纹长袖衬衫":["1544005313-94ddf0286df2","smiling-woman-wearing-white-and-black-pinstriped-collared-top-QXevDflbl8A","Štefan Štefančík"],
  "李宁 灰色 连帽卫衣":["1594656375376-64d56e2f3ed1","woman-in-gray-hoodie-standing-near-red-wall-IyBoulaZsNA","Max Titov"],
  "优衣库 白色 连帽卫衣":["1737139355588-b5656b8c7379","a-woman-in-a-white-hoodie-standing-next-to-a-green-wall-gJJDhWzrfVo","Amir Abbaspoor"],
  "李宁 灰色 圆领卫衣":["1778787826955-f846a9776c6f","blonde-haired-woman-in-grey-sweatshirt-by-a-window-at-night-ZO7gUuDHqaE","T K"],
  "优衣库 白色 圆领卫衣":["1794874180068-0a0fe7105b13","person-leaning-against-stone-wall-TVnBhUhjDYg","Dennis Zhang"],
  "李宁 浅灰色 紧身运动背心":["1779400204936-3469e16fcfac","a-young-blonde-woman-in-a-grey-crop-top-FbcHlkAGO4A","ola szkolda"],
  "优衣库 白色 紧身运动背心":["1637315041242-b7684c2b1bcf","a-woman-wearing-a-white-crop-top-and-white-shorts-EDLYVF6tGtI","Emmanuel Zua"],
  "米白色 棉麻无袖背心":["1620158594607-1fc7e23f376e","woman-in-white-tank-top-and-white-pants-sitting-on-concrete-bench-during-daytime-CPatblqpDpw","Alexandra Tran"],
  "ZARA 白色 棉麻无袖背心":["1606824003590-e2377df0b6f2","woman-in-white-tank-top-and-white-skirt-wearing-brown-straw-hat-LWbFx9PTVEQ","Valentin Lacoste"],
  "米白色 亚麻短袖衬衫":["1594019756502-b8debb92f701","woman-in-white-dress-shirt-sitting-on-brown-wooden-bench-Ts8Hd_WgttE","Eugenia Pan'kiv"],
  "ZARA 白色 亚麻短袖衬衫":["1776633734832-ca4ad72e203a","woman-in-white-shirt-leaning-against-wall-VgjybjeuA6c","Margo Evardson"],
  "森马 灰色 拉链开衫卫衣":["1587886372516-ed2e153a0e9e","woman-in-gray-zip-up-jacket-wX5gcx0D1kk","Prince Oamil"],
  "太平鸟 米白色 衬衫领针织上衣":["1765337210176-1bb643f4776b","young-woman-in-a-cream-sweater-and-brown-collar-oFOex6VySOM","Good Faces"],
  "优衣库 白色 纯棉宽松短袖T恤":["1582822785550-d465062c62e9","woman-in-white-shirt-and-blue-denim-jeans-standing-on-beach-shore-during-daytime-p46Orndw0QM","Roozbeh Badizadegan"],
  "GU 极优 黑色 纯棉宽松短袖T恤":["1627561526813-22c96d5f8401","woman-in-black-crew-neck-t-shirt-wearing-black-sunglasses-9Dl3xyR1CDk","Alimarel"],
  "优衣库 白色 罗纹船领短袖T恤":["1591877813825-e276030f6ed8","woman-in-white-crew-neck-t-shirt-and-black-and-white-plaid-skirt-R6_vumgFkSM","Dima DallAcqua"],
  "优衣库 奶白色 高领针织衫":["1610456684094-f0d7d8f2e714","woman-in-white-turtleneck-sweater-and-gray-denim-jeans-standing-on-brown-grass-field-during-daytime-Ddy0g8lVluQ","gaspar zaldo"],
  "UR 驼色 高领针织衫":["1780764206626-3b0acdf4a85e","young-woman-in-a-beige-turtleneck-sweater-outdoors-99Al65Ggahs","lesha tuman"],
  "优衣库 奶白色 V领针织衫":["1765337210302-cb6271ae6f9f","young-woman-wearing-a-cream-sweater-and-maroon-shirt-VjE0Lt9Ix_8","Good Faces"],
  "UR 驼色 V领针织衫":["1610460894518-5067fcb96aab","woman-in-brown-knit-sweater-FNrOPl8j18k","gaspar zaldo"],
  "Lilbetter 黑色 半高领打底针织衫":["1677512447079-4415d930df6f","a-woman-wearing-a-black-turtle-neck-sweater-skdUEY1cYw0","Elise Wilcox"],
  "H&M 黑色 圆领短袖T恤":["1599255068390-206e0d068539","woman-in-black-crew-neck-t-shirt-standing-near-painting-SeeiNC9snZg","Vlah Dumitru"],
  "UR 白色 圆领短袖T恤":["1622445270936-5dcb604970e7","woman-in-white-crew-neck-t-shirt-and-brown-leather-sling-bag-0UBg7jhsSxs","Mediamodifier"],
  "Lilbetter 酒红色 法式荷叶边衬衫":["1793802153679-5110e40c4779","woman-in-ruffled-burgundy-blouse-XxGE1UaJzPM","Sima Koocheki"],
  "Mo&Co 黑色 法式荷叶边衬衫":["1562159898-547696771301","woman-wearing-black-blouse-standing-near-green-leaf-plants-10rYsYYINZc","krismawan Kadek"],
  "Lilbetter 米白色 垂感雪纺衬衫":["1569046209312-d2ac403b2f95","woman-wearing-white-long-sleeved-blouse-glancing-her-left-side-while-standing-kmj4R0swxgg","Naitian（Tony） Wang"],
  "Mo&Co 白色 免烫长袖衬衫":["1645389775404-3d425a17fb2b","a-woman-in-a-white-shirt-posing-for-a-picture-t3YrpGh9skc","ayush kumar"],
  "UR 米白色 免烫长袖衬衫":["1686491730811-df4581911c55","a-woman-wearing-a-white-shirt-and-black-pants-C3dii9gGhaM","A M"],
  "Mo&Co 白色 长袖纯色衬衫":["1673533583016-99a341b07fab","a-woman-with-long-hair-smiling-and-wearing-a-white-shirt-wvPQr4lr8GY","Kenneth Schipper"],
  "UR 米白色 长袖纯色衬衫":["1601668460402-0e24a42fc238","woman-in-white-long-sleeve-shirt-and-blue-denim-jeans-standing-near-green-grass-field-during-zl2e1WkAiY8","Bigger Smiles"],
  "UR 黑色 波点复古短袖衬衫":["1790182539720-e50e2b58277e","woman-in-polka-dot-top-on-promenade-alKQ9B8Shtk","Zulfugar Karimov"],
  "江南布衣 绿色 棉麻半身长裙":["1790441520387-d430752633bc","woman-wearing-flower-crown-in-park-dh3ztSrSviE","Olek Buzunov"],
  "浅蓝色 棉麻半身长裙":["1794235112088-a6697d1dfe94","young-woman-leaning-against-stone-pillar-o-CmkR87hlI","Alex Ugolkov"],
  "太平鸟 黑色 高腰西装直筒裤":["1614786269829-d24616faf56d","woman-in-black-long-sleeve-shirt-and-black-pants-A3MleA0jtoE","Olga Zhuravleva"],
  "太平鸟 黑色 九分西装烟管裤":["1606291839284-49fe3ced69e9","woman-in-black-leather-jacket-and-black-pants-standing-on-sidewalk-during-daytime-us5AzyhSFkg","Marcel Strauß"],
  "小CK 浅蓝色 修身小直筒牛仔裤":["1584370848010-d7fe6bc767ec","woman-in-blue-denim-jeans-and-white-sneakers-ahs1R32GG9Y","engin akyurt"],
  "小CK 深蓝色 高腰直筒牛仔裤":["1596812562848-82d86946f9af","woman-in-black-long-sleeve-shirt-and-blue-denim-jeans--72jddm7YDc","Mayra Camargo"],
  "优衣库 白色 牛仔短裤":["1789110854417-28997be7605f","person-in-white-button-fly-shorts-a9fG6Yx-3n8","engin akyurt"],
  "优衣库 白色 休闲短裤":["1624241923779-04b9cb904925","woman-in-black-shirt-and-white-shorts-standing-beside-wall-cGZl6Z5QQmI","gaspar zaldo"],
  "优衣库 黑色 工装直筒裤":["1567523680125-43c5dae7e2fb","woman-wearing-white-shirt-and-black-pants-WDRKGr1eMfc","Daniel Adesina"],
  "优衣库 黑色 直筒休闲裤":["1780566758193-cd5c36e2373f","young-woman-posing-in-brown-shirt-and-black-pants-V0RVqZ69JEg","Anton K Wibowo"],
  "优衣库 深蓝色 阔腿牛仔裤":["1578693082747-50c396cacd81","standing-woman-wearing-blue-denim-split-side-pants-GycfRBqs-O4","Velizar Ivanov"],
  "GU 极优 卡其色 工装直筒裤":["1776153627325-a5950e50b33a","woman-in-black-top-and-tan-pants-walks-on-path-QJSSc5VbGt4","Margo Evardson"],
  "GU 极优 卡其色 束脚运动裤":["1789110853628-7453b31f5ef1","beige-sweatpants-with-black-drawstring-UG044CyoTM0","engin akyurt"],
  "GU 极优 卡其色 直筒休闲裤":["1789110853687-71692f0e86be","woman-in-white-shirt-and-trousers-Ok9zDSlE2bI","engin akyurt"],
  "GU 极优 浅灰色 牛仔短裤":["1593378335313-ca65f877c4d4","woman-in-gray-denim-shorts-standing-on-pathway-during-daytime-To0IsgUXNG8","Clovis Castaneda"],
  "GU 极优 浅灰色 运动短裤":["1682531491285-6b0da68ea5fb","a-woman-in-a-black-bra-top-and-gray-shorts-NG69KVKO6hU","Marvin Cors"],
  "Lilbetter 奶白色 荷叶边半身长裙":["1772723347968-33fe581852b7","a-woman-in-a-white-tiered-skirt-outdoors-on-grass-4hzlbwh4H2g","Brooke Balentine"],
  "Mo&Co 米白色 高腰西装直筒裤":["1673180608353-63292b332e84","a-woman-in-a-black-top-and-white-pants-fT00Ac8C440","Maxim Potkin ❄"],
  "Mo&Co 米白色 九分西装烟管裤":["1673180585720-ec0fc25f1d83","a-woman-in-a-black-top-and-white-pants-NgslhqXopWg","Maxim Potkin ❄"],
  "UR 黑色 格纹A字半身短裙":["1617814385914-21c7c6052e05","woman-in-black-shirt-and-plaid-skirt-standing-on-green-grass-field-during-daytime-xZJOtJX9PQs","Pablo Hernández"],
  "UR 灰色 垂感阔腿西裤":["1621767527600-82962221c6b3","woman-in-black-jacket-and-gray-pants-lying-on-brown-couch-CS16HmdNqNk","Korie Cull"],
  "ZARA 黑色 修身小直筒牛仔裤":["1468608312765-da182c3cac11","person-wearing-black-denim-bottoms-near-on-body-of-water-during-daytime-Ig2EmjUgrYw","Julian Santa Ana"],
  "ZARA 驼色 A字中长半身裙":["1698222850780-f6bac93979ba","a-woman-in-a-white-shirt-and-tan-skirt-dRgnhOrEh9U","Behrooz"],
  "江南布衣 藏蓝色 宽松廓形西装外套":["1791431368156-ab93da87c06e","woman-in-navy-blazer-with-umbrella-7XcXhOgzdow","sammy swae"],
  "江南布衣 黑色 双排扣西装外套":["1790442131451-59b5038aa719","woman-in-black-blazer-in-baku-3Fb9vSeYqe4","Zulfugar Karimov"],
  "江南布衣 米白色 羊毛双面呢大衣":["1727019458045-2af963d7388d","a-woman-in-a-white-coat-holding-a-rose-1qoAqc8WM6M","Shutter Speed"],
  "江南布衣 米白色 中长款毛呢大衣":["1580832449669-1537b2bc148d","woman-in-white-coat-standing-beside-brick-wall-5SoFAVo4dkU","Peter F. Wolf"],
  "江南布衣 驼色 茧型廓形大衣":["1678700266327-8959be9622fd","a-woman-in-a-tan-coat-and-sunglasses-WyZENAF8WVs","Richard Stachmann"],
  "米白色 针织毛衣外套":["1569788990044-6701fe7d2b5e","womens-beige-knit-jacket-hskxy5vx6_4","Tanya Trukyr"],
  "森马 黑色 短款牛仔外套":["1629121651384-60a461314b55","woman-in-black-denim-jacket-standing-B1-t2j5fhXM","iam_os"],
  "森马 黑色 牛仔衬衫外套":["1553386700-d3d43fe5ee95","woman-wearing-black-denim-jacket-3wgsN6YT4ws","Korie Cull"],
  "森马 黑色 轻型保暖羽绒服":["1676958788581-0f68ee18b00e","a-woman-wearing-a-black-jacket-and-sunglasses-peQajGXdroI","Farshad Sheikhzadeh"],
  "森马 黑色 长款过膝羽绒服":["1611266614187-7de75d7fc03f","woman-in-black-bubble-jacket-standing-on-sidewalk-during-daytime-ATpOGnj80Wc","Alexandra Tran"],
  "森马 卡其色 轻型防风短款夹克":["1787813583490-926a9111471e","woman-in-beige-jacket-near-mountains-khb7jY8LUnc","JAEGON LEE"],
  "太平鸟 黑色 修身单排扣西装外套":["1588186941799-f9a4fc54ff1e","woman-in-black-blazer-standing-near-white-wall-Vb87JjEy6UU","Laura Chouette"],
  "太平鸟 灰色 宽松廓形西装外套":["1598094545638-56c3c7e38b88","woman-in-gray-blazer-smiling-6pDUGtnO_m0","Riki Ramdani"],
  "太平鸟 卡其色 立领夹克":["1766636149360-c3c1a94baabb","young-woman-in-a-jacket-outdoors-RQIVhfNVvOs","alex Roosso"],
  "太平鸟 浅蓝色 短款牛仔外套":["1557411197-5c5d45467dcd","woman-in-blue-denim-jacket-standing-near-black-metal-fence-8hdzHvoMG04","Leon Macapagal"],
  "太平鸟 浅蓝色 牛仔衬衫外套":["1603694873980-550831a8dc73","woman-in-blue-denim-button-up-jacket-and-blue-denim-bottoms-amjun-JCJ2U","behrouz sasani"],
  "优衣库 黑色 短款羽绒服":["1616276485532-c427f539ab25","woman-in-black-jacket-and-blue-denim-jeans-standing-on-brown-sand-during-daytime-2jR6KTq7yMs","Jonas Vandermeiren"],
  "优衣库 黑色 立领夹克":["1560593648-3254aac5b558","woman-wearing-black-jacket-ylZTgyRrVrA","Manuel Goche"],
  "优衣库 卡其色 长款风衣":["1718837615361-912c983c7899","a-woman-in-a-trench-coat-standing-in-an-empty-building-9B5dtT0ROG4","lhon karwan"],
  "优衣库 米白色 短款防泼水外套":["1636303761818-4a517b06a349","a-woman-wearing-a-white-jacket-and-a-necklace-OyM5Q-bSq1k","Bailey Burton"],
  "Levi's 深蓝色 牛仔夹克":["1786910422225-941850888c48","woman-in-denim-jacket-at-stall-8rdOfPfvZGc","Helena Lopes"],
  "Lilbetter 灰色 针织毛衣外套":["1616754653402-709c2fcc4fd7","woman-in-gray-cardigan-standing-near-green-tree-during-daytime-Mp8lFM0s-QA","Napendra Singh"],
  "Lilbetter 驼色 毛呢短外套":["1645819134235-3a84d184644f","a-woman-with-white-hair-wearing-a-tan-jacket-and-sunglasses-nTLcbrCUVBQ","mojtaba mosayebzadeh"],
  "UR 灰色 羊毛双面呢大衣":["1604197266322-4447196a8fb1","woman-in-gray-coat-standing-near-lake-during-daytime-ksMlFrXAuTQ","Andrey Lear"],
  "UR 灰色 中长款毛呢大衣":["1589278042662-e60081fcb3d8","woman-in-gray-coat-standing-near-white-wall-DHKfrGIvb_w","Vlady Nykulyak"],
  "UR 酒红色 毛呢短外套":["1731338288023-a5200c1d5ea6","a-woman-in-a-red-coat-holding-a-leaf-bHm6zuQJdeM","Asal S.i"],
  "UR 米白色 连帽冲锋衣":["1573405099537-1f485cf30f2f","woman-wearing-beige-jacket-czVdvCYsnG4","Joshua Hanson"],
  "UR 浅蓝色 牛仔夹克":["1533642128742-a542f568eb53","womens-blue-denim-skirt-j1JP09ekcx8","Brad O'Reilly"],
  "UR 驼色 轻型保暖羽绒服":["1794776296730-5873edb771db","woman-in-beige-puffer-jacket-lrhQOyl5yx8","lhon karwan"],
  "ZARA 黑色 连帽冲锋衣":["1547996180-60320814243f","woman-wearing-black-hooded-jacket-standing-outdoor-b9XmJ2_MBw0","Benedict Tahjar"],
  "ZARA 米白色 修身单排扣西装外套":["1583961627864-8934e62efc4d","woman-in-white-blazer-with-black-necktie-2JYKYH60JL0","Brunxs"],
  "江南布衣 灰色 针织连衣裙":["1786901543398-0d3a82566dcf","woman-in-grey-dress-with-jacket-bse7QqCyqTA","ali golzari"],
  "奶白色 格纹吊带连衣裙":["1609357603884-0eeac1033cb0","woman-in-white-and-black-plaid-sleeveless-dress-6unx_9DIbe4","Junior REIS"],
  "GU 极优 浅蓝色 衬衫式连衣裙":["1740205732463-8daff9ff0e57","a-woman-in-a-blue-dress-sitting-on-a-white-chair-R8cWazlw0uQ","josue rosales"],
  "GU 极优 浅蓝色 棉麻无袖长裙":["1610427025029-df76c45097e6","a-woman-wearing-a-hat-and-a-blue-dress-ipP0HsriOes","ROMROM Garcia"],
  "GU 极优 浅蓝色 亚麻背心长裙":["1740900822746-4e3271d9bb31","a-woman-in-a-blue-dress-standing-next-to-a-wall-uQXCC23a0KI","lo lindo"],
  "Lilbetter 绿色 泡泡袖碎花中长连衣裙":["1591218940120-14683e581904","woman-in-green-and-white-floral-dress-sitting-on-green-grass-during-daytime-VASP5Huowfk","Sergij Shukal"],
  "Mo&Co 藏蓝色 针织连衣裙":["1790502041531-5ee783ba1344","woman-in-navy-blue-pleated-dress-2ngqXHEeRtQ","McFollis"],
  "UR 酒红色 波点复古连衣裙":["1786865573488-220ead0edf93","woman-in-red-polka-dot-dress-MC2JRAnKSmU","Zulfugar Karimov"],
  "UR 奶白色 吊带碎花长裙":["1552753849-e8262bbb4340","woman-wearing-white-dress-standing-beside-white-flower-2l2sHI-k5n8","Sincerely Media"],
  "百丽 黑色 及踝皮靴":["1547817117-d84287b91841","person-wearing-black-leather-boots-U43Mu-e_yLU","Valentin Lacoste"],
  "百丽 黑色 平底凉鞋":["1628375385879-1af64230c2e1","person-wearing-black-leather-sandals-LyJAczPSwo0","DCL \"650\""],
  "百丽 棕色 切尔西短靴":["1577387280394-12fd9389ac86","person-wearing-pair-of-brown-chelsea-boots-bUXDzIqe_yI","Alex Avalos"],
  "黑色 方头搭扣单鞋":["1704445344754-062520b97e28","a-close-up-of-a-person-wearing-black-shoes-2SLscQxlZO8","Anastasia Anastasia"],
  "黑色 马丁靴":["1724456607440-e77bd0b22ca1","a-close-up-of-a-person-wearing-black-boots-jBUGd7UaNa8","Joao Vitor Marcilio"],
  "黑色 骑士靴":["1735653104441-68983326a042","a-woman-in-a-black-coat-and-boots-leaning-against-a-pillar-Wk0u5T00dh8","Alexander Mass"],
  "酒红色 芭蕾平底鞋":["1768807719744-9a0259219158","red-ballet-flats-with-bows-on-a-stone-tLzrQv1xRu0","Fr. Daniel Ciucci"],
  "米白色 加绒雪地靴":["1694443578408-698087466caf","a-person-wearing-white-boots-standing-in-the-snow-jn40oKy61OU","Rafael Rodrigues"],
  "Charles&Keith 白色 平底凉鞋":["1607279070789-21f001f33554","woman-in-white-leather-sandals-0CvtF_XqNDc","Anton Malanin"],
  "Charles&Keith 灰色 防滑短靴":["1520683111718-ef0a20c6a470","person-wearing-gray-boots-H180ZSU-SXc","Jono"],
  "Charles&Keith 棕色 厚底乐福鞋":["1748341545593-12c86c6ab718","person-wearing-brown-loafers-with-white-pants-8OT4sZv8pwc","Janay Peters"],
  "Charles&Keith 棕色 加绒雪地靴":["1524561517106-c1ac183b8b60","person-standing-wearing-brown-boots-on-snow-S_Qx7UaWAgQ","Selwyn van Haaren"],
  "黑色 单肩通勤包":["1580775298456-55c92b324a78","woman-in-gray-sweater-and-black-pants-holding-black-leather-sling-bag-A_BX4CLFoh0","Lina Verovaya"],
  "米白色 帆布托特包":["1630381260512-e3fe55c11973","person-in-blue-denim-jeans-holding-white-tote-bag-PENodSVsL1s","Mediamodifier"],
  "Charles&Keith 棕色 单肩通勤包":["1610012541695-b54b97e08ef8","woman-in-white-crew-neck-shirt-holding-brown-leather-handbag-lv_JO4Z8vi8","Gabrielle Henderson"],
  "COACH 棕色 大容量托特包":["1487611739259-6ccdf9a9daf3","woman-standing-holding-a-brown-leather-tote-bag-rfyXoYrcYoA","Corinne Kutz"],
  "COACH 棕色 小方包":["1594633313593-bab3825d0caf","woman-in-white-lace-tank-top-carrying-brown-leather-sling-bag-TLoMyRdcQOE","engin akyurt"],
  "MLB 黑色 双肩背包":["1619845048710-a640af73d6a1","woman-in-black-leather-backpack-walking-on-pathway-during-daytime-gNwqDE_CY8s","Oksana Manych"]
};
const photoDir=path.join(__dirname,'../public/catalog-photos');
for(const it of items){const p=PHOTOS[it.name];if(p){it.photo=p[0];it.page=p[1];it.by=p[2];}}
const published=items.filter(it=>it.photo);

// —— 校验：不合格就中止，不写文件 ——
const problems=[];
for(const name of Object.keys(PHOTOS))if(!items.some(it=>it.name===name))problems.push('照片对应的单品不存在：'+name);
for(const it of published)if(it.photo&&(!/^\d+-[0-9a-f]+$/.test(it.photo)||!fs.existsSync(path.join(photoDir,it.photo+'.jpg'))))problems.push(it.id+' 缺少照片文件 catalog-photos/'+it.photo+'.jpg');
for(const it of published){
  if(!categories.includes(it.category))problems.push(it.id+' 类别非法 '+it.category);
  if(!SEASONS.includes(it.season))problems.push(it.id+' 季节非法 '+it.season);
  for(const tag of it.tags)if(tag.length>40)problems.push(it.id+' 标签过长');
  if(it.tags.length>10)problems.push(it.id+' 标签过多');
  if(it.name.length>80)problems.push(it.id+' 名称过长 '+it.name.length);
  if(it.color.length>20)problems.push(it.id+' 颜色过长');
  if(!Object.values(TIER_TEXT).includes(it.tier))problems.push(it.id+' 价位档不对 '+it.tier);
  if(!it.keyword||it.keyword.length>100)problems.push(it.id+' 搜索关键词为空或过长');
}
if(problems.length){console.error('校验失败：\n'+problems.join('\n'));process.exit(1);}

const dest=path.join(__dirname,'../public/shopping-catalog-data.js');
const body=published.map(it=>'  '+JSON.stringify(it)).join(',\n');
fs.writeFileSync(dest,'/* 由 scripts/build-catalog.cjs 生成，不要手改。品牌与价格区间是参考值，以淘宝页面为准。 */\n(function (root) {\n  root.OutfitCatalogData = [\n'+body+'\n  ];\n})(typeof window !== \'undefined\' ? window : globalThis);\n');
const per={};published.forEach(i=>per[i.category]=(per[i.category]||0)+1);
console.log('已生成 '+published.length+' 件（其中 '+published.filter(i=>i.photo).length+' 件有真人穿搭照片，'+(items.length-published.length)+' 件因没有匹配照片未收录） → '+path.relative(process.cwd(),dest));console.log(JSON.stringify(per));
